/**
 * Tự động chia khách vào xe của một chặng.
 *
 * Quy tắc:
 * 1. Gom theo quận. Quận đông khách xếp trước; trong một quận, nhóm đông xếp trước. Cả nhóm (một đơn) luôn đi chung một xe.
 * 2. Quận đã có xe thì lấp tiếp xe đó (xe còn ít chỗ nhất mà vẫn vừa nhóm).
 * 3. Chưa có xe thì lấy một xe trống: xe nhỏ nhất đủ chở hết khách còn lại của quận; không xe nào đủ thì lấy xe trống lớn nhất.
 * 4. Hết xe trống (thiếu xe): ghép vào xe của quận GẦN NHẤT còn đủ chỗ. Khoảng cách tính giữa tâm các quận
 *    (trung bình toạ độ các điểm đón trong quận). Bằng nhau thì ưu tiên xe đang chở ít quận hơn, rồi xe còn ít chỗ hơn.
 * 5. Không xe nào vừa nhóm thì để lại "Chưa xếp xe".
 */

export interface SeatCard {
	orderLegId: number;
	passengerCount: number;
	district: string;
}

export interface SeatRun {
	runId: number;
	/** Số ghế còn trống */
	free: number;
	/** Các quận đang có khách trên xe */
	districts: Set<string>;
}

export interface Coord {
	lat: number;
	lng: number;
}

export interface SeatPlan {
	orderLegId: number;
	vehicleRunId: number;
	seatCount: number;
}

/** Khoảng cách xấp xỉ (km) giữa hai điểm, đủ chính xác trong phạm vi một thành phố. */
export function distanceKm(a: Coord, b: Coord): number {
	const rad = Math.PI / 180;
	const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
	const y = (b.lat - a.lat) * rad;
	return Math.sqrt(x * x + y * y) * 6371;
}

/** Tâm mỗi quận = trung bình toạ độ các điểm đón của quận. */
export function districtCenters(points: { district: string; lat: number; lng: number }[]): Map<string, Coord> {
	const acc = new Map<string, { lat: number; lng: number; n: number }>();
	for (const p of points) {
		const a = acc.get(p.district) ?? { lat: 0, lng: 0, n: 0 };
		acc.set(p.district, { lat: a.lat + p.lat, lng: a.lng + p.lng, n: a.n + 1 });
	}
	return new Map([...acc].map(([d, a]) => [d, { lat: a.lat / a.n, lng: a.lng / a.n }]));
}

export function planSeating(pending: SeatCard[], runs: SeatRun[], centers: Map<string, Coord>): SeatPlan[] {
	const between = (a: string, b: string) => {
		if (a === b) return 0;
		const ca = centers.get(a);
		const cb = centers.get(b);
		return ca && cb ? distanceKm(ca, cb) : Number.POSITIVE_INFINITY;
	};
	const runDistance = (run: SeatRun, district: string) => Math.min(...[...run.districts].map((d) => between(d, district)));

	const byDistrict = new Map<string, SeatCard[]>();
	for (const c of pending) byDistrict.set(c.district, [...(byDistrict.get(c.district) ?? []), c]);
	const total = (list: SeatCard[]) => list.reduce((s, c) => s + c.passengerCount, 0);
	const order = [...byDistrict].sort((a, b) => total(b[1]) - total(a[1]) || a[0].localeCompare(b[0]));

	const plan: SeatPlan[] = [];
	for (const [district, list] of order) {
		let remaining = total(list);
		for (const card of [...list].sort((a, b) => b.passengerCount - a.passengerCount)) {
			const fits = runs.filter((r) => r.free >= card.passengerCount);
			const own = fits.filter((r) => r.districts.has(district)).sort((a, b) => a.free - b.free)[0];
			const empty = fits.filter((r) => r.districts.size === 0);
			const fresh =
				empty.filter((r) => r.free >= remaining).sort((a, b) => a.free - b.free)[0] ?? empty.sort((a, b) => b.free - a.free)[0];
			const nearest = fits
				.filter((r) => r.districts.size > 0)
				.map((r) => ({ r, d: runDistance(r, district) }))
				.sort((a, b) => a.d - b.d || a.r.districts.size - b.r.districts.size || a.r.free - b.r.free)[0]?.r;
			const target = own ?? fresh ?? nearest;
			remaining -= card.passengerCount;
			if (!target) continue;
			target.free -= card.passengerCount;
			target.districts.add(district);
			plan.push({ orderLegId: card.orderLegId, vehicleRunId: target.runId, seatCount: card.passengerCount });
		}
	}
	return plan;
}
