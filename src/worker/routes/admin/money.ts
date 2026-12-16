/**
 * "Cần xử lý tiền": khoản tiền về mà hệ thống không tự chốt được đơn.
 *   - chưa khớp đơn (chuyển khoản thiếu mã đơn qua tài khoản thường)
 *   - tiền về muộn khi chặng đã hết chỗ
 *   - chuyển thiếu, chuyển dư
 *   - tiền về đơn đã huỷ
 * Admin xử lý xong (hoàn tiền, gọi khách, gắn đơn…) thì bấm "Đã xử lý": các khoản đó rời khỏi danh sách.
 */
import { Hono } from "hono";
import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { MoneyIssue, MoneyIssueKind, OrderStatus } from "@shared/types";
import { schema } from "../../db";
import { requireStaff } from "../../lib/auth";
import { HttpError, notFound } from "../../lib/errors";
import { settleOrder, writeAudit } from "../../lib/orders";
import type { AppEnv } from "../../types";
import { parse } from "../public";

const { concerts, customers, orders, payments } = schema;

const noteSchema = z.object({ note: z.string().trim().min(3, "Ghi chú cách đã xử lý (ít nhất 3 ký tự)").max(500) });
const assignSchema = z.object({ code: z.string().trim().min(4).max(20) });

function classify(status: OrderStatus, total: number, received: number, holdExpiresAt: Date): MoneyIssueKind | null {
	if (status === "refunded") return null;
	if (status === "cancelled") return received > 0 ? "paid_closed" : null;
	if (status === "paid") return received > total ? "overpaid" : null;
	// pending / expired: tiền chưa đủ, hoặc đủ mà không chốt được (về muộn, hết chỗ)
	if (received <= 0) return null;
	if (received < total) return "underpaid";
	return status === "pending" && holdExpiresAt.getTime() > Date.now() ? null : "late_no_seat";
}

async function listIssues(db: AppEnv["Variables"]["db"]): Promise<MoneyIssue[]> {
	// Tổng tiền đã nhận của đơn (kể cả khoản đã xử lý)
	const received = sql<number>`(select coalesce(sum(p.amount), 0)::int from ${payments} p where p.order_id = ${orders.id})`;
	const rows = await db
		.select({
			id: orders.id,
			code: orders.code,
			status: orders.status,
			totalAmount: orders.totalAmount,
			holdExpiresAt: orders.holdExpiresAt,
			customerName: customers.name,
			customerPhone: customers.phone,
			concertName: concerts.name,
			received,
		})
		.from(orders)
		.innerJoin(customers, eq(customers.id, orders.customerId))
		.innerJoin(concerts, eq(concerts.id, orders.concertId))
		.where(
			and(
				// còn khoản chưa xử lý
				sql`exists (select 1 from ${payments} p where p.order_id = ${orders.id} and p.resolved_at is null)`,
				// đơn bình thường (đã trả, đúng số tiền) không lọt vào
				or(inArray(orders.status, ["pending", "expired", "cancelled"]), and(eq(orders.status, "paid"), sql`${received} > ${orders.totalAmount}`)),
			),
		)
		.limit(300);

	const ids = rows.map((r) => r.id);
	const open = await db
		.select()
		.from(payments)
		.where(and(isNull(payments.resolvedAt), ids.length ? or(isNull(payments.orderId), inArray(payments.orderId, ids)) : isNull(payments.orderId)))
		.orderBy(desc(payments.paidAt))
		.limit(1000);

	const toPayment = (p: (typeof open)[number]) => ({
		id: p.id,
		provider: p.provider,
		amount: p.amount,
		bankTxnId: p.bankTxnId,
		content: p.transferContent,
		paidAt: p.paidAt.toISOString(),
	});
	const issues: MoneyIssue[] = open.filter((p) => p.orderId === null).map((p) => ({ kind: "unmatched", order: null, payments: [toPayment(p)] }));
	for (const o of rows) {
		const kind = classify(o.status, o.totalAmount, o.received, o.holdExpiresAt);
		if (!kind) continue;
		issues.push({
			kind,
			order: { ...o, holdExpiresAt: o.holdExpiresAt.toISOString() },
			payments: open.filter((p) => p.orderId === o.id).map(toPayment),
		});
	}
	issues.sort((a, b) => (b.payments[0]?.paidAt ?? "").localeCompare(a.payments[0]?.paidAt ?? ""));
	return issues;
}

