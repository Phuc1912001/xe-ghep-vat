/** Định dạng hiển thị, luôn theo giờ Việt Nam. */
const TZ = "Asia/Ho_Chi_Minh";
const vnd = new Intl.NumberFormat("vi-VN");

/** 100000 → "100.000đ" */
export function formatVnd(amount: number): string {
	return `${vnd.format(amount)}đ`;
}

export function formatNumber(n: number): string {
	return vnd.format(n);
}

const WEEKDAYS = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];

function parts(d: Date | string) {
	const date = typeof d === "string" ? new Date(d) : d;
	const f = new Intl.DateTimeFormat("en-GB", {
		timeZone: TZ,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		weekday: "short",
		hourCycle: "h23",
	}).formatToParts(date);
	const get = (t: string) => f.find((p) => p.type === t)?.value ?? "";
	const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
	return { y: get("year"), m: get("month"), d: get("day"), hh: get("hour"), mm: get("minute"), wd };
}

/** "09:00" */
export function formatTime(d: Date | string): string {
	const p = parts(d);
	return `${p.hh}:${p.mm}`;
}

/** "09/01" */
export function formatDayMonth(d: Date | string): string {
	const p = parts(d);
	return `${p.d}/${p.m}`;
}

/** "09/01/2027" */
export function formatDate(d: Date | string): string {
	const p = parts(d);
	return `${p.d}/${p.m}/${p.y}`;
}

/** "09/01/2027 09:00" */
export function formatDateTime(d: Date | string): string {
	const p = parts(d);
	return `${p.d}/${p.m}/${p.y} ${p.hh}:${p.mm}`;
}

/** "Thứ 7, 09/01" */
export function formatWeekdayDate(d: Date | string): string {
	const p = parts(d);
	return `${WEEKDAYS[p.wd]}, ${p.d}/${p.m}`;
}

/** Ngày dạng "2027-01-09" (cột date của Postgres) → "09/01/2027" */
export function formatIsoDate(iso: string): string {
	const [y, m, d] = iso.split("-");
	return `${d}/${m}/${y}`;
}

/** "09/01 – 10/01/2027" hoặc "24/01/2027" */
export function formatDateRange(startIso: string, endIso: string): string {
	if (startIso === endIso) return formatIsoDate(startIso);
	const [, sm, sd] = startIso.split("-");
	return `${sd}/${sm} – ${formatIsoDate(endIso)}`;
}

/** "3 ngày 4 giờ", "2 giờ 15 phút", "12 phút" */
export function formatDuration(ms: number): string {
	if (ms <= 0) return "0 phút";
	const min = Math.floor(ms / 60000);
	const days = Math.floor(min / 1440);
	const hours = Math.floor((min % 1440) / 60);
	const mins = min % 60;
	if (days > 0) return `${days} ngày ${hours} giờ`;
	if (hours > 0) return `${hours} giờ ${mins} phút`;
	return `${mins} phút`;
}

/** Khoảng cách: 734 → "734 m", 2700 → "2,7 km" */
export function formatDistance(meters: number): string {
	if (meters < 1000) return `${Math.round(meters)} m`;
	return `${(meters / 1000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} km`;
}
