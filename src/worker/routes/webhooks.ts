/**
 * Webhook SePay: SePay theo dõi tài khoản ngân hàng nhận tiền và gọi vào đây khi có tiền về.
 * Cấu hình trên SePay: URL https://<web>/api/webhooks/sepay, xác thực "API Key",
 * rồi lưu khoá đó vào Secret SEPAY_API_KEY của Worker.
 */
import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { schema } from "../db";
import { markOrderPaid, recordPayment } from "../lib/orders";
import type { AppEnv } from "../types";

const { orders } = schema;

interface SepayPayload {
	id: number;
	gateway: string;
	transactionDate: string; // "2026-12-15 14:02:37" giờ Việt Nam
	accountNumber: string;
	code: string | null;
	content: string;
	transferType: "in" | "out";
	transferAmount: number;
	referenceCode: string;
	description: string;
}

function safeEqual(a: string, b: string) {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	return diff === 0;
}

export const webhookRoutes = new Hono<AppEnv>().post("/sepay", async (c) => {
	const key = c.env.SEPAY_API_KEY;
	if (!key) return c.json({ success: false, error: "SePay chưa được cấu hình" }, 503);
	const auth = c.req.header("Authorization") ?? "";
	if (!safeEqual(auth, `Apikey ${key}`)) return c.json({ success: false }, 401);

	const p = (await c.req.json()) as SepayPayload;
	if (p.transferType !== "in") return c.json({ success: true });

	const db = c.get("db");
	const text = `${p.code ?? ""} ${p.content ?? ""} ${p.description ?? ""}`.toUpperCase().replace(/[^A-Z0-9]/g, " ");
	const match = text.match(/VAT[0-9A-Z]{5}/) ?? text.replace(/\s/g, "").match(/VAT[0-9A-Z]{5}/);
	const [order] = match ? await db.select().from(orders).where(eq(orders.paymentCode, match[0])) : [];

	const paidAt = new Date(`${p.transactionDate.replace(" ", "T")}+07:00`);
	const paymentId = await recordPayment(db, {
		orderId: order?.id ?? null,
		provider: "sepay",
		amount: Math.round(p.transferAmount),
		bankTxnId: String(p.id),
		content: p.content,
		paidAt: Number.isNaN(paidAt.getTime()) ? new Date() : paidAt,
		raw: p,
	});
	// Giao dịch trùng (SePay gửi lại) hoặc không khớp đơn, hoặc chuyển thiếu: chỉ ghi lại để admin xử lý
	if (paymentId && order && p.transferAmount >= order.totalAmount) {
		await markOrderPaid(db, c.env, order.id, { paidAt });
	}
	return c.json({ success: true });
});
