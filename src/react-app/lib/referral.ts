/** Ghi nhớ mã giới thiệu 30 ngày: link bấm sau cùng luôn thắng. */
const KEY = "xgv_ref";
const TTL = 30 * 24 * 60 * 60 * 1000;

export function captureReferral(search: string) {
	const ref = new URLSearchParams(search).get("ref")?.trim().toLowerCase();
	if (ref && /^[a-z0-9]{2,20}$/.test(ref)) {
		try {
			localStorage.setItem(KEY, JSON.stringify({ code: ref, at: Date.now() }));
		} catch {
			// trình duyệt chặn lưu trữ
		}
	}
}

export function getReferral(): string | undefined {
	try {
		const raw = localStorage.getItem(KEY);
		if (!raw) return undefined;
		const { code, at } = JSON.parse(raw) as { code: string; at: number };
		if (Date.now() - at > TTL) {
			localStorage.removeItem(KEY);
			return undefined;
		}
		return code;
	} catch {
		return undefined;
	}
}
