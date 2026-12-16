/** Tạo file CSV mở được bằng Excel: có BOM để đọc đúng tiếng Việt, xuống dòng CRLF. */
export function csvCell(v: unknown): string {
	let s = v === null || v === undefined ? "" : String(v);
	// Chống chèn công thức: tên khách kiểu "=HYPERLINK(...)" sẽ thành chữ thường khi mở bằng Excel
	if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
	return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function csvResponse(header: string[], rows: unknown[][], filename: string): Response {
	const body = "﻿" + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
	return new Response(body, {
		headers: {
			"Content-Type": "text/csv; charset=utf-8",
			"Content-Disposition": `attachment; filename="${filename}-${new Date().toISOString().slice(0, 10)}.csv"`,
		},
	});
}
