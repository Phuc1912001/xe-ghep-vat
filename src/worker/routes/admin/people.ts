import { Hono } from "hono";
import { and, asc, desc, eq, gte, ilike, ne, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { normalizePhone } from "@shared/phone";
import type { CustomerDetail, CustomerRow, ReferralData, StaffDto, VoucherDto } from "@shared/types";
import { schema, type Db } from "../../db";
import { issueStaffSession, requireStaff } from "../../lib/auth";
import { HttpError, notFound } from "../../lib/errors";
import { writeAudit } from "../../lib/orders";
import { hashPassword } from "../../lib/password";
import type { AppEnv } from "../../types";
import { ownerFilter } from "../../lib/filters";
import { parse } from "../public";

const { concerts, customers, orders, staff, vouchers } = schema;

function customerQuery(db: Db, where: SQL | undefined) {
	return db
		.select({
			id: customers.id,
			name: customers.name,
			phone: customers.phone,
			email: customers.email,
			zalo: customers.zalo,
			facebook: customers.facebook,
			ownerName: staff.name,
			ownerStaffId: customers.ownerStaffId,
			orderCount: sql<number>`count(${orders.id}) filter (where ${orders.status} = 'paid')::int`,
			totalSpent: sql<number>`coalesce(sum(${orders.totalAmount}) filter (where ${orders.status} = 'paid'), 0)::int`,
			lastOrderAt: sql<string | null>`max(${orders.createdAt})`,
		})
		.from(customers)
		.leftJoin(staff, eq(staff.id, customers.ownerStaffId))
		.leftJoin(orders, eq(orders.customerId, customers.id))
		.where(where)
		.groupBy(customers.id, staff.name);
}

const toIso = (v: string | Date | null) => (v ? new Date(v).toISOString() : null);

const voucherSchema = z.object({
	code: z
		.string()
		.trim()
		.min(3)
		.max(32)
		.regex(/^[A-Za-z0-9]+$/, "Mã chỉ gồm chữ và số")
		.transform((s) => s.toUpperCase()),
	discountType: z.enum(["percent", "amount"]),
	discountValue: z.number().int().min(1),
	ownerStaffId: z.number().int().positive().nullable(),
	maxUses: z.number().int().min(1).nullable(),
	expiresAt: z.string().nullable(),
});

const staffSchema = z.object({
	name: z.string().trim().min(2).max(100),
	email: z
		.string()
		.trim()
		.toLowerCase()
		.email("Email chưa đúng")
		.nullable(),
	role: z.enum(["admin", "sale", "driver"]),
	referralCode: z
		.string()
		.trim()
		.toLowerCase()
		.regex(/^[a-z0-9]{2,20}$/, "Mã giới thiệu chỉ gồm chữ thường và số")
		.nullable(),
	phone: z.string().trim().max(20).nullable(),
	active: z.boolean(),
});

export const peopleRoutes = new Hono<AppEnv>()
	.use("*", requireStaff())

	// ---------- Khách hàng: admin xem tất cả, sale chỉ xem khách của mình ----------
	.get("/customers", async (c) => {
		const me = c.get("staff");
		const q = c.req.query();
		const conds: (SQL | undefined)[] = [];
		if (me.role !== "admin") conds.push(eq(customers.ownerStaffId, me.id));
		else conds.push(ownerFilter(customers.ownerStaffId, q.ownerId));
		if (q.q?.trim()) {
			const like = `%${q.q.trim().replace(/[%_]/g, "")}%`;
			const phone = normalizePhone(q.q);
			conds.push(or(ilike(customers.name, like), phone.length >= 4 ? ilike(customers.phone, `%${phone}%`) : undefined));
		}
		const rows = await customerQuery(c.get("db"), and(...conds))
			.orderBy(desc(sql`max(${orders.createdAt})`))
			.limit(300);
		return c.json(rows.map((r) => ({ ...r, lastOrderAt: toIso(r.lastOrderAt) })) satisfies CustomerRow[]);
	})

	.get("/customers/:id", async (c) => {
		const me = c.get("staff");
		const db = c.get("db");
		const id = Number(c.req.param("id"));
		const [row] = await customerQuery(db, eq(customers.id, id));
		if (!row || (me.role !== "admin" && row.ownerStaffId !== me.id)) throw notFound("khách");
		const list = await db
			.select({
				code: orders.code,
				concertName: concerts.name,
				totalAmount: orders.totalAmount,
				status: orders.status,
				createdAt: orders.createdAt,
			})
			.from(orders)
			.innerJoin(concerts, eq(concerts.id, orders.concertId))
			.where(eq(orders.customerId, id))
			.orderBy(desc(orders.createdAt));
		const detail: CustomerDetail = {
			...row,
			lastOrderAt: toIso(row.lastOrderAt),
			orders: list.map((o) => ({ ...o, createdAt: o.createdAt.toISOString() })),
		};
		return c.json(detail);
	})

	/** Đổi người giữ khách: chỉ admin chính. */
	.post("/customers/:id/owner", requireStaff("admin"), async (c) => {
		const id = Number(c.req.param("id"));
		const { ownerStaffId } = parse(z.object({ ownerStaffId: z.number().int().positive().nullable() }), await c.req.json());
		const db = c.get("db");
		const [cust] = await db.select().from(customers).where(eq(customers.id, id));
		if (!cust) throw notFound("khách");
		await db.update(customers).set({ ownerStaffId, ownerAssignedAt: new Date() }).where(eq(customers.id, id));
		await writeAudit(db, {
			actorStaffId: c.get("staff").id,
			action: "customer_owner_changed",
			entityType: "customer",
			entityId: id,
			before: { ownerStaffId: cust.ownerStaffId },
			after: { ownerStaffId },
		});
		return c.json({ ok: true });
	})

	// ---------- Link giới thiệu của tôi ----------
	.get("/referral", async (c) => {
		const me = c.get("staff");
		const db = c.get("db");
		const [s] = await db.select().from(staff).where(eq(staff.id, me.id));
		const myVouchers = await db
			.select({ code: vouchers.code, discountType: vouchers.discountType, discountValue: vouchers.discountValue })
			.from(vouchers)
			.where(eq(vouchers.ownerStaffId, me.id));
		const open = await db
			.select({ code: concerts.code, name: concerts.name })
			.from(concerts)
			.where(
				and(eq(concerts.published, true), sql`${concerts.endDate} >= (now() at time zone 'Asia/Ho_Chi_Minh')::date`),
			)
			.orderBy(asc(concerts.startDate));
		const team = await db
			.select({
				ownerName: sql<string>`coalesce(${staff.name}, 'Chung')`,
				revenue: sql<number>`coalesce(sum(${orders.totalAmount}), 0)::int`,
			})
			.from(orders)
			.leftJoin(staff, eq(staff.id, orders.ownerStaffId))
			.where(
				and(
					eq(orders.status, "paid"),
					gte(orders.paidAt, sql`date_trunc('month', now() at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh'`),
				),
			)
			.groupBy(staff.name)
			.orderBy(desc(sql`2`));
		const mine = await customerQuery(db, eq(customers.ownerStaffId, me.id))
			.orderBy(desc(sql`max(${orders.createdAt})`))
			.limit(200);
		const data: ReferralData = {
			referralCode: s?.referralCode ?? null,
			vouchers: myVouchers,
			concerts: open,
			teamThisMonth: team,
			myCustomers: mine.map((r) => ({ name: r.name, phone: r.phone, zalo: r.zalo, lastOrderAt: toIso(r.lastOrderAt) })),
		};
		return c.json(data);
	})
	/** Admin tự đặt mã giới thiệu cho chính mình ngay trên trang Link giới thiệu. Nhân viên vẫn nhờ admin đặt. */
	.put("/referral/code", requireStaff("admin"), async (c) => {
		const { referralCode } = parse(z.object({ referralCode: staffSchema.shape.referralCode.unwrap() }), await c.req.json());
		const db = c.get("db");
		const [dup] = await db
			.select({ id: staff.id })
			.from(staff)
			.where(and(eq(staff.referralCode, referralCode), ne(staff.id, c.get("staff").id)));
		if (dup) throw new HttpError(409, "Mã này đã có người dùng, chọn mã khác");
		await db.update(staff).set({ referralCode }).where(eq(staff.id, c.get("staff").id));
		return c.json({ referralCode });
	})

	// ---------- Mã giảm giá (admin) ----------
	.get("/vouchers", requireStaff("admin"), async (c) => {
		const rows = await c
			.get("db")
			.select({
				id: vouchers.id,
				code: vouchers.code,
				discountType: vouchers.discountType,
				discountValue: vouchers.discountValue,
				ownerStaffId: vouchers.ownerStaffId,
				ownerName: staff.name,
				maxUses: vouchers.maxUses,
				usedCount: vouchers.usedCount,
				expiresAt: vouchers.expiresAt,
			})
			.from(vouchers)
			.leftJoin(staff, eq(staff.id, vouchers.ownerStaffId))
			.orderBy(desc(vouchers.createdAt));
		return c.json(rows.map((r) => ({ ...r, expiresAt: toIso(r.expiresAt) })) satisfies VoucherDto[]);
	})
	.post("/vouchers", requireStaff("admin"), async (c) => {
		const body = parse(voucherSchema, await c.req.json());
		if (body.discountType === "percent" && body.discountValue > 100) throw new HttpError(422, "Giảm tối đa 100%");
		const db = c.get("db");
		const [dup] = await db.select({ id: vouchers.id }).from(vouchers).where(eq(vouchers.code, body.code));
		if (dup) throw new HttpError(409, "Mã giảm giá đã tồn tại");
		const [row] = await db
			.insert(vouchers)
			.values({ ...body, expiresAt: body.expiresAt ? new Date(body.expiresAt) : null })
			.returning();
		return c.json(row, 201);
	})
	.put("/vouchers/:id", requireStaff("admin"), async (c) => {
		const body = parse(voucherSchema, await c.req.json());
		const id = Number(c.req.param("id"));
		const db = c.get("db");
		const [dup] = await db
			.select({ id: vouchers.id })
			.from(vouchers)
			.where(and(eq(vouchers.code, body.code), ne(vouchers.id, id)));
		if (dup) throw new HttpError(409, "Mã giảm giá đã tồn tại");
		const [row] = await db
			.update(vouchers)
			.set({ ...body, expiresAt: body.expiresAt ? new Date(body.expiresAt) : null })
			.where(eq(vouchers.id, id))
			.returning();
		if (!row) throw notFound("mã giảm giá");
		return c.json(row);
	})

	// ---------- Tài khoản nhân sự (admin) ----------
	.get("/staff", requireStaff("admin"), async (c) => {
		const rows = await c.get("db").select().from(staff).orderBy(asc(staff.id));
		return c.json(
			rows.map((s) => ({
				id: s.id,
				name: s.name,
				email: s.email,
				role: s.role,
				referralCode: s.referralCode,
				phone: s.phone,
				active: s.active,
			})) satisfies StaffDto[],
		);
	})
	.post("/staff", requireStaff("admin"), async (c) => {
		const body = parse(staffSchema.extend({ password: z.string().min(8, "Mật khẩu ít nhất 8 ký tự").nullable() }), await c.req.json());
		const { password, ...data } = body;
		if (data.role !== "driver" && (!data.email || !password)) throw new HttpError(422, "Cần email và mật khẩu để đăng nhập");
		const db = c.get("db");
		try {
			const [row] = await db
				.insert(staff)
				.values({ ...data, passwordHash: password ? await hashPassword(password) : null })
				.returning({ id: staff.id });
			return c.json(row, 201);
		} catch {
			throw new HttpError(409, "Email hoặc mã giới thiệu đã có người dùng");
		}
	})
	.put("/staff/:id", requireStaff("admin"), async (c) => {
		const body = parse(staffSchema, await c.req.json());
		const id = Number(c.req.param("id"));
		if (id === c.get("staff").id && (body.role !== "admin" || !body.active))
			throw new HttpError(422, "Không tự khoá hoặc hạ quyền tài khoản của chính mình");
		try {
			const db = c.get("db");
			const [before] = await db.select({ role: staff.role, active: staff.active }).from(staff).where(eq(staff.id, id));
			if (!before) throw notFound("nhân sự");
			// Đổi vai trò hay khoá tài khoản: đăng xuất mọi phiên đang mở của người đó
			const revoke = before.role !== body.role || before.active !== body.active;
			const [row] = await db
				.update(staff)
				.set({ ...body, ...(revoke ? { sessionVersion: sql`${staff.sessionVersion} + 1` } : {}) })
				.where(eq(staff.id, id))
				.returning({ id: staff.id });
			if (!row) throw notFound("nhân sự");
			return c.json(row);
		} catch (err) {
			if (err instanceof HttpError) throw err;
			throw new HttpError(409, "Email hoặc mã giới thiệu đã có người dùng");
		}
	})
	.post("/staff/:id/password", requireStaff("admin"), async (c) => {
		const { password } = parse(z.object({ password: z.string().min(8, "Mật khẩu ít nhất 8 ký tự") }), await c.req.json());
		const [row] = await c
			.get("db")
			.update(staff)
			// Đổi mật khẩu thì mọi phiên cũ hết hiệu lực
			.set({ passwordHash: await hashPassword(password), sessionVersion: sql`${staff.sessionVersion} + 1` })
			.where(eq(staff.id, Number(c.req.param("id"))))
			.returning({ id: staff.id, role: staff.role, name: staff.name, sv: staff.sessionVersion });
		if (!row) throw notFound("nhân sự");
		// Tự đổi mật khẩu của mình: cấp lại phiên mới để không bị đăng xuất
		if (row.id === c.get("staff").id) await issueStaffSession(c, { id: row.id, role: row.role as "admin", name: row.name, sv: row.sv });
		return c.json({ ok: true });
	});
