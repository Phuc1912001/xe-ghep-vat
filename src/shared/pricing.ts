/** Giá cố định theo PLAN.md: 100.000đ/khách/chiều, không phụ phí. */
export const PRICE_PER_LEG = 100_000;
export const MAX_PASSENGERS = 20;

export type DiscountType = "percent" | "amount";

export function calcSubtotal(legCount: number, passengerCount: number): number {
	return PRICE_PER_LEG * legCount * passengerCount;
}

export function calcDiscount(subtotal: number, type: DiscountType, value: number): number {
	const raw = type === "percent" ? Math.round((subtotal * value) / 100) : value;
	return Math.max(0, Math.min(subtotal, raw));
}
