import type { Context, MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { sign, verify } from "hono/jwt";
import type { AppEnv, DriverSession, StaffSession } from "../types";

const STAFF_COOKIE = "xgv_staff";
const DRIVER_COOKIE = "xgv_driver";
const STAFF_TTL = 60 * 60 * 24 * 7; // 7 ngày
const DRIVER_TTL = 60 * 60 * 18; // đủ cho cả chiều đi và về trong ngày

function secureCookie(c: Context) {
	return new URL(c.req.url).protocol === "https:";
}

async function issue(c: Context<AppEnv>, name: string, payload: StaffSession | DriverSession, ttl: number) {
	const token = await sign({ ...payload, exp: Math.floor(Date.now() / 1000) + ttl }, c.env.AUTH_SECRET, "HS256");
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

export const issueStaffSession = (c: Context<AppEnv>, s: Omit<StaffSession, "kind">) =>
	issue(c, STAFF_COOKIE, { kind: "staff", ...s }, STAFF_TTL);
export const issueDriverSession = (c: Context<AppEnv>, runId: number) =>
	issue(c, DRIVER_COOKIE, { kind: "driver", runId }, DRIVER_TTL);
export const clearStaffSession = (c: Context<AppEnv>) => deleteCookie(c, STAFF_COOKIE, { path: "/" });

/** Bắt buộc đăng nhập quản trị; truyền roles để giới hạn vai trò. */
export function requireStaff(...roles: StaffSession["role"][]): MiddlewareHandler<AppEnv> {
	return async (c, next) => {
		const s = await read<StaffSession>(c, STAFF_COOKIE);
		if (!s || s.kind !== "staff") return c.json({ error: "Vui lòng đăng nhập" }, 401);
		if (roles.length && !roles.includes(s.role)) return c.json({ error: "Bạn không có quyền làm việc này" }, 403);
		c.set("staff", s);
		await next();
	};
}

export const requireDriver: MiddlewareHandler<AppEnv> = async (c, next) => {
	const s = await read<DriverSession>(c, DRIVER_COOKIE);
	if (!s || s.kind !== "driver") return c.json({ error: "Vui lòng nhập mã PIN" }, 401);
	c.set("driver", s);
	await next();
};