export const moneyRoutes = new Hono<AppEnv>()
	.use("*", requireStaff("admin"))

	.get("/", async (c) => c.json(await listIssues(c.get("db"))))

	/** Số việc cần xử lý, cho chấm đỏ trên menu. */
	.get("/count", async (c) => c.json({ count: (await listIssues(c.get("db"))).length }))

	/** Đánh dấu đã xử lý mọi khoản chưa xử lý của một đơn (đã hoàn tiền dư, đã gọi khách…). */
	.post("/orders/:id/resolve", async (c) => {
		const { note } = parse(noteSchema, await c.req.json());
		const db = c.get("db");
		const orderId = Number(c.req.param("id"));
		const me = c.get("staff");
		const done = await db
			.update(payments)
			.set({ resolvedAt: new Date(), resolvedByStaffId: me.id, resolutionNote: note })
			.where(and(eq(payments.orderId, orderId), isNull(payments.resolvedAt)))
			.returning({ id: payments.id });
		if (!done.length) throw notFound("khoản tiền cần xử lý");
		await writeAudit(db, {
			actorStaffId: me.id,
			action: "money_resolved",
			entityType: "order",
			entityId: orderId,
			after: { paymentIds: done.map((d) => d.id), note },
		});
		return c.json({ ok: true });
	})

	/** Thử chốt lại đơn (ví dụ sau khi đã thêm xe, tăng số ghế của chặng). */
	.post("/orders/:id/settle", async (c) => {
		const r = await settleOrder(c.get("db"), c.env, Number(c.req.param("id")));
		return c.json({ result: r });
	})

	/** Gắn khoản tiền chưa khớp vào một đơn theo mã đơn, rồi thử chốt đơn đó. */
	.post("/payments/:id/assign", async (c) => {
		const { code } = parse(assignSchema, await c.req.json());
		const db = c.get("db");
		const me = c.get("staff");
		const paymentId = Number(c.req.param("id"));
		const [o] = await db.select({ id: orders.id }).from(orders).where(eq(orders.code, code.toUpperCase()));
		if (!o) throw notFound("đơn");
		const [p] = await db
			.update(payments)
			.set({ orderId: o.id })
			.where(and(eq(payments.id, paymentId), isNull(payments.orderId)))
			.returning({ id: payments.id });
		if (!p) throw new HttpError(409, "Khoản tiền này đã được gắn đơn");
		await writeAudit(db, {
			actorStaffId: me.id,
			action: "payment_assigned",
			entityType: "order",
			entityId: o.id,
			after: { paymentId },
		});
		return c.json({ result: await settleOrder(db, c.env, o.id) });
	})

	/** Khoản chưa khớp đơn nào (tiền không phải của khách đặt xe, đã chuyển trả…). */
	.post("/payments/:id/resolve", async (c) => {
		const { note } = parse(noteSchema, await c.req.json());
		const db = c.get("db");
		const me = c.get("staff");
		const paymentId = Number(c.req.param("id"));
		const [p] = await db
			.update(payments)
			.set({ resolvedAt: new Date(), resolvedByStaffId: me.id, resolutionNote: note })
			.where(and(eq(payments.id, paymentId), isNull(payments.resolvedAt)))
			.returning({ id: payments.id });
		if (!p) throw notFound("khoản tiền cần xử lý");
		await writeAudit(db, { actorStaffId: me.id, action: "money_resolved", entityType: "payment", entityId: paymentId, after: { note } });
		return c.json({ ok: true });
	});
