/** Chuẩn hoá SĐT Việt Nam về dạng 0xxxxxxxxx (bỏ +84, 84, dấu cách, dấu chấm). */
export function normalizePhone(input: string): string {
	let p = input.replace(/[^\d+]/g, "");
	if (p.startsWith("+84")) p = "0" + p.slice(3);
	else if (p.startsWith("84") && p.length === 11) p = "0" + p.slice(2);
	return p.replace(/\D/g, "");
}

export function isValidPhone(input: string): boolean {
	return /^0[35789]\d{8}$/.test(normalizePhone(input));
}

/** Hiển thị 0912345678 → "0912 345 678" */
export function formatPhone(input: string): string {
	const p = normalizePhone(input);
	if (p.length <= 4) return p;
	if (p.length <= 7) return `${p.slice(0, 4)} ${p.slice(4)}`;
	return `${p.slice(0, 4)} ${p.slice(4, 7)} ${p.slice(7, 10)}`;
}

/** Che tên: "Nguyễn Thảo Anh" → "Ng*** Th*** Anh" (giữ nguyên từ cuối). */
export function maskName(name: string): string {
	const words = name.trim().split(/\s+/);
	return words
		.map((w, i) => (i === words.length - 1 ? w : `${Array.from(w).slice(0, 2).join("")}***`))
		.join(" ");
}

export function isValidEmail(input: string): boolean {
	return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(input.trim());
}
