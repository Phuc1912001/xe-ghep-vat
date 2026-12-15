import { Hono, type Context } from "hono";
import { and, asc, desc, eq, gt, ilike, inArray, lt, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { formatDateTime } from "@shared/format";
import { normalizePhone } from "@shared/phone";
import { DIRECTION_LABEL, ORDER_STATUS_LABEL, OWNER_SOURCE_LABEL, type AdminOrderDetail, type ChangeKind, type OwnerSource } from "@shared/types";
import { schema } from "../../db";
import { requireStaff } from "../../lib/auth";
import { seatLeg } from "../../lib/durable";
import { csvResponse } from "../../lib/csv";
import { idListParam, listParam, ownerFilter } from "../../lib/filters";
import { HttpError, notFound } from "../../lib/errors";
import { closeOrder, markOrderPaid, writeAudit } from "../../lib/orders";
import type { AppEnv } from "../../types";
import { parse } from "../public";
import { orderRowsQuery, toOrderRow } from "./core";

const { auditLogs, changeRequests, concerts, customers, orderLegs, orders, payments, pickupPoints, seatAssignments, staff, tripLegs, vouchers } =
	schema;

/** Điều kiện lọc từ query string, dùng chung cho danh sách và xuất Excel. */
function filters(c: Context<AppEnv>): SQL | undefined {
	const q = c.req.query();
	const conds: (SQL | undefined)[] = [];
	const concertIds = idListParam(q.concertId);
	if (concertIds.length) conds.push(inArray(orders.concertId, concertIds));
	// Nhiều trạng thái = HOẶC. "Chờ thanh toán" / "Hết hạn" tính theo giờ giữ chỗ.
	const statusConds = listParam(q.status).map((s) =>
		s === "pending"
			? and(eq(orders.status, "pending"), gt(orders.holdExpiresAt, sql`now()`))
			: s === "expired"
				? or(eq(orders.status, "expired"), and(eq(orders.status, "pending"), lt(orders.holdExpiresAt, sql`now()`)))
				: ["paid", "cancelled", "refunded"].includes(s)
					? eq(orders.status, s as "paid")
					: undefined,
	);
	if (statusConds.some(Boolean)) conds.push(or(...statusConds));
	conds.push(ownerFilter(orders.ownerStaffId, q.ownerId));
	if (q.request === "open")
		conds.push(
			sql`exists (select 1 from ${changeRequests} where ${changeRequests.orderId} = ${orders.id} and ${changeRequests.resolvedAt} is null)`,
		);
	const sources = listParam(q.source).filter((s) => s in OWNER_SOURCE_LABEL) as OwnerSource[];
	if (sources.length) conds.push(inArray(orders.ownerSource, sources));
	if (q.q?.trim()) {
		const term = q.q.trim();
		const like = `%${term.replace(/[%_]/g, "")}%`;
		const phone = normalizePhone(term);
		conds.push(
			or(
				ilike(customers.name, like),
				ilike(orders.code, like),
				phone.length >= 4 ? ilike(customers.phone, `%${phone}%`) : undefined,
			),
		);
	}
	return and(...conds);
}

async function canChangeTicket(c: Context<AppEnv>, ownerStaffId: number | null) {
	const me = c.get("staff");
	if (me.role === "admin") return;
	if (ownerStaffId !== me.id) throw new HttpError(403, "Chỉ đổi vé được cho khách của bạn");
}

export const orderRoutes = new Hono<AppEnv>()
	.use("*", requireStaff())

	.get("/", async (c) => {
		const db = c.get("db");
		const page = Math.max(1, Number(c.req.query("page")) || 1);
		const pageSize = Math.min(100, Math.max(10, Number(c.req.query("pageSize")) || 20));
		const where = filters(c);
		const [rows, [{ total }]] = await Promise.all([
			orderRowsQuery(db)
				.where(where)
				.orderBy(desc(orders.createdAt))
				.limit(pageSize)
				.offset((page - 1) * pageSize),
			db
				.select({ total: sql<number>`count(*)::int` })
				.from(orders)
				.innerJoin(customers, eq(customers.id, orders.customerId))
				.where(where),
		]);
		return c.json({ rows: rows.map(toOrderRow), total, page, pageSize });
	})

	.get("/export.csv", async (c) => {
		const db = c.get("db");
		const rows = await db
			.select({
				code: orders.code,
				createdAt: orders.createdAt,
				concert: concerts.name,
				name: customers.name,
				phone: customers.phone,
				email: customers.email,
				zalo: customers.zalo,
				pax: orders.passengerCount,
				subtotal: orders.subtotal,
				discount: orders.discountAmount,
				total: orders.totalAmount,
				status: orders.status,
				holdExpiresAt: orders.holdExpiresAt,
				owner: staff.name,
				source: orders.ownerSource,
				paidAt: orders.paidAt,
			})
			.from(orders)
			.innerJoin(customers, eq(customers.id, orders.customerId))
			.innerJoin(concerts, eq(concerts.id, orders.concertId))
			.leftJoin(staff, eq(staff.id, orders.ownerStaffId))
			.where(filters(c))
			.orderBy(desc(orders.createdAt))
			.limit(50000);
		const header = [
			"Mã đơn",
			"Thời gian đặt",
			"Concert",
			"Khách",
			"SĐT",
			"Email",
			"Zalo",
			"Số khách",
			"Tạm tính",
			"Giảm giá",
			"Tổng tiền",
			"Trạng thái",
			"Phụ trách",
			"Nguồn",
			"Thanh toán lúc",
		];
		const lines = rows.map((r) => {
			const status = r.status === "pending" && r.holdExpiresAt.getTime() < Date.now() ? "expired" : r.status;
			return [
				r.code,
				formatDateTime(r.createdAt),
				r.concert,
				r.name,
				`'${r.phone}`, // giữ số 0 đầu khi mở bằng Excel
				r.email,
				r.zalo,
				r.pax,
				r.subtotal,
				r.discount,
				r.total,
				ORDER_STATUS_LABEL[status],
				r.owner ?? "Chung",
				OWNER_SOURCE_LABEL[r.source],
				r.paidAt ? formatDateTime(r.paidAt) : "",
			];
		});
		return csvResponse(header, lines, "don-hang");
	})

	.get("/:id", async (c) => {
		const db = c.get("db");
		const id = Number(c.req.param("id"));
		if (!Number.isInteger(id)) throw notFound("đơn");
		const [row] = await orderRowsQuery(db).where(eq(orders.id, id));
		if (!row) throw notFound("đơn");
		const [extra] = await db
			.select({
				customerEmail: customers.email,
				customerZalo: customers.zalo,
				customerFacebook: customers.facebook,
				ownerStaffId: orders.ownerStaffId,
				subtotal: orders.subtotal,
				discountAmount: orders.discountAmount,
				voucherCode: vouchers.code,
				paidAt: orders.paidAt,
			})
			.from(orders)
			.innerJoin(customers, eq(customers.id, orders.customerId))
			.leftJoin(vouchers, eq(vouchers.id, orders.voucherId))
			.where(eq(orders.id, id));
		const legs = await db
			.select({
				orderLegId: orderLegs.id,
				tripLegId: tripLegs.id,
				dayNumber: tripLegs.dayNumber,
				direction: tripLegs.direction,
				shift: tripLegs.shift,
				departAt: tripLegs.departAt,
				pickupPointId: pickupPoints.id,
				pickupName: pickupPoints.name,
			})
			.from(orderLegs)
			.innerJoin(tripLegs, eq(tripLegs.id, orderLegs.tripLegId))
			.innerJoin(pickupPoints, eq(pickupPoints.id, orderLegs.pickupPointId))
			.where(eq(orderLegs.orderId, id))
			.orderBy(asc(tripLegs.departAt));
		const pays = await db.select().from(payments).where(eq(payments.orderId, id)).orderBy(asc(payments.paidAt));
		const logs = await db
			.select({
				id: auditLogs.id,
				action: auditLogs.action,
				actorName: staff.name,
				createdAt: auditLogs.createdAt,
				before: auditLogs.before,
				after: auditLogs.after,
			})
			.from(auditLogs)
			.leftJoin(staff, eq(staff.id, auditLogs.actorStaffId))
			.where(and(eq(auditLogs.entityType, "order"), eq(auditLogs.entityId, id)))
			.orderBy(desc(auditLogs.createdAt));
		const requests = await db
			.select({
				id: changeRequests.id,
				kind: changeRequests.kind,
				message: changeRequests.message,
				createdAt: changeRequests.createdAt,
				resolvedAt: changeRequests.resolvedAt,
				resolvedByName: staff.name,
			})
			.from(changeRequests)
			.leftJoin(staff, eq(staff.id, changeRequests.resolvedByStaffId))
			.where(eq(changeRequests.orderId, id))
			.orderBy(desc(changeRequests.createdAt));
		const detail: AdminOrderDetail = {
			...toOrderRow(row),
			...extra,
			holdExpiresAt: row.holdExpiresAt.toISOString(),
			paidAt: extra.paidAt?.toISOString() ?? null,
			legs: legs.map((l) => ({ ...l, departAt: l.departAt.toISOString() })),
			payments: pays.map((p) => ({
				id: p.id,
				provider: p.provider,
				amount: p.amount,
				bankTxnId: p.bankTxnId,
				paidAt: p.paidAt.toISOString(),
			})),
			logs: logs.map((l) => ({ ...l, createdAt: l.createdAt.toISOString() })),
			changeRequests: requests.map((r) => ({
				...r,
				kind: r.kind as ChangeKind,
				createdAt: r.createdAt.toISOString(),
				resolvedAt: r.resolvedAt?.toISOString() ?? null,
			})),
		};
		return c.json(detail);
	})

	.post("/:id/mark-paid", requireStaff("admin"), async (c) => {
		const ok = await markOrderPaid(c.get("db"), c.env, Number(c.req.param("id")), { actorStaffId: c.get("staff").id });
		if (!ok) throw new HttpError(409, "Đơn đã huỷ hoặc đã hoàn tiền, không xác nhận được");
		return c.json({ ok: true });
	})

	.post("/:id/cancel", requireStaff("admin"), async (c) => {
		await closeOrder(c.get("db"), c.env, Number(c.req.param("id")), "cancelled", c.get("staff").id);
		return c.json({ ok: true });
	})

	.post("/:id/refund", requireStaff("admin"), async (c) => {
		await closeOrder(c.get("db"), c.env, Number(c.req.param("id")), "refunded", c.get("staff").id);
		return c.json({ ok: true });
	})

	/** Đổi người phụ trách: chỉ admin chính, lưu nhật ký từ ai sang ai. */
	.post("/:id/owner", requireStaff("admin"), async (c) => {
		const id = Number(c.req.param("id"));
		const { ownerStaffId } = parse(z.object({ ownerStaffId: z.number().int().positive().nullable() }), await c.req.json());
		const db = c.get("db");
		await db.transaction(async (tx) => {
			const [o] = await tx.select().from(orders).where(eq(orders.id, id)).for("update");
			if (!o) throw notFound("đơn");
			if (ownerStaffId) {
				const [s] = await tx.select().from(staff).where(eq(staff.id, ownerStaffId));
				if (!s) throw notFound("người phụ trách");
			}
			await tx.update(orders).set({ ownerStaffId, ownerSource: "admin" }).where(eq(orders.id, id));
			await writeAudit(tx, {
				actorStaffId: c.get("staff").id,
				action: "change_owner",
				entityType: "order",
				entityId: id,
				before: { ownerStaffId: o.ownerStaffId, ownerSource: o.ownerSource },
				after: { ownerStaffId, ownerSource: "admin" },
			});
		});
		return c.json({ ok: true });
	})

	/** Đánh dấu đã xử lý yêu cầu đổi vé của khách: admin hoặc người phụ trách đơn. */
	.post("/:id/requests/:requestId/resolve", async (c) => {
		const id = Number(c.req.param("id"));
		const requestId = Number(c.req.param("requestId"));
		const db = c.get("db");
		const [row] = await db
			.select({ ownerStaffId: orders.ownerStaffId, resolvedAt: changeRequests.resolvedAt })
			.from(changeRequests)
			.innerJoin(orders, eq(orders.id, changeRequests.orderId))
			.where(and(eq(changeRequests.id, requestId), eq(orders.id, id)));
		if (!row) throw notFound("yêu cầu đổi vé");
		await canChangeTicket(c, row.ownerStaffId);
		if (row.resolvedAt) return c.json({ ok: true });
		await db.transaction(async (tx) => {
			await tx
				.update(changeRequests)
				.set({ resolvedAt: new Date(), resolvedByStaffId: c.get("staff").id })
				.where(eq(changeRequests.id, requestId));
			await writeAudit(tx, {
				actorStaffId: c.get("staff").id,
				action: "resolve_change_request",
				entityType: "order",
				entityId: id,
				before: null,
				after: { requestId },
			});
		});
		return c.json({ ok: true });
	})

	/** Đổi vé: đổi điểm đón/trả hoặc đổi sang ca khác cùng ngày, cùng chiều. */
	.post("/:id/legs/:orderLegId", async (c) => {
		const id = Number(c.req.param("id"));
		const orderLegId = Number(c.req.param("orderLegId"));
		const body = parse(
			z.object({
				pickupPointId: z.number().int().positive().optional(),
				tripLegId: z.number().int().positive().optional(),
			}),
			await c.req.json(),
		);
		const db = c.get("db");
		const [row] = await db
			.select({ order: orders, leg: orderLegs, trip: tripLegs, concert: concerts })
			.from(orderLegs)
			.innerJoin(orders, eq(orders.id, orderLegs.orderId))
			.innerJoin(tripLegs, eq(tripLegs.id, orderLegs.tripLegId))
			.innerJoin(concerts, eq(concerts.id, orders.concertId))
			.where(and(eq(orderLegs.id, orderLegId), eq(orders.id, id)));
		if (!row) throw notFound("chặng của đơn");
		await canChangeTicket(c, row.order.ownerStaffId);
		if (c.get("staff").role !== "admin" && Date.now() > row.concert.changeDeadline.getTime())
			throw new HttpError(409, "Đã quá hạn đổi vé");
		if (!["pending", "paid"].includes(row.order.status)) throw new HttpError(409, "Đơn này không đổi vé được");

		const changes: { pickupPointId?: number; tripLegId?: number } = {};
		if (body.pickupPointId && body.pickupPointId !== row.leg.pickupPointId) {
			const [p] = await db.select().from(pickupPoints).where(eq(pickupPoints.id, body.pickupPointId));
			if (!p) throw notFound("điểm đón");
			if (row.trip.direction === "outbound" ? !p.allowPickup : !p.allowDropoff)
				throw new HttpError(422, `${p.name} không nhận ${row.trip.direction === "outbound" ? "đón" : "trả"} khách`);
			changes.pickupPointId = p.id;
		}
		if (body.tripLegId && body.tripLegId !== row.trip.id) {
			const [t] = await db.select().from(tripLegs).where(eq(tripLegs.id, body.tripLegId));
			if (!t || t.concertId !== row.trip.concertId || t.direction !== row.trip.direction || t.dayNumber !== row.trip.dayNumber)
				throw new HttpError(422, `Chỉ đổi sang ca khác cùng ngày, cùng ${DIRECTION_LABEL[row.trip.direction].toLowerCase()}`);
			const seats = seatLeg(c.env, t.id);
			const r = await seats.reserve(row.order.code, row.order.passengerCount, t.capacity, row.order.holdExpiresAt.getTime());
			if (!r.ok) throw new HttpError(409, `Ca mới chỉ còn ${r.remaining} chỗ`);
			if (row.order.status === "paid") await seats.confirm(row.order.code, row.order.passengerCount);
			await seatLeg(c.env, row.trip.id).release(row.order.code);
			changes.tripLegId = t.id;
		}
		if (!Object.keys(changes).length) return c.json({ ok: true });

		await db.transaction(async (tx) => {
			await tx.update(orderLegs).set(changes).where(eq(orderLegs.id, orderLegId));
			// Đổi ca hoặc điểm đón thì xếp xe lại
			await tx.delete(seatAssignments).where(eq(seatAssignments.orderLegId, orderLegId));
			await writeAudit(tx, {
				actorStaffId: c.get("staff").id,
				action: "change_ticket",
				entityType: "order",
				entityId: id,
				before: { tripLegId: row.trip.id, pickupPointId: row.leg.pickupPointId },
				after: changes,
			});
		});
		return c.json({ ok: true });
	});
