import { useCallback, useEffect, useRef, useState } from "react";
import { api, RequestError } from "@/lib/api";

interface State<T> {
	path: string | null;
	data: T | null;
	error: RequestError | null;
}

/**
 * Dữ liệu Worker gói sẵn trong HTML (xem src/worker/routes/seo.ts), khoá là đường dẫn API.
 * Chỉ dùng trong 30 giây đầu sau khi mở trang và khi đang có mạng: quá lâu (hoặc HTML lấy từ
 * bộ nhớ service worker lúc mất mạng) thì gọi API như thường để không hiện số ghế cũ.
 */
let boot: Record<string, unknown> | null | undefined;
function bootData<T>(path: string): T | undefined {
	if (boot === undefined) {
		try {
			boot = JSON.parse(document.getElementById("xgv-data")?.textContent || "null");
		} catch {
			boot = null;
		}
	}
	if (!boot || !(path in boot) || performance.now() > 30_000 || !navigator.onLine) return undefined;
	return boot[path] as T;
}

/** Tải dữ liệu từ API; path null thì không tải. pollMs: tự tải lại định kỳ khi tab đang mở. */
export function useApi<T>(path: string | null, opts?: { pollMs?: number }) {
	const [state, setState] = useState<State<T>>(() => {
		const data = path ? bootData<T>(path) : undefined;
		return data !== undefined ? { path, data, error: null } : { path: null, data: null, error: null };
	});
	const [tick, setTick] = useState(0);
	// Đã có dữ liệu gói sẵn: bỏ qua lần tải đầu (đỡ một lượt gọi API)
	const skipFirst = useRef(state.path !== null && state.path === path);

	useEffect(() => {
		if (!path) return;
		if (skipFirst.current) {
			skipFirst.current = false;
			return;
		}
		const ctrl = new AbortController();
		api<T>(path, { signal: ctrl.signal })
			.then((data) => setState({ path, data, error: null }))
			.catch((e) => {
				if ((e as Error).name === "AbortError") return;
				setState((s) => ({ path, data: s.path === path ? s.data : null, error: e instanceof RequestError ? e : new RequestError(0, "Có lỗi xảy ra") }));
			});
		return () => ctrl.abort();
	}, [path, tick]);

	useEffect(() => {
		if (!path || !opts?.pollMs) return;
		const t = setInterval(() => {
			if (document.visibilityState === "visible") setTick((x) => x + 1);
		}, opts.pollMs);
		return () => clearInterval(t);
	}, [path, opts?.pollMs]);

	// Có mạng lại thì tải lại ngay nếu lần trước lỗi
	const failed = state.path === path && state.error !== null;
	useEffect(() => {
		if (!path || !failed) return;
		const onOnline = () => setTick((x) => x + 1);
		window.addEventListener("online", onOnline);
		return () => window.removeEventListener("online", onOnline);
	}, [path, failed]);

	const reload = useCallback(() => setTick((x) => x + 1), []);
	const setData = useCallback((fn: (d: T | null) => T | null) => setState((s) => ({ ...s, data: fn(s.data) })), []);
	const current = state.path === path;
	return {
		data: current ? state.data : null,
		error: current ? state.error : null,
		loading: Boolean(path) && !current,
		reload,
		setData,
	};
}
