import { Hono } from "hono";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { AssignmentCard, LiveBoard, VehicleBoard } from "@shared/types";
import { schema, type Db } from "../../db";
import { requireStaff } from "../../lib/auth";
import { newCheckInCode, newPin } from "../../lib/codes";
import { vehicleLive } from "../../lib/durable";
import { HttpError, notFound } from "../../lib/errors";
import { bookedByLeg, writeAudit } from "../../lib/orders";
import { hashPassword } from "../../lib/password";
import type { AppEnv } from "../../types";
import { parse } from "../public";

const { checkIns, concerts, customers, orderLegs, orders, pickupPoints, seatAssignments, tripLegs, vehicleRuns, vehicles } =
	schema;

const SEAT_TYPES = [45, 29, 16] as const;

/** Gợi ý số xe: ưu tiên xe 45 chỗ, phần lẻ dùng xe nhỏ nhất đủ chở. */
export function suggestVehicles(passengers: number): { seatType: number; count: number }[] {
	const counts = new Map<number, number>();
	let left = passengers;
	while (left > 0) {
		const type = left > 29 ? 45 : left > 16 ? 29 : 16;
		counts.set(type, (counts.get(type) ?? 0) + 1);
		left -= type;
	}
	return SEAT_TYPES.filter((t) => counts.has(t)).map((t) => ({ seatType: t, count: counts.get(t)! }));
}

async function loadTripLeg(db: Db, tripLegId: number) {
	const [row] = await db
		.select({ leg: tripLegs, concertName: concerts.name })
		.from(tripLegs)
		.innerJoin(concerts, eq(concerts.id, tripLegs.concertId))
		.where(eq(tripLegs.id, tripLegId));
	if (!row) throw notFound("chặng");
	const booked = await bookedByLeg(db, [tripLegId]);
	return {
		id: row.leg.id,
		dayNumber: row.leg.dayNumber,
		direction: row.leg.direction,
		shift: row.leg.shift,
		departAt: row.leg.departAt.toISOString(),
		capacity: row.leg.capacity,
		remaining: Math.max(0, row.leg.capacity - (booked.get(tripLegId) ?? 0)),
		concertName: row.concertName,
	};
}

/** Các đơn đã thanh toán trên chặng, kèm xe đang được xếp (nếu có). */
async function paidCards(db: Db, tripLegId: number) {
	return db
		.select({
			orderLegId: orderLegs.id,
			orderId: orders.id,
			orderCode: orders.code,
			customerName: customers.name,
			customerPhone: customers.phone,
			passengerCount: orders.passengerCount,
			pickupName: pickupPoints.name,
			pickupDistrict: pickupPoints.district,
			runId: seatAssignments.vehicleRunId,
		})
		.from(orderLegs)
		.innerJoin(orders, eq(orders.id, orderLegs.orderId))
		.innerJoin(customers, eq(customers.id, orders.customerId))
		.innerJoin(pickupPoints, eq(pickupPoints.id, orderLegs.pickupPointId))
		.leftJoin(seatAssignments, eq(seatAssignments.orderLegId, orderLegs.id))
		.where(and(eq(orderLegs.tripLegId, tripLegId), eq(orders.status, "paid")))
		.orderBy(asc(pickupPoints.district), asc(pickupPoints.name), asc(customers.name));
}

async function runsOfLeg(db: Db, tripLegId: number) {
	return db
		.select({ run: vehicleRuns, vehicle: vehicles })
		.from(vehicleRuns)
		.innerJoin(vehicles, eq(vehicles.id, vehicleRuns.vehicleId))
		.where(eq(vehicleRuns.tripLegId, tripLegId))
		.orderBy(asc(vehicleRuns.id));
}

async function checkedInByRun(db: Db, runIds: number[]) {
	const map = new Map<number, number>();
	if (!runIds.length) return map;
	const rows = await db
		.select({ runId: checkIns.vehicleRunId, n: sql<number>`coalesce(sum(${orders.passengerCount}), 0)::int` })
		.from(checkIns)
		.innerJoin(orders, eq(orders.id, checkIns.orderId))
		.where(inArray(checkIns.vehicleRunId, runIds))
		.groupBy(checkIns.vehicleRunId);
	for (const r of rows) map.set(r.runId, r.n);
	return map;
}

const vehicleSchema = z.object({
	tripLegId: z.number().int().positive(),
	operatorName: z.string().trim().min(1, "Nhập nhà xe").max(100),
	seatType: z.union([z.literal(16), z.literal(29), z.literal(45)]),
	plate: z.string().trim().min(4, "Nhập biển số").max(20),
	driverName: z.string().trim().max(100).nullable(),
	driverPhone: z.string().trim().max(20).nullable(),
	rentalPrice: z.number().int().min(0).nullable(),
});

