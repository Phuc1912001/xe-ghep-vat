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

/** Lỗi tạm thời đáng thử lại: mất mạng, hoặc máy chủ/database đang quá tải hay vừa thức dậy. */
const RETRYABLE = new Set([0, 502, 503, 504]);
const RETRY_DELAYS_MS = [400, 1200, 3000];

function sleep(ms: number, signal?: AbortSignal) {
	return new Promise<void>((resolve, reject) => {
		const t = setTimeout(resolve, ms);
		signal?.addEventListener(
			"abort",
			() => {
				clearTimeout(t);
				reject(new DOMException("Aborted", "AbortError"));
			},
			{ once: true },
		);
	});
}

async function once<T>(path: string, method: string, body: unknown, signal?: AbortSignal): Promise<T> {
	let res: Response;
	try {
		res = await fetch(`/api${path}`, {
			method,
			headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
			body: body !== undefined ? JSON.stringify(body) : undefined,
			credentials: "same-origin",
			signal,
		});
	} catch (err) {
		if ((err as Error).name === "AbortError") throw err;
		throw new RequestError(0, "Mất kết nối mạng, vui lòng thử lại");
	}
	if (!res.ok) {
		const data = (await res.json().catch(() => null)) as ApiError | null;
		throw new RequestError(res.status, data?.error ?? "Có lỗi xảy ra, vui lòng thử lại", data?.code);
	}
	return res.json() as Promise<T>;
}

/**
 * Gọi API cùng domain; lỗi trả về RequestError với thông báo tiếng Việt.
 * Yêu cầu GET tự thử lại tối đa 3 lần khi mạng chập chờn. POST/PUT không tự thử lại
 * (trừ khi truyền retry: true) để không tạo trùng đơn hay trừ tiền hai lần.
 */
export async function api<T>(
	path: string,
	init?: { method?: string; body?: unknown; signal?: AbortSignal; retry?: boolean },
): Promise<T> {
	const method = init?.method ?? (init?.body !== undefined ? "POST" : "GET");
	const retry = init?.retry ?? method === "GET";
	for (let attempt = 0; ; attempt++) {
		try {
			return await once<T>(path, method, init?.body, init?.signal);
		} catch (err) {
			const canRetry = retry && err instanceof RequestError && RETRYABLE.has(err.status) && attempt < RETRY_DELAYS_MS.length;
			if (!canRetry) throw err;
			// Đang mất mạng hẳn thì chờ có mạng lại (tối đa bằng thời gian chờ) thay vì thử vô ích
			await Promise.race([
				sleep(RETRY_DELAYS_MS[attempt], init?.signal),
				navigator.onLine ? new Promise(() => {}) : new Promise((r) => window.addEventListener("online", r, { once: true })),
			]);
		}
	}
}

export const errorMessage = (err: unknown) =>
	err instanceof RequestError ? err.message : "Có lỗi xảy ra, vui lòng thử lại";
