import { Hono } from "hono";
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { calcDiscount, MAX_PASSENGERS } from "@shared/pricing";
import { isValidEmail, isValidPhone } from "@shared/phone";
import type { ConcertDetail, ConcertSummary, PickupPointDto, VoucherCheckResponse } from "@shared/types";
import { schema, type Db } from "../db";
import { HttpError, notFound } from "../lib/errors";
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

export const publicRoutes = new Hono<AppEnv>()
	.get("/config", (c) =>
		c.json({
			supportPhone: c.env.SUPPORT_PHONE || null,
			zaloUrl: c.env.ZALO_URL || null,
			// Khoá trình duyệt (giới hạn theo tên miền trên Google Cloud), đặt bằng wrangler secret
			googleMapsKey: c.env.GOOGLE_MAPS_API_KEY || null,
		}),
	)

	.get("/concerts", async (c) => {
		const db = c.get("db");
		const list = await cached("concerts", 10_000, () => loadConcerts(db));
		const summaries: ConcertSummary[] = list.map(({ legs: _legs, changeDeadline: _cd, ...s }) => s);
		return c.json(summaries);
	})

	.get("/concerts/:code", async (c) => {
		const db = c.get("db");
		const code = c.req.param("code").toUpperCase();
		const [concert] = await cached(`concert:${code}`, 5_000, () => loadConcerts(db, code));
		if (!concert) throw notFound("concert");
		return c.json(concert);
	})

	.get("/pickup-points", async (c) => {
		const db = c.get("db");
		const points = await cached("pickup-points", 60_000, () =>
			db.select().from(pickupPoints).orderBy(asc(pickupPoints.sortOrder), asc(pickupPoints.name)),
		);
		const dto: PickupPointDto[] = points.map((p) => ({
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
		return c.json(dto);
	})

	.post("/vouchers/check", async (c) => {
		const body = parse(z.object({ code: z.string().min(1).max(32), subtotal: z.number().int().min(0) }), await c.req.json());
		const v = await findVoucher(c.get("db"), body.code);
		const res: VoucherCheckResponse = {
			code: v.code,
			discountAmount: calcDiscount(body.subtotal, v.discountType, v.discountValue),
		};
		return c.json(res);
	})

	.post("/orders", async (c) => {
		const input = parse(createOrderSchema, await c.req.json());
		const db = c.get("db");
		const code = await createOrder(db, c.env, input);
		cache.delete(`concert:${input.concertCode.toUpperCase()}`);
		return c.json(await getOrderView(db, c.env, code, undefined, { origin: new URL(c.req.url).origin }), 201);
	})

	.post("/orders/lookup", async (c) => {
		const body = parse(lookupSchema, await c.req.json());
		return c.json(await getOrderView(c.get("db"), c.env, body.code, body.phone, { origin: new URL(c.req.url).origin }));
	})

	.post("/orders/change-request", async (c) => {
		const body = parse(changeRequestSchema, await c.req.json());
		const db = c.get("db");
		await submitChangeRequest(db, body);
		return c.json(await getOrderView(db, c.env, body.code, body.phone));
	});
