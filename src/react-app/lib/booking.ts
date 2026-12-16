import type { Direction, OrderView } from "@shared/types";

/** Bản nháp đặt xe, giữ trong phiên để quay lại bước trước không mất. */
export interface LegChoice {
	tripLegId: number;
	pickupPointId: number | null;
}

export interface BookingDraft {
	concertCode: string;
	passengerCount: number;
	/** key: `${dayNumber}-${direction}` */
	choices: Record<string, LegChoice | null>;
	customer: { name: string; phone: string; email: string; zalo: string; facebook: string };
	voucher: { code: string; discountAmount: number } | null;
}

export const choiceKey = (dayNumber: number, direction: Direction) => `${dayNumber}-${direction}`;

const key = (code: string) => `xgv_booking_${code.toUpperCase()}`;

export function loadDraft(concertCode: string): BookingDraft {
	try {
		const raw = sessionStorage.getItem(key(concertCode));
		if (raw) return JSON.parse(raw) as BookingDraft;
	} catch {
		// bỏ qua
	}
	return {
		concertCode: concertCode.toUpperCase(),
		passengerCount: 1,
		choices: {},
		customer: { name: "", phone: "", email: "", zalo: "", facebook: "" },
		voucher: null,
	};
}

export function saveDraft(draft: BookingDraft) {
	try {
		sessionStorage.setItem(key(draft.concertCode), JSON.stringify(draft));
	} catch {
		// bỏ qua
	}
}

export function clearDraft(concertCode: string) {
	try {
		sessionStorage.removeItem(key(concertCode));
	} catch {
		// bỏ qua
	}
}

/** SĐT của đơn vừa đặt, để trang thanh toán tra cứu trạng thái. */
export function rememberOrderPhone(code: string, phone: string) {
	try {
		sessionStorage.setItem(`xgv_order_${code}`, phone);
	} catch {
		// bỏ qua
	}
}

export function orderPhone(code: string): string | null {
	try {
		return sessionStorage.getItem(`xgv_order_${code}`);
	} catch {
		return null;
	}
}

// ---------- Vé đã lưu trên máy (xem được khi mất mạng) ----------

export interface SavedTicket {
	phone: string;
	order: OrderView;
	savedAt: string;
}
const TICKETS_KEY = "xgv_tickets";
const MAX_SAVED = 5;

export function savedTickets(): SavedTicket[] {
	try {
		const list = JSON.parse(localStorage.getItem(TICKETS_KEY) ?? "[]") as SavedTicket[];
		return Array.isArray(list) ? list : [];
	} catch {
		return [];
	}
}

/** Lưu vé vừa tra cứu (mới nhất lên đầu, tối đa 5 vé); đơn đã huỷ / hết hạn thì xoá khỏi máy. */
export function saveTicket(order: OrderView, phone: string) {
	try {
		const rest = savedTickets().filter((t) => t.order.code !== order.code);
		const keep = order.status === "paid" || order.status === "pending";
		const list = keep ? [{ phone, order, savedAt: new Date().toISOString() }, ...rest].slice(0, MAX_SAVED) : rest;
		localStorage.setItem(TICKETS_KEY, JSON.stringify(list));
	} catch {
		// hết dung lượng hoặc chế độ ẩn danh: bỏ qua
	}
}

/**
 * Mã chống trùng cho một lần đặt: cùng nội dung đơn thì dùng lại cùng mã (kể cả sau khi tải lại trang),
 * nên mạng rớt rồi bấm "Đặt" lần nữa sẽ nhận lại đơn cũ thay vì tạo đơn thứ hai giữ thêm ghế.
 * Đổi nội dung (số khách, chặng, SĐT…) thì sinh mã mới.
 */
export function orderClientKey(body: unknown): string {
	const signature = JSON.stringify(body);
	const storageKey = "xgv_order_key";
	try {
		const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "null") as { signature: string; key: string } | null;
		if (saved?.signature === signature) return saved.key;
	} catch {
		// bỏ qua
	}
	const key =
		typeof crypto !== "undefined" && "randomUUID" in crypto
			? crypto.randomUUID()
			: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
	try {
		sessionStorage.setItem(storageKey, JSON.stringify({ signature, key }));
	} catch {
		// chế độ ẩn danh chặn lưu: vẫn dùng được trong lần bấm này
	}
	return key;
}

export function clearOrderClientKey() {
	try {
		sessionStorage.removeItem("xgv_order_key");
	} catch {
		// bỏ qua
	}
}
