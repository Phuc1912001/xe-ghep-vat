import { Hono } from "hono";
import { and, asc, desc, eq, gte, inArray, isNull, lte, ne, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { AdminConcert, AdminOrderRow, DashboardData, Me, PickupPointDto } from "@shared/types";
import { schema, type Db } from "../../db";
import { clearStaffSession, issueStaffSession, requireStaff } from "../../lib/auth";
import { csvResponse } from "../../lib/csv";
import { HttpError, notFound } from "../../lib/errors";
import { bookedByLeg, writeAudit } from "../../lib/orders";
import { hashPassword, verifyPassword } from "../../lib/password";
import { clientIp, countingFailures, failureLimit } from "../../lib/ratelimit";
import type { AppEnv } from "../../types";
import { parse } from "../public";

const { checkIns, concerts, customers, orderLegs, orders, pickupPoints, staff, tripLegs } = schema;

/** Cột chung cho bảng đơn hàng. */
export const orderRowSelect = {
	id: orders.id,
	code: orders.code,
	customerName: customers.name,
	customerPhone: customers.phone,
	concertName: concerts.name,
	passengerCount: orders.passengerCount,
	totalAmount: orders.totalAmount,
	ownerName: staff.name,
	ownerSource: orders.ownerSource,
	status: orders.status,
	createdAt: orders.createdAt,
	holdExpiresAt: orders.holdExpiresAt,
};

export function orderRowsQuery(db: Db) {
	return db
		.select(orderRowSelect)
		.from(orders)
		.innerJoin(customers, eq(customers.id, orders.customerId))
		.innerJoin(concerts, eq(concerts.id, orders.concertId))
		.leftJoin(staff, eq(staff.id, orders.ownerStaffId))
		.$dynamic();
}

type OrderRowRaw = { createdAt: Date; holdExpiresAt: Date; status: AdminOrderRow["status"] } & Omit<
	AdminOrderRow,
	"createdAt" | "status"
>;

export function toOrderRow({ holdExpiresAt, ...r }: OrderRowRaw): AdminOrderRow {
	const expired = r.status === "pending" && holdExpiresAt.getTime() < Date.now();
	return { ...r, status: expired ? "expired" : r.status, createdAt: r.createdAt.toISOString() };
}

const dateTime = z.string().refine((s) => !Number.isNaN(Date.parse(s)), "Ngày giờ không hợp lệ");
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày không hợp lệ");

const concertSchema = z.object({
	code: z
		.string()
		.trim()
		.min(2)
		.max(16)
		.regex(/^[A-Za-z0-9]+$/, "Mã concert chỉ gồm chữ và số")
		.transform((s) => s.toUpperCase()),
	name: z.string().trim().min(2, "Nhập tên concert").max(200),
	venue: z.string().trim().min(2, "Nhập địa điểm").max(200),
	startDate: isoDate,
	endDate: isoDate,
	bookingOpensAt: dateTime,
	bookingClosesAt: dateTime,
	changeDeadline: dateTime,
	holdMinutes: z.number().int().min(5).max(60),
	imageUrl: z.string().trim().url().max(500).nullable(),
	published: z.boolean(),
	legs: z
		.array(
			z.object({
				id: z.number().int().positive().optional(),
				dayNumber: z.number().int().min(1).max(10),
				direction: z.enum(["outbound", "return"]),
				shift: z.enum(["morning", "afternoon", "evening"]),
				departAt: dateTime,
				capacity: z.number().int().min(1).max(20000),
			}),
		)
		.min(1, "Cần ít nhất một ca xe"),
});

const pickupSchema = z.object({
	name: z.string().trim().min(2).max(200),
	district: z.string().trim().min(2).max(100),
	address: z.string().trim().min(2).max(300),
	lat: z.number().min(-90).max(90),
	lng: z.number().min(-180).max(180),
	mapsUrl: z.string().trim().url().max(500).nullable(),
	sortOrder: z.number().int(),
	allowPickup: z.boolean(),
	allowDropoff: z.boolean(),
});

async function loadAdminConcerts(db: Db, id?: number): Promise<AdminConcert[]> {
	const list = await db
		.select()
		.from(concerts)
		.where(id ? eq(concerts.id, id) : undefined)
		.orderBy(desc(concerts.startDate));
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
		return {
			id: c.id,
			code: c.code,
			name: c.name,
			venue: c.venue,
			startDate: c.startDate,
			endDate: c.endDate,
			bookingOpensAt: c.bookingOpensAt.toISOString(),
			bookingClosesAt: c.bookingClosesAt.toISOString(),
			changeDeadline: c.changeDeadline.toISOString(),
			holdMinutes: c.holdMinutes,
			imageUrl: c.imageUrl,
			published: c.published,
			capacity: own.reduce((s, l) => s + l.capacity, 0),
			booked: own.reduce((s, l) => s + (booked.get(l.id) ?? 0), 0),
			legs: own.map((l) => ({
				id: l.id,
				dayNumber: l.dayNumber,
				direction: l.direction,
				shift: l.shift,
				departAt: l.departAt.toISOString(),
				capacity: l.capacity,
				booked: booked.get(l.id) ?? 0,
				remaining: Math.max(0, l.capacity - (booked.get(l.id) ?? 0)),
			})),
		};
	});
}

