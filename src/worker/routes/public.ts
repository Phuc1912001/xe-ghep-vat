import { Hono } from "hono";
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { calcDiscount, MAX_PASSENGERS } from "@shared/pricing";
import { isValidEmail, isValidPhone } from "@shared/phone";
import type { ConcertDetail, ConcertSummary, PickupPointDto, VoucherCheckResponse } from "@shared/types";
import { schema, type Db } from "../db";
import { HttpError, notFound } from "../lib/errors";
import { cronState, orderLive } from "../lib/durable";
import { clientIp, countingFailures, failureLimit, limit } from "../lib/ratelimit";
import { bookedByLeg, createOrder, findVoucher, getOrderView, submitChangeRequest } from "../lib/orders";
import type { AppEnv } from "../types";

const { concerts, pickupPoints, tripLegs } = schema;

/** Bộ nhớ đệm ngắn trong isolate: dữ liệu concert ít đổi, giảm truy vấn lúc đông. */
const cache = new Map<string, { at: number; value: unknown }>();
async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
	const hit = cache.get(key);
	if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;
	const value = await load();
	cache.set(key, { at: Date.now(), value });
	return value;
}

function saleState(c: { bookingOpensAt: Date; bookingClosesAt: Date }): ConcertSummary["saleState"] {
	const now = Date.now();
	if (now < c.bookingOpensAt.getTime()) return "upcoming";
	if (now > c.bookingClosesAt.getTime()) return "closed";
	return "open";
}

async function loadConcerts(db: Db, code?: string) {
	const list = await db
		.select()
		.from(concerts)
		.where(code ? and(eq(concerts.published, true), eq(concerts.code, code)) : eq(concerts.published, true))
		.orderBy(asc(concerts.startDate));
	if (!list.length) return [];
	const legs = await db
		.select()
		.from(tripLegs)
		.where(
			inArray(
				tripLegs.concertId,
				list.map((c) => c.id),
			),
		)
		.orderBy(asc(tripLegs.departAt));
	const booked = await bookedByLeg(
		db,
		legs.map((l) => l.id),
	);
	return list.map((c) => {
		const own = legs.filter((l) => l.concertId === c.id);
		const detail: ConcertDetail = {
			code: c.code,
			name: c.name,
			venue: c.venue,
			startDate: c.startDate,
			endDate: c.endDate,
			bookingOpensAt: c.bookingOpensAt.toISOString(),
			bookingClosesAt: c.bookingClosesAt.toISOString(),
			changeDeadline: c.changeDeadline.toISOString(),
			imageUrl: c.imageUrl,
			capacity: own.reduce((s, l) => s + l.capacity, 0),
			booked: own.reduce((s, l) => s + (booked.get(l.id) ?? 0), 0),
			saleState: saleState(c),
			legs: own.map((l) => ({
				id: l.id,
				dayNumber: l.dayNumber,
				direction: l.direction,
				shift: l.shift,
				departAt: l.departAt.toISOString(),
				capacity: l.capacity,
				remaining: Math.max(0, l.capacity - (booked.get(l.id) ?? 0)),
			})),
		};
		return detail;
	});
}

const createOrderSchema = z.object({
	concertCode: z.string().min(1).max(32),
	passengerCount: z.number().int().min(1).max(MAX_PASSENGERS),
	legs: z
		.array(z.object({ tripLegId: z.number().int().positive(), pickupPointId: z.number().int().positive() }))
		.min(1, "Chọn ít nhất một chặng")
		.max(20),
	customer: z.object({
		name: z.string().trim().min(2, "Nhập họ và tên").max(100),
		phone: z.string().refine(isValidPhone, "Số điện thoại chưa đúng"),
		email: z.string().trim().refine(isValidEmail, "Email chưa đúng"),
		zalo: z.string().trim().max(100).optional(),
		facebook: z.string().trim().max(300).optional(),
	}),
	voucherCode: z.string().trim().max(32).optional(),
	refCode: z.string().trim().max(32).optional(),
	clientKey: z
		.string()
		.regex(/^[A-Za-z0-9-]{16,64}$/)
		.optional(),
});

const lookupSchema = z.object({ phone: z.string().min(9).max(20), code: z.string().min(4).max(20) });
const changeRequestSchema = lookupSchema.extend({
	kind: z.enum(["pickup", "shift", "cancel", "other"]),
	message: z.string().trim().min(5, "Ghi rõ bạn muốn đổi thế nào (ít nhất 5 ký tự)").max(500, "Nội dung tối đa 500 ký tự"),
});

export function parse<T extends z.ZodType>(s: T, data: unknown): z.infer<T> {
	const r = s.safeParse(data);
	if (!r.success) throw new HttpError(422, r.error.issues[0]?.message ?? "Dữ liệu không hợp lệ");
	return r.data;
}

/*
 * Dữ liệu công khai: dùng cho API và cho Worker gói sẵn vào HTML (xem routes/seo.ts),
 * hai nơi trả đúng cùng một dạng dữ liệu.
 */
export const siteConfig = (env: Env) => ({
	supportPhone: env.SUPPORT_PHONE || null,
	zaloUrl: env.ZALO_URL || null,
	// Khoá trình duyệt (giới hạn theo tên miền trên Google Cloud), đặt bằng wrangler secret
	googleMapsKey: env.GOOGLE_MAPS_API_KEY || null,
});

