/**
 * Điểm danh theo xe (PLAN.md):
 * - Khách nhập SĐT người đặt; chỉ khớp khi đơn đã thanh toán và được xếp vào đúng xe này.
 * - Một lần cho cả đơn. Mở từ 2 giờ trước giờ chạy.
 * - Tối đa 5 lần thử mỗi phút trên một máy; không bao giờ trả danh sách khách cho người ngoài.
 */
import { Hono } from "hono";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { maskName, normalizePhone } from "@shared/phone";
import type { CheckInResult, CheckInRunInfo, DriverRunView, LiveMessage } from "@shared/types";
import { schema, type Db } from "../db";
import { issueDriverSession, requireDriver } from "../lib/auth";
import { vehicleLive } from "../lib/durable";
import { HttpError, notFound } from "../lib/errors";
import { verifyPassword } from "../lib/password";
import { clientIp, failureLimit } from "../lib/ratelimit";
import type { AppEnv } from "../types";
import { parse } from "./public";

const { checkIns, customers, orderLegs, orders, pickupPoints, seatAssignments, tripLegs, vehicleRuns, vehicles } = schema;

const OPEN_BEFORE_MS = 2 * 60 * 60 * 1000;
const CLOSE_AFTER_MS = 30 * 60 * 1000; // xe hay chờ thêm một chút sau giờ chạy

async function findRun(db: Db, where: ReturnType<typeof eq>) {
	const [run] = await db
		.select({ run: vehicleRuns, vehicle: vehicles, leg: tripLegs })
		.from(vehicleRuns)
		.innerJoin(vehicles, eq(vehicles.id, vehicleRuns.vehicleId))
		.innerJoin(tripLegs, eq(tripLegs.id, vehicleRuns.tripLegId))
		.where(where);
	return run;
}

async function pickupNamesOfRun(db: Db, runId: number) {
	const rows = await db
		.selectDistinct({ name: pickupPoints.name })
		.from(seatAssignments)
		.innerJoin(orderLegs, eq(orderLegs.id, seatAssignments.orderLegId))
		.innerJoin(pickupPoints, eq(pickupPoints.id, orderLegs.pickupPointId))
		.where(eq(seatAssignments.vehicleRunId, runId));
	return rows.map((r) => r.name);
}

function windowState(departAt: Date): CheckInRunInfo["state"] {
	const now = Date.now();
	if (now < departAt.getTime() - OPEN_BEFORE_MS) return "upcoming";
	if (now > departAt.getTime() + CLOSE_AFTER_MS) return "closed";
	return "open";
}

async function notifyLive(env: Env, runId: number, msg: LiveMessage) {
	await vehicleLive(env, runId).broadcast(JSON.stringify(msg));
}

export const checkInRoutes = new Hono<AppEnv>()
	.get("/:code", async (c) => {
		const db = c.get("db");
		const r = await findRun(db, eq(vehicleRuns.checkInCode, c.req.param("code").toUpperCase()));
		if (!r) throw notFound("xe");
		const info: CheckInRunInfo = {
			code: r.run.checkInCode,
			plate: r.vehicle.plate,
			seatType: r.vehicle.seatType,
			direction: r.leg.direction,
			shift: r.leg.shift,
			departAt: r.leg.departAt.toISOString(),
			opensAt: new Date(r.leg.departAt.getTime() - OPEN_BEFORE_MS).toISOString(),
			pickupNames: await pickupNamesOfRun(db, r.run.id),
			staffPhone: r.vehicle.driverPhone,
			state: windowState(r.leg.departAt),
		};
		return c.json(info);
	})

	.post("/:code", async (c) => {
		const db = c.get("db");
		const { phone } = parse(z.object({ phone: z.string().min(9).max(20) }), await c.req.json());
		const r = await findRun(db, eq(vehicleRuns.checkInCode, c.req.param("code").toUpperCase()));
		if (!r) throw notFound("xe");
		const reply = (res: CheckInResult) => c.json(res);

		if (windowState(r.leg.departAt) !== "open")
			return reply({ result: "closed", opensAt: new Date(r.leg.departAt.getTime() - OPEN_BEFORE_MS).toISOString() });

		const ip = c.req.header("cf-connecting-ip") ?? "local";
		if (!(await vehicleLive(c.env, r.run.id).allow(`ip:${ip}`, 5, 60_000))) return reply({ result: "rate_limited" });

		const rows = await db
			.select({
				orderId: orders.id,
				passengerCount: orders.passengerCount,
				name: customers.name,
				runId: seatAssignments.vehicleRunId,
				pickupName: pickupPoints.name,
			})
			.from(customers)
			.innerJoin(orders, eq(orders.customerId, customers.id))
			.innerJoin(orderLegs, eq(orderLegs.orderId, orders.id))
			.innerJoin(pickupPoints, eq(pickupPoints.id, orderLegs.pickupPointId))
			.leftJoin(seatAssignments, eq(seatAssignments.orderLegId, orderLegs.id))
			.where(
				and(
					eq(customers.phone, normalizePhone(phone)),
					eq(orders.status, "paid"),
					eq(orderLegs.tripLegId, r.leg.id),
				),
			);

		const mine = rows.find((x) => x.runId === r.run.id);
		if (mine) {
			const inserted = await db
				.insert(checkIns)
				.values({ vehicleRunId: r.run.id, orderId: mine.orderId, method: "self" })
				.onConflictDoNothing()
				.returning({ at: checkIns.checkedInAt });
			if (inserted.length) {
				const at = inserted[0].at.toISOString();
				c.executionCtx.waitUntil(notifyLive(c.env, r.run.id, { type: "checkin", orderId: mine.orderId, checkedInAt: at }));
				return reply({ result: "success", maskedName: maskName(mine.name), passengerCount: mine.passengerCount, checkedInAt: at });
			}
			const [prev] = await db
				.select({ at: checkIns.checkedInAt })
				.from(checkIns)
				.where(and(eq(checkIns.vehicleRunId, r.run.id), eq(checkIns.orderId, mine.orderId)));
			return reply({
				result: "already",
				maskedName: maskName(mine.name),
				passengerCount: mine.passengerCount,
				checkedInAt: prev.at.toISOString(),
			});
		}

		const other = rows.find((x) => x.runId !== null);
		if (other?.runId) {
			const o = await findRun(db, eq(vehicleRuns.id, other.runId));
			return reply({ result: "wrong_vehicle", plate: o.vehicle.plate, pickupName: other.pickupName });
		}
		return reply({ result: "not_found" });
	});

