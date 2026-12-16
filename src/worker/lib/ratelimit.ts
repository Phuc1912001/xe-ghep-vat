/**
 * Giới hạn số lần thử theo IP (chống dò mật khẩu, dò mã đơn, spam đơn giữ ghế).
 * Mỗi IP một Durable Object (dùng lại lớp VehicleLive) nên đếm chính xác trên mọi máy chủ Cloudflare.
 * Lưu ý: nhà mạng di động ở Việt Nam hay cho nhiều máy dùng chung một IP, nên giới hạn đặt rộng tay.
 */
import type { Context } from "hono";
import { HttpError } from "./errors";
import type { AppEnv } from "../types";

export function clientIp(c: Context<AppEnv>): string {
	return c.req.header("cf-connecting-ip") ?? "local";
}

const bucket = (env: Env, name: string) => env.VEHICLE_LIVE.get(env.VEHICLE_LIVE.idFromName(`rl:${name}`));

const MESSAGE = "Bạn thao tác quá nhiều lần, vui lòng thử lại sau ít phút";

/** Tính một lần; quá `limit` lần trong `windowMs` thì báo lỗi 429. */
export async function limit(env: Env, name: string, key: string, max: number, windowMs: number, message = MESSAGE) {
	if (!(await bucket(env, name).allow(key, max, windowMs))) throw new HttpError(429, message, "rate_limited");
}

/** Chỉ đếm lần thất bại: gọi `guard` trước khi xử lý, `fail` khi xử lý thất bại. */
export function failureLimit(env: Env, name: string, key: string, max: number, windowMs: number, message = MESSAGE) {
	const stub = bucket(env, name);
	return {
		async guard() {
			if (await stub.blocked(key, max, windowMs)) throw new HttpError(429, message, "rate_limited");
		},
		async fail() {
			await stub.record(key).catch(() => undefined);
		},
	};
}

/** Chạy `fn`; lỗi "không tìm thấy / sai thông tin" (401, 404, sai mã giảm giá) thì tính là một lần thử sai. */
export async function countingFailures<T>(fl: ReturnType<typeof failureLimit>, fn: () => Promise<T>): Promise<T> {
	await fl.guard();
	try {
		return await fn();
	} catch (err) {
		if (err instanceof HttpError && (err.status === 401 || err.status === 404 || err.code === "voucher_invalid")) await fl.fail();
		throw err;
	}
}
