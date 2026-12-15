import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Gộp class Tailwind, class sau thắng class trước. */
export function cn(...inputs: ClassValue[]) {
	return twMerge(clsx(inputs));
}

const vnd = new Intl.NumberFormat("vi-VN");

/** Định dạng tiền: 100000 → "100.000đ" */
export function formatVnd(amount: number): string {
	return `${vnd.format(amount)}đ`;
}
