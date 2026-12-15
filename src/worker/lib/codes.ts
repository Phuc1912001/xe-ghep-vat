/** Sinh mã ngẫu nhiên, bỏ các ký tự dễ nhầm (0/O, 1/I/L). */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export function randomCode(length: number): string {
	const bytes = crypto.getRandomValues(new Uint8Array(length));
	let out = "";
	for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
	return out;
}

/** Mã đơn, đồng thời là nội dung chuyển khoản: VAT8K2M9 */
export const newOrderCode = () => `VAT${randomCode(5)}`;
/** Mã điểm danh của xe: AB12 → link /dd/AB12 */
export const newCheckInCode = () => randomCode(4);
/** PIN phụ xe 4 số */
export function newPin(): string {
	const n = crypto.getRandomValues(new Uint32Array(1))[0] % 10000;
	return n.toString().padStart(4, "0");
}