export async function publicConcerts(db: Db): Promise<ConcertSummary[]> {
	const list = await cached("concerts", 10_000, () => loadConcerts(db));
	return list.map(({ legs: _legs, changeDeadline: _cd, ...s }) => s);
}

export async function publicConcert(db: Db, rawCode: string): Promise<ConcertDetail | null> {
	const code = rawCode.toUpperCase();
	const [concert] = await cached(`concert:${code}`, 5_000, () => loadConcerts(db, code));
	return concert ?? null;
}

export async function publicPickupPoints(db: Db): Promise<PickupPointDto[]> {
	const points = await cached("pickup-points", 60_000, () =>
		db.select().from(pickupPoints).orderBy(asc(pickupPoints.sortOrder), asc(pickupPoints.name)),
	);
	return points.map((p) => ({
		id: p.id,
		name: p.name,
		district: p.district,
		address: p.address,
		lat: p.lat,
		lng: p.lng,
		mapsUrl: p.mapsUrl,
		allowPickup: p.allowPickup,
		allowDropoff: p.allowDropoff,
	}));
}

export const publicRoutes = new Hono<AppEnv>()
	// Cấu hình và điểm đón ít đổi: trình duyệt nhớ 10 phút, chuyển trang không phải hỏi lại (đỡ lượt Worker)
	.get("/config", (c) => {
		c.header("Cache-Control", "private, max-age=600");
		return c.json(siteConfig(c.env));
	})

	.get("/concerts", async (c) => {
		c.header("Cache-Control", "private, max-age=30");
		return c.json(await publicConcerts(c.get("db")));
	})

	.get("/concerts/:code", async (c) => {
		// Không nhớ: số ghế còn lại phải luôn mới
		const concert = await publicConcert(c.get("db"), c.req.param("code"));
		if (!concert) throw notFound("concert");
		return c.json(concert);
	})

	.get("/pickup-points", async (c) => {
		c.header("Cache-Control", "private, max-age=600");
		return c.json(await publicPickupPoints(c.get("db")));
	})

	.post("/vouchers/check", async (c) => {
		const body = parse(z.object({ code: z.string().min(1).max(32), subtotal: z.number().int().min(0) }), await c.req.json());
		// Chống dò mã giảm giá: 20 lần nhập sai / 10 phút mỗi IP
		const fl = failureLimit(c.env, `ip:${clientIp(c)}`, "voucher", 20, 10 * 60_000);
		const v = await countingFailures(fl, () => findVoucher(c.get("db"), body.code));
		const res: VoucherCheckResponse = {
			code: v.code,
			discountAmount: calcDiscount(body.subtotal, v.discountType, v.discountValue),
		};
		return c.json(res);
	})

	.post("/orders", async (c) => {
		const input = parse(createOrderSchema, await c.req.json());
		// Chống spam đơn để giữ hết ghế. Rộng tay vì nhiều khách dùng chung IP nhà mạng
		await limit(c.env, `ip:${clientIp(c)}`, "order", 20, 10 * 60_000);
		const db = c.get("db");
		const code = await createOrder(db, c.env, input);
		cache.delete(`concert:${input.concertCode.toUpperCase()}`);
		const view = await getOrderView(db, c.env, code, undefined, { origin: new URL(c.req.url).origin });
		// Báo cron còn việc tới hết hạn giữ chỗ + 2 tiếng (tiền chuyển sát giờ có thể về muộn) + 5 phút dự phòng
		const until = new Date(view.holdExpiresAt).getTime() + 2 * 3600_000 + 5 * 60_000;
		c.executionCtx.waitUntil(cronState(c.env).markPending(until).catch((e) => console.error("Không ghi được mốc cron", e)));
		return c.json(view, 201);
	})

	.post("/orders/lookup", async (c) => {
		const body = parse(lookupSchema, await c.req.json());
		// Chống dò mã đơn + SĐT: chỉ đếm lần tra sai (trang thanh toán tra lại liên tục, không bị chặn)
		const fl = failureLimit(c.env, `ip:${clientIp(c)}`, "lookup", 30, 10 * 60_000);
		const view = await countingFailures(fl, () =>
			getOrderView(c.get("db"), c.env, body.code, body.phone, { origin: new URL(c.req.url).origin }),
		);
		return c.json(view);
	})

	// WebSocket cho trang thanh toán: chỉ nhận tín hiệu {"type":"paid"}, không có dữ liệu đơn
	.get("/orders/:code/ws", async (c) => {
		const code = c.req.param("code").toUpperCase();
		if (!/^VAT[2-9A-HJKMNP-Z]{5}$/.test(code)) throw notFound("đơn");
		if (c.req.header("Upgrade") !== "websocket") return c.text("Expected websocket", 426);
		// Chỉ mở kênh cho đơn có thật, để không ai tạo hàng loạt kênh rác
		const [exists] = await c.get("db").select({ id: schema.orders.id }).from(schema.orders).where(eq(schema.orders.code, code));
		if (!exists) throw notFound("đơn");
		return orderLive(c.env, code).fetch(c.req.raw);
	})

	.post("/orders/change-request", async (c) => {
		const body = parse(changeRequestSchema, await c.req.json());
		const db = c.get("db");
		const ip = `ip:${clientIp(c)}`;
		await limit(c.env, ip, "change-request", 10, 10 * 60_000);
		await countingFailures(failureLimit(c.env, ip, "lookup", 30, 10 * 60_000), () => submitChangeRequest(db, body));
		return c.json(await getOrderView(db, c.env, body.code, body.phone));
	});
