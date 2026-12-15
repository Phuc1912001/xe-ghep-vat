import type { ApiError } from "@shared/types";

export class RequestError extends Error {
	constructor(
		public status: number,
		message: string,
		public code?: string,
	) {
		super(message);
	}
}

/** Gọi API cùng domain; lỗi trả về RequestError với thông báo tiếng Việt. */
export async function api<T>(path: string, init?: { method?: string; body?: unknown; signal?: AbortSignal }): Promise<T> {
	let res: Response;
	try {
		res = await fetch(`/api${path}`, {
			method: init?.method ?? (init?.body !== undefined ? "POST" : "GET"),
			headers: init?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
			body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
			credentials: "same-origin",
			signal: init?.signal,
		});
	} catch (err) {
		if ((err as Error).name === "AbortError") throw err;
		throw new RequestError(0, "Mất kết nối mạng, vui lòng thử lại");
	}
	if (!res.ok) {
		const body = (await res.json().catch(() => null)) as ApiError | null;
		throw new RequestError(res.status, body?.error ?? "Có lỗi xảy ra, vui lòng thử lại", body?.code);
	}
	return res.json() as Promise<T>;
}

export const errorMessage = (err: unknown) =>
	err instanceof RequestError ? err.message : "Có lỗi xảy ra, vui lòng thử lại";
