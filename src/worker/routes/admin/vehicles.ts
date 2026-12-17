import { Hono } from "hono";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { AssignmentCard, ConcertOverviewRow, ConcertView, ConcertViewPassenger, LiveBoard, VehicleBoard } from "@shared/types";
import { schema, type Db } from "../../db";
import { requireStaff } from "../../lib/auth";
import { newCheckInCode, newPin } from "../../lib/codes";
import { vehicleLive } from "../../lib/durable";
import { HttpError, notFound } from "../../lib/errors";
import { bookedByLeg, writeAudit } from "../../lib/orders";
import { hashPassword } from "../../lib/password";
import { districtCenters, planSeating } from "../../lib/seating";
import type { AppEnv } from "../../types";
import { parse } from "../public";

const { checkIns, concerts, customers, orderLegs, orders, passengers, pickupPoints, seatAssignments, tripLegs, vehicleRuns, vehicles } =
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
			.map((x) => ({ orderLegId: x.orderLegId, passengerCount: x.passengerCount, district: x.pickupDistrict }));
		const points = await db.select({ district: pickupPoints.district, lat: pickupPoints.lat, lng: pickupPoints.lng }).from(pickupPoints);
		const inserts = planSeating(pending, state, districtCenters(points));
		if (inserts.length) await db.insert(seatAssignments).values(inserts).onConflictDoNothing();
		const left = pending.length - inserts.length;
		return c.json({ assigned: inserts.length, left });
	});

/** Xem theo concert: concert → các chặng → từng xe → khách trên xe. Chỉ đọc. */
export const concertViewRoutes = new Hono<AppEnv>()
	.use("*", requireStaff("admin"))

	.get("/", async (c) => {
		const rows = await c
			.get("db")
			.select({
				id: concerts.id,
				code: concerts.code,
				name: concerts.name,
				venue: concerts.venue,
				startDate: concerts.startDate,
				endDate: concerts.endDate,
				published: concerts.published,
				legs: sql<number>`(select count(*)::int from trip_legs tl where tl.concert_id = concerts.id)`,
				orders: sql<number>`(select count(*)::int from orders o where o.concert_id = concerts.id and o.status = 'paid')`,
				passengers: sql<number>`(select coalesce(sum(o.passenger_count), 0)::int from orders o where o.concert_id = concerts.id and o.status = 'paid')`,
				vehicles: sql<number>`(select count(*)::int from vehicle_runs vr join trip_legs tl on tl.id = vr.trip_leg_id where tl.concert_id = concerts.id)`,
				unassigned: sql<number>`(select coalesce(sum(o.passenger_count), 0)::int from order_legs ol
					join orders o on o.id = ol.order_id
					join trip_legs tl on tl.id = ol.trip_leg_id
					where tl.concert_id = concerts.id and o.status = 'paid'
					and not exists (select 1 from seat_assignments sa where sa.order_leg_id = ol.id))`,
			})
			.from(concerts)
			.orderBy(sql`${concerts.endDate} < (now() at time zone 'Asia/Ho_Chi_Minh')::date`, asc(concerts.startDate));
		return c.json(rows satisfies ConcertOverviewRow[]);
	})

	.get("/:id", async (c) => {
		const db = c.get("db");
		const id = Number(c.req.param("id"));
		const [concert] = await db
			.select({
				id: concerts.id,
				code: concerts.code,
				name: concerts.name,
				venue: concerts.venue,
				startDate: concerts.startDate,
				endDate: concerts.endDate,
			})
			.from(concerts)
			.where(eq(concerts.id, id));
		if (!concert) throw notFound("concert");
		const legs = await db.select().from(tripLegs).where(eq(tripLegs.concertId, id)).orderBy(asc(tripLegs.departAt));
		const legIds = legs.map((l) => l.id);
		if (!legIds.length) return c.json({ concert, legs: [] } satisfies ConcertView);

		const [cards, runs, booked] = await Promise.all([
			db
				.select({
					tripLegId: orderLegs.tripLegId,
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
				.where(and(inArray(orderLegs.tripLegId, legIds), eq(orders.status, "paid")))
				.orderBy(asc(pickupPoints.district), asc(pickupPoints.name), asc(customers.name)),
			db
				.select({ run: vehicleRuns, vehicle: vehicles })
				.from(vehicleRuns)
				.innerJoin(vehicles, eq(vehicles.id, vehicleRuns.vehicleId))
				.where(inArray(vehicleRuns.tripLegId, legIds))
				.orderBy(asc(vehicleRuns.id)),
			bookedByLeg(db, legIds),
		]);
		const orderIds = [...new Set(cards.map((x) => x.orderId))];
		const runIds = runs.map((r) => r.run.id);
		const [names, checks] = await Promise.all([
			orderIds.length
				? db
						.select({ orderId: passengers.orderId, name: passengers.name })
						.from(passengers)
						.where(inArray(passengers.orderId, orderIds))
						.orderBy(asc(passengers.id))
				: [],
			runIds.length
				? db
						.select({ runId: checkIns.vehicleRunId, orderId: checkIns.orderId })
						.from(checkIns)
						.where(inArray(checkIns.vehicleRunId, runIds))
				: [],
		]);
		const namesOf = new Map<number, string[]>();
		for (const n of names) if (n.name?.trim()) namesOf.set(n.orderId, [...(namesOf.get(n.orderId) ?? []), n.name.trim()]);
		// Điểm danh tính theo chặng: khách lên nhầm xe khác cùng chặng vẫn là đã có mặt
		const legOfRun = new Map(runs.map((r) => [r.run.id, r.run.tripLegId]));
		const checked = new Set(checks.map((x) => `${legOfRun.get(x.runId)}:${x.orderId}`));
		const toPassenger = ({ runId: _r, tripLegId, ...x }: (typeof cards)[number]): ConcertViewPassenger => ({
			...x,
			names: namesOf.get(x.orderId) ?? [],
			checkedIn: checked.has(`${tripLegId}:${x.orderId}`),
		});
		const sum = (list: ConcertViewPassenger[], only?: boolean) =>
			list.reduce((s, x) => s + (only === undefined || x.checkedIn === only ? x.passengerCount : 0), 0);

		const view: ConcertView = {
			concert,
			legs: legs.map((l) => {
				const mine = cards.filter((x) => x.tripLegId === l.id);
				return {
					id: l.id,
					dayNumber: l.dayNumber,
					direction: l.direction,
					shift: l.shift,
					departAt: l.departAt.toISOString(),
					capacity: l.capacity,
					remaining: Math.max(0, l.capacity - (booked.get(l.id) ?? 0)),
					paid: mine.reduce((s, x) => s + x.passengerCount, 0),
					unassigned: mine.filter((x) => !x.runId).map(toPassenger),
					runs: runs
						.filter((r) => r.run.tripLegId === l.id)
						.map(({ run, vehicle }) => {
							const list = mine.filter((x) => x.runId === run.id).map(toPassenger);
							return {
								runId: run.id,
								code: run.checkInCode,
								plate: vehicle.plate,
								seatType: vehicle.seatType,
								operatorName: vehicle.operatorName,
								driverName: vehicle.driverName,
								driverPhone: vehicle.driverPhone,
								total: sum(list),
								checkedIn: sum(list, true),
								passengers: list,
							};
						}),
				};
			}),
		};
		return c.json(view);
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
