import { useCallback, useEffect, useState } from "react";
import { api, RequestError } from "@/lib/api";

interface State<T> {
	path: string | null;
	data: T | null;
	error: RequestError | null;
}

/** Tải dữ liệu từ API; path null thì không tải. pollMs: tự tải lại định kỳ khi tab đang mở. */
export function useApi<T>(path: string | null, opts?: { pollMs?: number }) {
	const [state, setState] = useState<State<T>>({ path: null, data: null, error: null });
	const [tick, setTick] = useState(0);

	useEffect(() => {
		if (!path) return;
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
