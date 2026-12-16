/**
 * payOS (Casso): tạo link thanh toán cho từng đơn và kiểm tra chữ ký webhook.
 * Khoá lấy ở my.payos.vn → Kênh thanh toán, lưu vào Secret của Worker:
 * PAYOS_CLIENT_ID, PAYOS_API_KEY, PAYOS_CHECKSUM_KEY.
 * Tài liệu: https://payos.vn/docs/api/
 */

const API = "https://api-merchant.payos.vn";

import type { PayosLink } from "../db/schema";

export type { PayosLink };

export interface PayosWebhookData {
	orderCode: number;
	amount: number;
	description: string;
	accountNumber: string;
	reference: string;
	transactionDateTime: string; // "2026-12-15 14:02:37" giờ Việt Nam
	paymentLinkId: string;
	code: string;
	desc: string;
	[key: string]: unknown;
}

export function payosConfigured(env: Env) {
	return Boolean(env.PAYOS_CLIENT_ID && env.PAYOS_API_KEY && env.PAYOS_CHECKSUM_KEY);
}

async function hmacHex(key: string, message: string) {
	const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, [
		"sign",
	]);
	const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(message));
	return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function sortKeys(obj: Record<string, unknown>): Record<string, unknown> {
	return Object.fromEntries(Object.keys(obj).sort().map((k) => [k, obj[k]]));
}

/** Chuỗi "a=1&b=2" theo khoá xếp a→z, đúng cách payOS ký dữ liệu. */
function signString(data: Record<string, unknown>) {
	return Object.keys(data)
		.sort()
		.map((key) => {
			let value = data[key];
			if (Array.isArray(value)) value = JSON.stringify(value.map((v) => (v && typeof v === "object" ? sortKeys(v) : v)));
			if (value === null || value === undefined || value === "null" || value === "undefined") value = "";
			return `${key}=${value}`;
		})
		.join("&");
}

function safeEqual(a: string, b: string) {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	return diff === 0;
}

/**
 * Tạo link thanh toán. orderCode phải là số duy nhất (dùng id đơn).
 * description tối đa 9 ký tự với tài khoản cá nhân (mã thanh toán VATxxxxx có 8 ký tự).
 * Trả về null khi lỗi: trang thanh toán quay về mã VietQR thường.
 */
export async function createPayosLink(
	env: Env,
	p: { orderCode: number; amount: number; description: string; returnUrl: string; cancelUrl: string; buyerName?: string; buyerPhone?: string },
): Promise<PayosLink | null> {
	const signed = { amount: p.amount, cancelUrl: p.cancelUrl, description: p.description, orderCode: p.orderCode, returnUrl: p.returnUrl };
	const signature = await hmacHex(env.PAYOS_CHECKSUM_KEY, signString(signed));
	try {
		const res = await fetch(`${API}/v2/payment-requests`, {
			method: "POST",
			headers: { "Content-Type": "application/json", "x-client-id": env.PAYOS_CLIENT_ID, "x-api-key": env.PAYOS_API_KEY },
			body: JSON.stringify({ ...signed, buyerName: p.buyerName, buyerPhone: p.buyerPhone, signature }),
		});
		const json = (await res.json()) as { code: string; desc: string; data: Record<string, unknown> | null };
		if (json.code !== "00" || !json.data) {
			console.error("payOS tạo link lỗi", json.code, json.desc);
			return null;
		}
		const d = json.data;
		return {
			linkId: String(d.paymentLinkId),
			bin: String(d.bin),
			accountNumber: String(d.accountNumber),
			accountName: String(d.accountName),
			description: String(d.description),
			checkoutUrl: String(d.checkoutUrl),
		};
	} catch (e) {
		console.error("payOS tạo link lỗi", e);
		return null;
	}
}

/** Kiểm tra chữ ký webhook; trả về data nếu hợp lệ. */
export async function verifyPayosWebhook(env: Env, body: unknown): Promise<PayosWebhookData | null> {
	if (!body || typeof body !== "object") return null;
	const { data, signature } = body as { data?: Record<string, unknown>; signature?: string };
	if (!data || typeof signature !== "string") return null;
	const expected = await hmacHex(env.PAYOS_CHECKSUM_KEY, signString(data));
	return safeEqual(expected, signature.toLowerCase()) ? (data as PayosWebhookData) : null;
}

/** Tên ngân hàng theo mã BIN (các ngân hàng payOS hỗ trợ). */
export const BANK_BY_BIN: Record<string, { id: string; name: string }> = {
	"970452": { id: "KLB", name: "KienlongBank" },
	"970426": { id: "MSB", name: "MSB" },
	"970422": { id: "MB", name: "MB Bank" },
	"970448": { id: "OCB", name: "OCB" },
	"970416": { id: "ACB", name: "ACB" },
	"970418": { id: "BIDV", name: "BIDV" },
};