let dummy: Promise<string> | undefined;
const dummyHash = () => (dummy ??= hashPassword(crypto.randomUUID()));

export const coreRoutes = new Hono<AppEnv>()
	// ---------- Đăng nhập ----------
	.post("/login", async (c) => {
		const body = parse(
			z.object({ email: z.string().trim().min(3).max(200), password: z.string().min(1).max(200) }),
			await c.req.json(),
		);
		const email = body.email.toLowerCase();
		const db = c.get("db");
		// Chống dò mật khẩu: 10 lần sai / 15 phút cho mỗi IP và cho mỗi tài khoản
		const wait = "Nhập sai quá nhiều lần, vui lòng thử lại sau 15 phút";
		const byIp = failureLimit(c.env, `ip:${clientIp(c)}`, "login", 10, 15 * 60_000, wait);
		const byEmail = failureLimit(c.env, `login:${email}`, "login", 10, 15 * 60_000, wait);
		await byIp.guard();
		const s = await countingFailures(byEmail, async () => {
			const [row] = await db
				.select()
				.from(staff)
				.where(and(eq(staff.email, email), eq(staff.active, true), ne(staff.role, "driver")));
			// Tài khoản không tồn tại vẫn băm thử để thời gian trả lời như nhau (không lộ email nào có thật)
			const ok = await verifyPassword(body.password, row?.passwordHash ?? (await dummyHash()));
			if (!row?.passwordHash || !ok) {
				await byIp.fail();
				console.warn(`Đăng nhập sai: ${email} từ ${clientIp(c)}`);
				throw new HttpError(401, "Email hoặc mật khẩu không đúng");
			}
			return row;
		});
		await issueStaffSession(c, { id: s.id, role: s.role as "admin" | "sale", name: s.name, sv: s.sessionVersion });
		const me: Me = { id: s.id, name: s.name, email: s.email!, role: s.role, referralCode: s.referralCode };
		return c.json(me);
	})
	.post("/logout", (c) => {
		clearStaffSession(c);
		return c.json({ ok: true });
	})

	.use("*", requireStaff())
	.get("/me", async (c) => {
		const [s] = await c.get("db").select().from(staff).where(eq(staff.id, c.get("staff").id));
		if (!s || !s.active) throw new HttpError(401, "Tài khoản đã bị khoá");
		const me: Me = { id: s.id, name: s.name, email: s.email ?? "", role: s.role, referralCode: s.referralCode };
		return c.json(me);
	})

	// ---------- Tổng quan (cả nhóm xem chung) ----------
	.get("/dashboard", async (c) => {
		const db = c.get("db");
		const concertId = Number(c.req.query("concertId")) || null;
		const byConcert: SQL | undefined = concertId ? eq(orders.concertId, concertId) : undefined;
		const paid = and(eq(orders.status, "paid"), byConcert);

		const [totals] = await db
			.select({
				revenue: sql<number>`coalesce(sum(${orders.totalAmount}), 0)::int`,
				paidOrders: sql<number>`count(*)::int`,
				passengers: sql<number>`coalesce(sum(${orders.passengerCount}), 0)::int`,
			})
			.from(orders)
			.where(paid);

		const byOwner = await db
			.select({
				ownerName: sql<string>`coalesce(${staff.name}, 'Chung')`,
				revenue: sql<number>`coalesce(sum(${orders.totalAmount}), 0)::int`,
				orders: sql<number>`count(*)::int`,
				passengers: sql<number>`coalesce(sum(${orders.passengerCount}), 0)::int`,
			})
			.from(orders)
			.leftJoin(staff, eq(staff.id, orders.ownerStaffId))
			.where(paid)
			.groupBy(staff.name)
			.orderBy(desc(sql`2`));

		const day = sql<string>`to_char(${orders.createdAt} at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD')`;
		const byDay = await db
			.select({
				day,
				orders: sql<number>`count(*)::int`,
				revenue: sql<number>`coalesce(sum(${orders.totalAmount}), 0)::int`,
			})
			.from(orders)
			.where(and(paid, gte(orders.createdAt, sql`now() - interval '30 days'`)))
			.groupBy(day)
			.orderBy(day);

		// Ghế còn trống: các concert chưa kết thúc (hoặc concert đang chọn)
		const legRows = await db
			.select({ id: tripLegs.id, capacity: tripLegs.capacity })
			.from(tripLegs)
			.innerJoin(concerts, eq(concerts.id, tripLegs.concertId))
			.where(
				concertId
					? eq(concerts.id, concertId)
					: sql`${concerts.endDate} >= (now() at time zone 'Asia/Ho_Chi_Minh')::date`,
			);
		const booked = await bookedByLeg(
			db,
			legRows.map((l) => l.id),
		);
		const seatsRemaining = legRows.reduce((s, l) => s + Math.max(0, l.capacity - (booked.get(l.id) ?? 0)), 0);

		// Tỉ lệ điểm danh: số khách đã điểm danh / số khách-chặng đã thanh toán
		const [ci] = await db
			.select({
				total: sql<number>`coalesce(sum(${orders.passengerCount}), 0)::int`,
				done: sql<number>`coalesce(sum(case when ${checkIns.id} is not null then ${orders.passengerCount} else 0 end), 0)::int`,
			})
			.from(orderLegs)
			.innerJoin(orders, eq(orders.id, orderLegs.orderId))
			.leftJoin(schema.seatAssignments, eq(schema.seatAssignments.orderLegId, orderLegs.id))
			.leftJoin(
				checkIns,
				and(eq(checkIns.orderId, orders.id), eq(checkIns.vehicleRunId, schema.seatAssignments.vehicleRunId)),
			)
			.where(paid);

		const [{ openChangeRequests }] = await db
			.select({ openChangeRequests: sql<number>`count(*)::int` })
			.from(schema.changeRequests)
			.innerJoin(orders, eq(orders.id, schema.changeRequests.orderId))
			.where(and(isNull(schema.changeRequests.resolvedAt), byConcert));

		const latest = await orderRowsQuery(db).where(byConcert).orderBy(desc(orders.createdAt)).limit(8);

		const data: DashboardData = {
			revenue: totals.revenue,
			paidOrders: totals.paidOrders,
			passengers: totals.passengers,
			seatsRemaining,
			checkInRate: ci.total ? ci.done / ci.total : 0,
			openChangeRequests,
			byOwner,
			byDay,
			latest: latest.map(toOrderRow),
		};
		return c.json(data);
	})

	/**
	 * Xuất doanh thu để đối soát: mỗi dòng là một concert × người phụ trách, cuối file có dòng tổng.
	 * Lọc theo concertId và khoảng ngày thanh toán from/to (YYYY-MM-DD, giờ Việt Nam).
	 */
	.get("/revenue.csv", async (c) => {
		const db = c.get("db");
		const q = c.req.query();
		const isDate = (v?: string) => Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v));
		const paidDay = sql`(${orders.paidAt} at time zone 'Asia/Ho_Chi_Minh')::date`;
		const where = and(
			inArray(orders.status, ["paid", "refunded"]),
			Number(q.concertId) ? eq(orders.concertId, Number(q.concertId)) : undefined,
			isDate(q.from) ? gte(paidDay, sql`${q.from}::date`) : undefined,
			isDate(q.to) ? lte(paidDay, sql`${q.to}::date`) : undefined,
		);
		const isPaid = sql`${orders.status} = 'paid'`;
		const rows = await db
			.select({
				concert: concerts.name,
				startDate: concerts.startDate,
				owner: sql<string>`coalesce(${staff.name}, 'Chung')`,
				paidOrders: sql<number>`count(*) filter (where ${isPaid})::int`,
				passengers: sql<number>`coalesce(sum(${orders.passengerCount}) filter (where ${isPaid}), 0)::int`,
				subtotal: sql<number>`coalesce(sum(${orders.subtotal}) filter (where ${isPaid}), 0)::int`,
				discount: sql<number>`coalesce(sum(${orders.discountAmount}) filter (where ${isPaid}), 0)::int`,
				revenue: sql<number>`coalesce(sum(${orders.totalAmount}) filter (where ${isPaid}), 0)::int`,
				refundedOrders: sql<number>`count(*) filter (where ${orders.status} = 'refunded')::int`,
				refunded: sql<number>`coalesce(sum(${orders.totalAmount}) filter (where ${orders.status} = 'refunded'), 0)::int`,
			})
			.from(orders)
			.innerJoin(concerts, eq(concerts.id, orders.concertId))
			.leftJoin(staff, eq(staff.id, orders.ownerStaffId))
			.where(where)
			.groupBy(concerts.id, concerts.name, concerts.startDate, staff.name)
			.orderBy(desc(concerts.startDate), sql`3`);
		const sum = (k: "paidOrders" | "passengers" | "subtotal" | "discount" | "revenue" | "refundedOrders" | "refunded") =>
			rows.reduce((s, r) => s + r[k], 0);
		const header = [
			"Concert",
			"Người phụ trách",
			"Đơn đã thanh toán",
			"Số khách",
			"Tạm tính",
			"Giảm giá",
			"Doanh thu",
			"Đơn hoàn tiền",
			"Tiền đã hoàn",
		];
		const lines = rows.map((r) => [
			r.concert,
			r.owner,
			r.paidOrders,
			r.passengers,
			r.subtotal,
			r.discount,
			r.revenue,
			r.refundedOrders,
			r.refunded,
		]);
		lines.push([
			"TỔNG",
			"",
			sum("paidOrders"),
			sum("passengers"),
			sum("subtotal"),
			sum("discount"),
			sum("revenue"),
			sum("refundedOrders"),
			sum("refunded"),
		]);
		return csvResponse(header, lines, "doanh-thu");
	})

	// ---------- Concert ----------
	.get("/concerts", async (c) => c.json(await loadAdminConcerts(c.get("db"))))

	.post("/concerts", requireStaff("admin"), async (c) => {
		const body = parse(concertSchema, await c.req.json());
		const db = c.get("db");
		const id = await db.transaction(async (tx) => {
			const [dup] = await tx.select({ id: concerts.id }).from(concerts).where(eq(concerts.code, body.code));
			if (dup) throw new HttpError(409, "Mã concert đã tồn tại");
			const [row] = await tx
				.insert(concerts)
				.values({
					code: body.code,
					name: body.name,
					venue: body.venue,
					startDate: body.startDate,
					endDate: body.endDate,
					bookingOpensAt: new Date(body.bookingOpensAt),
					bookingClosesAt: new Date(body.bookingClosesAt),
					changeDeadline: new Date(body.changeDeadline),
					holdMinutes: body.holdMinutes,
					imageUrl: body.imageUrl,
					published: body.published,
				})
				.returning({ id: concerts.id });
			await tx.insert(tripLegs).values(
				body.legs.map((l) => ({
					concertId: row.id,
					dayNumber: l.dayNumber,
					direction: l.direction,
					shift: l.shift,
					departAt: new Date(l.departAt),
					capacity: l.capacity,
				})),
			);
			return row.id;
		});
		const [created] = await loadAdminConcerts(db, id);
		return c.json(created, 201);
	})

	.put("/concerts/:id", requireStaff("admin"), async (c) => {
		const id = Number(c.req.param("id"));
		const body = parse(concertSchema, await c.req.json());
		const db = c.get("db");
		await db.transaction(async (tx) => {
			const [existing] = await tx.select().from(concerts).where(eq(concerts.id, id));
			if (!existing) throw notFound("concert");
			const [dup] = await tx
				.select({ id: concerts.id })
				.from(concerts)
				.where(and(eq(concerts.code, body.code), ne(concerts.id, id)));
			if (dup) throw new HttpError(409, "Mã concert đã tồn tại");
			await tx
				.update(concerts)
				.set({
					code: body.code,
					name: body.name,
					venue: body.venue,
					startDate: body.startDate,
					endDate: body.endDate,
					bookingOpensAt: new Date(body.bookingOpensAt),
					bookingClosesAt: new Date(body.bookingClosesAt),
					changeDeadline: new Date(body.changeDeadline),
					holdMinutes: body.holdMinutes,
					imageUrl: body.imageUrl,
					published: body.published,
				})
				.where(eq(concerts.id, id));

			const current = await tx.select().from(tripLegs).where(eq(tripLegs.concertId, id));
			const keep = new Set(body.legs.filter((l) => l.id).map((l) => l.id!));
			const removed = current.filter((l) => !keep.has(l.id));
			if (removed.length) {
				const [used] = await tx
					.select({ n: sql<number>`count(*)::int` })
					.from(orderLegs)
					.where(
						inArray(
							orderLegs.tripLegId,
							removed.map((l) => l.id),
						),
					);
				if (used.n > 0) throw new HttpError(409, "Không xoá được ca xe đã có khách đặt");
				await tx.delete(tripLegs).where(
					inArray(
						tripLegs.id,
						removed.map((l) => l.id),
					),
				);
			}
			for (const l of body.legs) {
				const values = {
					dayNumber: l.dayNumber,
					direction: l.direction,
					shift: l.shift,
					departAt: new Date(l.departAt),
					capacity: l.capacity,
				};
				if (l.id && current.some((x) => x.id === l.id)) await tx.update(tripLegs).set(values).where(eq(tripLegs.id, l.id));
				else await tx.insert(tripLegs).values({ concertId: id, ...values });
			}
			await writeAudit(tx, {
				actorStaffId: c.get("staff").id,
				action: "concert_updated",
				entityType: "concert",
				entityId: id,
				before: { name: existing.name, published: existing.published },
				after: { name: body.name, published: body.published },
			});
		});
		const [updated] = await loadAdminConcerts(db, id);
		return c.json(updated);
	})

	// ---------- Điểm đón ----------
	.get("/pickup-points", async (c) => {
		const rows = await c
			.get("db")
			.select()
			.from(pickupPoints)
			.orderBy(asc(pickupPoints.sortOrder), asc(pickupPoints.name));
		return c.json(rows satisfies (PickupPointDto & { sortOrder: number; routeCluster: string | null })[]);
	})
	.post("/pickup-points", requireStaff("admin"), async (c) => {
		const body = parse(pickupSchema, await c.req.json());
		const [row] = await c.get("db").insert(pickupPoints).values(body).returning();
		return c.json(row, 201);
	})
	.put("/pickup-points/:id", requireStaff("admin"), async (c) => {
		const body = parse(pickupSchema, await c.req.json());
		const [row] = await c
			.get("db")
			.update(pickupPoints)
			.set(body)
			.where(eq(pickupPoints.id, Number(c.req.param("id"))))
			.returning();
		if (!row) throw notFound("điểm đón");
		return c.json(row);
	})

	// ---------- Nhân sự (danh sách gọn cho bộ lọc) ----------
	.get("/owners", async (c) => {
		const rows = await c
			.get("db")
			.select({ id: staff.id, name: staff.name, role: staff.role })
			.from(staff)
			.where(and(eq(staff.active, true), ne(staff.role, "driver")))
			.orderBy(asc(staff.id));
		return c.json(rows);
	});