/** Màn hình phụ xe: đăng nhập bằng PIN của xe. */
export const driverRoutes = new Hono<AppEnv>()
	.post("/login", async (c) => {
		const db = c.get("db");
		const body = parse(z.object({ code: z.string().min(2).max(10), pin: z.string().min(4).max(8) }), await c.req.json());
		const r = await findRun(db, eq(vehicleRuns.checkInCode, body.code.toUpperCase()));
		if (!r) throw notFound("xe");
		// Chống dò PIN: 10 lần sai / 15 phút mỗi IP, và 30 lần sai / 15 phút cho mỗi xe
		const wait = "Nhập sai quá nhiều lần, thử lại sau 15 phút";
		const byIp = failureLimit(c.env, `ip:${clientIp(c)}`, "pin", 10, 15 * 60_000, wait);
		const byRun = failureLimit(c.env, `run-pin:${r.run.id}`, "pin", 30, 15 * 60_000, wait);
		await byIp.guard();
		await byRun.guard();
		if (!(await verifyPassword(body.pin, r.run.staffPinHash))) {
			await Promise.all([byIp.fail(), byRun.fail()]);
			throw new HttpError(401, "Mã PIN không đúng");
		}
		await issueDriverSession(c, r.run.id, r.run.staffPinHash);
		return c.json({ ok: true });
	})

	.use("/run", requireDriver)
	.get("/run", async (c) => {
		const db = c.get("db");
		const { runId } = c.get("driver");
		const r = await findRun(db, eq(vehicleRuns.id, runId));
		if (!r) throw notFound("xe");
		const rows = await db
			.select({
				orderId: orders.id,
				orderCode: orders.code,
				name: customers.name,
				phone: customers.phone,
				passengerCount: orders.passengerCount,
				pickupName: pickupPoints.name,
				checkedInAt: checkIns.checkedInAt,
			})
			.from(seatAssignments)
			.innerJoin(orderLegs, eq(orderLegs.id, seatAssignments.orderLegId))
			.innerJoin(orders, eq(orders.id, orderLegs.orderId))
			.innerJoin(customers, eq(customers.id, orders.customerId))
			.innerJoin(pickupPoints, eq(pickupPoints.id, orderLegs.pickupPointId))
			.leftJoin(checkIns, and(eq(checkIns.vehicleRunId, runId), eq(checkIns.orderId, orders.id)))
			.where(and(eq(seatAssignments.vehicleRunId, runId), eq(orders.status, "paid")))
			.orderBy(asc(pickupPoints.name), asc(customers.name));
		const view: DriverRunView = {
			code: r.run.checkInCode,
			plate: r.vehicle.plate,
			seatType: r.vehicle.seatType,
			direction: r.leg.direction,
			shift: r.leg.shift,
			departAt: r.leg.departAt.toISOString(),
			pickupNames: [...new Set(rows.map((x) => x.pickupName))],
			passengers: rows.map((x) => ({
				orderId: x.orderId,
				orderCode: x.orderCode,
				maskedName: maskName(x.name),
				phone: x.phone,
				passengerCount: x.passengerCount,
				pickupName: x.pickupName,
				checkedInAt: x.checkedInAt?.toISOString() ?? null,
			})),
		};
		return c.json(view);
	})

	.use("/checkin", requireDriver)
	.post("/checkin", async (c) => {
		const db = c.get("db");
		const { runId } = c.get("driver");
		const { orderId } = parse(z.object({ orderId: z.number().int().positive() }), await c.req.json());
		const [assigned] = await db
			.select({ id: orders.id })
			.from(seatAssignments)
			.innerJoin(orderLegs, eq(orderLegs.id, seatAssignments.orderLegId))
			.innerJoin(orders, eq(orders.id, orderLegs.orderId))
			.where(and(eq(seatAssignments.vehicleRunId, runId), eq(orders.id, orderId), eq(orders.status, "paid")));
		if (!assigned) throw notFound("khách trên xe này");
		const inserted = await db
			.insert(checkIns)
			.values({ vehicleRunId: runId, orderId, method: "staff" })
			.onConflictDoNothing()
			.returning({ at: checkIns.checkedInAt });
		if (inserted.length) {
			c.executionCtx.waitUntil(
				notifyLive(c.env, runId, { type: "checkin", orderId, checkedInAt: inserted[0].at.toISOString() }),
			);
		}
		return c.json({ ok: true });
	})

	.use("/ws", requireDriver)
	.get("/ws", async (c) => {
		const { runId } = c.get("driver");
		return vehicleLive(c.env, runId).fetch(c.req.raw);
	});
