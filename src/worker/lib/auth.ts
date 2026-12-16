import type { Context, MiddlewareHandler } from "hono";
import { eq } from "drizzle-orm";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { sign, verify } from "hono/jwt";
import { schema } from "../db";
import type { AppEnv, DriverSession, StaffSession } from "../types";

const STAFF_COOKIE = "xgv_staff";
const DRIVER_COOKIE = "xgv_driver";
const STAFF_TTL = 60 * 60 * 24 * 7; // 7 ngày
const DRIVER_TTL = 60 * 60 * 18; // đủ cho cả chiều đi và về trong ngày

function secureCookie(c: Context) {
	return new URL(c.req.url).protocol === "https:";
}

async function issue(c: Context<AppEnv>, name: string, payload: StaffSession | DriverSession, ttl: number) {
	const now = Math.floor(Date.now() / 1000);
	const token = await sign({ ...payload, iat: now, exp: now + ttl }, c.env.AUTH_SECRET, "HS256");
	setCookie(c, name, token, {
		httpOnly: true,
		secure: secureCookie(c),
		sameSite: "Lax",
		path: "/",
		maxAge: ttl,
	});
}

async function read<T>(c: Context<AppEnv>, name: string): Promise<T | null> {
	const token = getCookie(c, name);
	if (!token) return null;
	try {
		return (await verify(token, c.env.AUTH_SECRET, "HS256")) as T;
	} catch {
		return null;
	}
}

/** Dấu vân tay của PIN trong phiên phụ xe: admin đặt lại PIN thì phiên cũ hết hiệu lực. */
const pinFingerprint = (pinHash: string) => pinHash.slice(-16);

export const issueStaffSession = (c: Context<AppEnv>, s: Omit<StaffSession, "kind">) =>
	issue(c, STAFF_COOKIE, { kind: "staff", ...s }, STAFF_TTL);
export const issueDriverSession = (c: Context<AppEnv>, runId: number, pinHash: string) =>
	issue(c, DRIVER_COOKIE, { kind: "driver", runId, pv: pinFingerprint(pinHash) }, DRIVER_TTL);
export const clearStaffSession = (c: Context<AppEnv>) =>
	deleteCookie(c, STAFF_COOKIE, { path: "/", secure: secureCookie(c), httpOnly: true, sameSite: "Lax" });

/**
 * Bắt buộc đăng nhập quản trị; truyền roles để giới hạn vai trò.
 * Mỗi request đối chiếu lại với database: tài khoản bị khoá, đổi vai trò hay đổi mật khẩu
 * thì phiên cũ hết hiệu lực ngay, không đợi hết 7 ngày.
 */
export function requireStaff(...roles: StaffSession["role"][]): MiddlewareHandler<AppEnv> {
	return async (c, next) => {
		let me = c.get("staff");
		if (!me) {
			const s = await read<StaffSession>(c, STAFF_COOKIE);
			if (!s || s.kind !== "staff" || !Number.isSafeInteger(s.id)) return c.json({ error: "Vui lòng đăng nhập" }, 401);
			const [row] = await c
				.get("db")
				.select({ role: schema.staff.role, name: schema.staff.name, active: schema.staff.active, sv: schema.staff.sessionVersion })
				.from(schema.staff)
				.where(eq(schema.staff.id, s.id));
			if (!row || !row.active || row.role === "driver" || row.sv !== (s.sv ?? 0)) {
				clearStaffSession(c);
				return c.json({ error: "Phiên đăng nhập đã hết, vui lòng đăng nhập lại" }, 401);
			}
			me = { kind: "staff", id: s.id, role: row.role, name: row.name, sv: row.sv };
			c.set("staff", me);
		}
		if (roles.length && !roles.includes(me.role)) return c.json({ error: "Bạn không có quyền làm việc này" }, 403);
		await next();
	};
}

export const requireDriver: MiddlewareHandler<AppEnv> = async (c, next) => {
	if (c.get("driver")) return next();
	const s = await read<DriverSession>(c, DRIVER_COOKIE);
	if (!s || s.kind !== "driver" || !Number.isSafeInteger(s.runId)) return c.json({ error: "Vui lòng nhập mã PIN" }, 401);
	const [run] = await c
		.get("db")
		.select({ pinHash: schema.vehicleRuns.staffPinHash })
		.from(schema.vehicleRuns)
		.where(eq(schema.vehicleRuns.id, s.runId));
	if (!run || s.pv !== pinFingerprint(run.pinHash)) {
		deleteCookie(c, DRIVER_COOKIE, { path: "/" });
		return c.json({ error: "Mã PIN đã đổi, vui lòng nhập lại" }, 401);
	}
	c.set("driver", s);
	await next();
};