export const vehicleRoutes = new Hono<AppEnv>()
	.use("*", requireStaff("admin"))

	.get("/board", async (c) => {
		const db = c.get("db");
		const tripLegId = Number(c.req.query("tripLegId"));
		const tripLeg = await loadTripLeg(db, tripLegId);
		const [cards, runs] = await Promise.all([paidCards(db, tripLegId), runsOfLeg(db, tripLegId)]);
		const checked = await checkedInByRun(
			db,
			runs.map((r) => r.run.id),
		);
		const toCard = ({ runId: _r, ...x }: (typeof cards)[number]): AssignmentCard => x;
		const total = cards.reduce((s, x) => s + x.passengerCount, 0);
		const board: VehicleBoard = {
			tripLeg,
			totalPassengers: total,
			suggestion: suggestVehicles(total),
			unassigned: cards.filter((x) => !x.runId).map(toCard),
			runs: runs.map(({ run, vehicle }) => ({
				runId: run.id,
				code: run.checkInCode,
				plate: vehicle.plate,
				seatType: vehicle.seatType,
				operatorName: vehicle.operatorName,
				driverName: vehicle.driverName,
				driverPhone: vehicle.driverPhone,
				assigned: cards.filter((x) => x.runId === run.id).map(toCard),
				checkedIn: checked.get(run.id) ?? 0,
			})),
		};
		return c.json(board);
	})

	/** Thêm xe thuê cho một chặng. PIN chỉ hiện một lần lúc tạo (lưu dạng băm). */
	.post("/", async (c) => {
		const body = parse(vehicleSchema, await c.req.json());
		const db = c.get("db");
		await loadTripLeg(db, body.tripLegId);
		const pin = newPin();
		const pinHash = await hashPassword(pin);
		for (let attempt = 0; attempt < 5; attempt++) {
			const code = newCheckInCode();
			const [dup] = await db.select({ id: vehicleRuns.id }).from(vehicleRuns).where(eq(vehicleRuns.checkInCode, code));
			if (dup) continue;
			const run = await db.transaction(async (tx) => {
				const { tripLegId, ...v } = body;
				const [vehicle] = await tx.insert(vehicles).values(v).returning({ id: vehicles.id });
				const [r] = await tx
					.insert(vehicleRuns)
					.values({ tripLegId, vehicleId: vehicle.id, checkInCode: code, staffPinHash: pinHash })
					.returning({ id: vehicleRuns.id });
				return r;
			});
			return c.json({ runId: run.id, code, pin }, 201);
		}
		throw new HttpError(500, "Không tạo được mã xe, thử lại");
	})

	.post("/runs/:runId/pin", async (c) => {
		const runId = Number(c.req.param("runId"));
		const pin = newPin();
		const [r] = await c
			.get("db")
			.update(vehicleRuns)
			.set({ staffPinHash: await hashPassword(pin) })
			.where(eq(vehicleRuns.id, runId))
			.returning({ id: vehicleRuns.id });
		if (!r) throw notFound("xe");
		return c.json({ pin });
	})

	.delete("/runs/:runId", async (c) => {
		const runId = Number(c.req.param("runId"));
		const db = c.get("db");
		const [used] = await db
			.select({ n: sql<number>`count(*)::int` })
			.from(seatAssignments)
			.where(eq(seatAssignments.vehicleRunId, runId));
		if (used.n > 0) throw new HttpError(409, "Chuyển hết khách sang xe khác trước khi xoá xe");
		const [r] = await db.delete(vehicleRuns).where(eq(vehicleRuns.id, runId)).returning();
		if (!r) throw notFound("xe");
		await db.delete(vehicles).where(eq(vehicles.id, r.vehicleId));
		return c.json({ ok: true });
	})

	/** Kéo thả: chuyển một đơn sang xe khác (runId null = bỏ xếp). */
	.put("/assign", async (c) => {
		const body = parse(
			z.object({ orderLegId: z.number().int().positive(), runId: z.number().int().positive().nullable() }),
			await c.req.json(),
		);
		const db = c.get("db");
		const [ol] = await db
			.select({ leg: orderLegs, pax: orders.passengerCount, status: orders.status, orderId: orders.id })
			.from(orderLegs)
			.innerJoin(orders, eq(orders.id, orderLegs.orderId))
			.where(eq(orderLegs.id, body.orderLegId));
		if (!ol || ol.status !== "paid") throw notFound("đơn đã thanh toán");
		const prevRunId = await db.transaction(async (tx) => {
			if (body.runId) {
				const [run] = await tx.select().from(vehicleRuns).where(eq(vehicleRuns.id, body.runId));
				if (!run || run.tripLegId !== ol.leg.tripLegId) throw new HttpError(422, "Xe không thuộc chặng này");
			}
			const [prev] = await tx
				.select()
				.from(seatAssignments)
				.where(eq(seatAssignments.orderLegId, body.orderLegId));
			await tx.delete(seatAssignments).where(eq(seatAssignments.orderLegId, body.orderLegId));
			if (body.runId)
				await tx
					.insert(seatAssignments)
					.values({ orderLegId: body.orderLegId, vehicleRunId: body.runId, seatCount: ol.pax });
			await writeAudit(tx, {
				actorStaffId: c.get("staff").id,
				action: "assign_vehicle",
				entityType: "order",
				entityId: ol.orderId,
				before: { runId: prev?.vehicleRunId ?? null },
				after: { runId: body.runId },
			});
			return prev?.vehicleRunId ?? null;
		});
		const runIds = [body.runId, prevRunId].filter((x): x is number => Boolean(x));
		c.executionCtx.waitUntil(
			Promise.all(runIds.map((id) => vehicleLive(c.env, id).broadcast(JSON.stringify({ type: "refresh" })))),
		);
		return c.json({ ok: true });
	})

	/** Tự chia: gom khách cùng quận vào cùng xe, xe nào còn chỗ nhiều nhất thì nhận trước. */
	.post("/auto", async (c) => {
		const { tripLegId } = parse(z.object({ tripLegId: z.number().int().positive() }), await c.req.json());
		const db = c.get("db");
		const [cards, runs] = await Promise.all([paidCards(db, tripLegId), runsOfLeg(db, tripLegId)]);
		if (!runs.length) throw new HttpError(409, "Thêm xe thuê trước khi tự chia");
		const state = runs.map(({ run, vehicle }) => ({
			runId: run.id,
			free: vehicle.seatType - cards.filter((x) => x.runId === run.id).reduce((s, x) => s + x.passengerCount, 0),
			districts: new Set(cards.filter((x) => x.runId === run.id).map((x) => x.pickupDistrict)),
		}));
		const pending = cards
			.filter((x) => !x.runId)
			.sort((a, b) => a.pickupDistrict.localeCompare(b.pickupDistrict) || b.passengerCount - a.passengerCount);
		const inserts: { orderLegId: number; vehicleRunId: number; seatCount: number }[] = [];
		for (const card of pending) {
			const fits = state.filter((s) => s.free >= card.passengerCount);
			if (!fits.length) continue;
			const target =
				fits.filter((s) => s.districts.has(card.pickupDistrict)).sort((a, b) => a.free - b.free)[0] ??
				fits.sort((a, b) => b.free - a.free)[0];
			target.free -= card.passengerCount;
			target.districts.add(card.pickupDistrict);
			inserts.push({ orderLegId: card.orderLegId, vehicleRunId: target.runId, seatCount: card.passengerCount });
		}
		if (inserts.length) await db.insert(seatAssignments).values(inserts).onConflictDoNothing();
		const left = pending.length - inserts.length;
		return c.json({ assigned: inserts.length, left });
	});

/** Điểm danh trực tiếp: mọi xe của một chặng trên một màn hình. */
export const liveRoutes = new Hono<AppEnv>().use("*", requireStaff()).get("/", async (c) => {
	const db = c.get("db");
	const tripLegId = Number(c.req.query("tripLegId"));
	const tripLeg = await loadTripLeg(db, tripLegId);
	const [cards, runs] = await Promise.all([paidCards(db, tripLegId), runsOfLeg(db, tripLegId)]);
	const checked = await checkedInByRun(
		db,
		runs.map((r) => r.run.id),
	);
	const board: LiveBoard = {
		tripLeg,
		total: cards.reduce((s, x) => s + x.passengerCount, 0),
		checkedIn: [...checked.values()].reduce((s, n) => s + n, 0),
		runs: runs.map(({ run, vehicle }) => {
			const mine = cards.filter((x) => x.runId === run.id);
			return {
				runId: run.id,
				code: run.checkInCode,
				plate: vehicle.plate,
				seatType: vehicle.seatType,
				total: mine.reduce((s, x) => s + x.passengerCount, 0),
				checkedIn: checked.get(run.id) ?? 0,
				pickupNames: [...new Set(mine.map((x) => x.pickupName))],
			};
		}),
	};
	return c.json(board);
});
