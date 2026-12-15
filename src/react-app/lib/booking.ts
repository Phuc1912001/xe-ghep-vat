import type { Direction } from "@shared/types";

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
