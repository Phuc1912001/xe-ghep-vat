import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Gộp class Tailwind, class sau thắng class trước. */
export function cn(...inputs: ClassValue[]) {
	return twMerge(clsx(inputs));
}

/** Rung nhẹ trên điện thoại (nếu máy hỗ trợ). */
export function haptic(pattern: number | number[] = 15) {
	try {
		navigator.vibrate?.(pattern);
	} catch {
		// bỏ qua
	}
}

export async function copyText(text: string): Promise<boolean> {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		return false;
	}
}

/** Khoảng cách đường chim bay (mét). */
export function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
	const R = 6371000;
	const toRad = (d: number) => (d * Math.PI) / 180;
	const dLat = toRad(b.lat - a.lat);
	const dLng = toRad(b.lng - a.lng);
	const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
	return 2 * R * Math.asin(Math.sqrt(h));
}

export const prefersReducedMotion = () =>
	typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Link Zalo: dùng link khách tự điền, hoặc số trong ô Zalo, không thì số điện thoại. */
export function zaloLink(phone: string, zalo: string | null) {
	if (zalo && /^https?:\/\//.test(zalo.trim())) return zalo.trim();
	const digits = zalo?.replace(/[\s.-]/g, "").match(/0\d{9}/)?.[0];
	return `https://zalo.me/${digits ?? phone.replace(/\D/g, "")}`;
}

/** Đọc danh sách "a,b,c" từ URL. */
export function splitList(v: string | null | undefined): string[] {
	return v ? v.split(",").filter(Boolean) : [];
}
