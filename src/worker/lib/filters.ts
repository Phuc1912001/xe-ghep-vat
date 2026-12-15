import { inArray, isNull, or, type AnyColumn, type SQL } from "drizzle-orm";

/** "a,b,c" từ query string → danh sách, bỏ ô trống. */
export function listParam(v: string | undefined): string[] {
	return v ? [...new Set(v.split(",").map((s) => s.trim()).filter(Boolean))] : [];
}

/** Danh sách số nguyên dương từ "1,2,3". */
export function idListParam(v: string | undefined): number[] {
	return listParam(v)
		.map(Number)
		.filter((n) => Number.isInteger(n) && n > 0);
}

/** Lọc người phụ trách: "1,2,none" = của nhân viên 1, 2 hoặc chưa ai giữ. */
export function ownerFilter(column: AnyColumn, raw: string | undefined): SQL | undefined {
	const values = listParam(raw);
	const ids = idListParam(raw);
	const parts = [ids.length ? inArray(column, ids) : undefined, values.includes("none") ? isNull(column) : undefined].filter(
		(p): p is SQL => p !== undefined,
	);
	return parts.length ? or(...parts) : undefined;
}
