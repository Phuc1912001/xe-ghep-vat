/**
 * Webhook SePay: SePay theo dõi tài khoản ngân hàng nhận tiền và gọi vào đây khi có tiền về.
 * Cấu hình trên SePay: URL https://<web>/api/webhooks/sepay, xác thực "API Key",
 * rồi lưu khoá đó vào Secret SEPAY_API_KEY của Worker.
 */
import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { schema } from "../db";
import { recordPayment, settleOrder } from "../lib/orders";
import { payosConfigured, payosTime, verifyPayosWebhook } from "../lib/payos";
import type { AppEnv } from "../types";

const { orders } = schema;

const sepaySchema = z.object({
	id: z.union([z.number(), z.string()]),
	gateway: z.string().nullish(),
	transactionDate: z.string().max(40), // "2026-12-15 14:02:37" giờ Việt Nam
	accountNumber: z.string().nullish(),
	code: z.string().max(100).nullish(),
	content: z.string().max(1000).nullish(),
	transferType: z.string(),
	transferAmount: z.number().nonnegative().max(1_000_000_000),
	referenceCode: z.string().nullish(),
	description: z.string().max(1000).nullish(),
});

function safeEqual(a: string, b: string) {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	return diff === 0;
}

/** Giờ Việt Nam "2026-12-15 14:02:37" → Date; sai định dạng thì lấy giờ hiện tại. */
export const webhookRoutes = new Hono<AppEnv>()
	/**
	 * Webhook payOS: khách trả tiền qua link payOS thì payOS gọi vào đây.
	 * Cấu hình ở my.payos.vn → Kênh thanh toán → Webhook URL: https://<web>/api/webhooks/payos
	 * (khi lưu, payOS gửi một yêu cầu thử; đơn không khớp nên chỉ trả về thành công).
	 */
	.post("/payos", async (c) => {
		if (!payosConfigured(c.env)) return c.json({ success: false, error: "payOS chưa được cấu hình" }, 503);
		const body = (await c.req.json().catch(() => null)) as { code?: string; success?: boolean } | null;
		const data = await verifyPayosWebhook(c.env, body);
		if (!data) return c.json({ success: false }, 401);
		if (body?.code !== "00" || data.code !== "00") return c.json({ success: true });

		const db = c.get("db");
		const [order] = Number.isSafeInteger(data.orderCode)
			? await db.select().from(orders).where(eq(orders.id, data.orderCode))
			: [];
		// Chỉ nhận khi đúng link đã tạo cho đơn này (yêu cầu thử của payOS hay link lạ sẽ không khớp)
		if (!order || order.payosLink?.linkId !== data.paymentLinkId) return c.json({ success: true });

		const paidAt = payosTime(data.transactionDateTime);
		await recordPayment(db, {
			orderId: order.id,
			provider: "payos",
			amount: Math.round(data.amount),
			bankTxnId: String(data.reference || data.paymentLinkId),
			content: data.description,
			paidAt,
			raw: data,
		});
		// Chốt theo tổng tiền đã nhận. Webhook gửi lại (khoản tiền đã ghi) vẫn chốt lại: phòng lần trước ghi xong mà chưa kịp đổi trạng thái
		await settleOrder(db, c.env, order.id, paidAt);
		return c.json({ success: true });
	})
	.post("/sepay", async (c) => {
	const key = c.env.SEPAY_API_KEY;
	if (!key) return c.json({ success: false, error: "SePay chưa được cấu hình" }, 503);
	const auth = c.req.header("Authorization") ?? "";
	if (!safeEqual(auth, `Apikey ${key}`)) return c.json({ success: false }, 401);

	const parsed = sepaySchema.safeParse(await c.req.json().catch(() => null));
	if (!parsed.success) return c.json({ success: false, error: "Dữ liệu không hợp lệ" }, 400);
	const p = parsed.data;
	if (p.transferType !== "in") return c.json({ success: true });

	const db = c.get("db");
	const text = `${p.code ?? ""} ${p.content ?? ""} ${p.description ?? ""}`.toUpperCase().replace(/[^A-Z0-9]/g, " ");
	const match = text.match(/VAT[0-9A-Z]{5}/) ?? text.replace(/\s/g, "").match(/VAT[0-9A-Z]{5}/);
	const [order] = match ? await db.select().from(orders).where(eq(orders.paymentCode, match[0])) : [];

	const paidAt = new Date(`${p.transactionDate.replace(" ", "T")}+07:00`);
	await recordPayment(db, {
		orderId: order?.id ?? null,
		provider: "sepay",
		amount: Math.round(p.transferAmount),
		bankTxnId: String(p.id),
		content: p.content ?? "",
		paidAt: Number.isNaN(paidAt.getTime()) ? new Date() : paidAt,
		raw: p,
	});
	// Không khớp đơn: chỉ ghi lại, hiện ở trang "Cần xử lý tiền". Thiếu tiền: settleOrder giữ nguyên đơn
	if (order) await settleOrder(db, c.env, order.id, Number.isNaN(paidAt.getTime()) ? undefined : paidAt);
	return c.json({ success: true });
});
