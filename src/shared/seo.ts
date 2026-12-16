/** Tiêu đề và mô tả trang, dùng chung cho Worker (chèn vào HTML) và app (đổi tiêu đề tab khi chuyển trang). */
import { formatDateRange, formatVnd } from "./format";
import { PRICE_PER_LEG } from "./pricing";

export const SITE_NAME = "Xe Ghép VAT";
const ONE_WAY = formatVnd(PRICE_PER_LEG);
const TWO_WAY = formatVnd(PRICE_PER_LEG * 2);

export const DEFAULT_DESCRIPTION = `Xe ghép đi concert ở Hà Nội: đón tận quận, ${ONE_WAY} một chiều, ${TWO_WAY} hai chiều, không phụ phí. Đặt online, thanh toán VietQR, điểm danh lên xe bằng số điện thoại.`;

export const TITLES = {
	home: `Xe ghép đi concert Hà Nội – đón tận quận, ${ONE_WAY}/chiều | ${SITE_NAME}`,
	guide: `Hướng dẫn đặt xe ghép đi concert từng bước, có ảnh | ${SITE_NAME}`,
	lookup: `Tra cứu vé xe ghép concert | ${SITE_NAME}`,
};

type ConcertLike = { name: string; venue: string; startDate: string; endDate: string };

/** "Xe ghép đi concert G-DRAGON (08/11 – 09/11/2025)" */
export function concertHeadline(c: ConcertLike) {
	const what = /concert/i.test(c.name) ? c.name : `concert ${c.name}`;
	return `Xe ghép đi ${what} (${formatDateRange(c.startDate, c.endDate)})`;
}

export const concertTitle = (c: ConcertLike) => `${concertHeadline(c)} | ${SITE_NAME}`;

export const concertDescription = (c: ConcertLike) =>
	`Đặt xe ghép đi ${c.name} tại ${c.venue}, ${formatDateRange(c.startDate, c.endDate)}. Đón tận quận ở Hà Nội, ${ONE_WAY} một chiều, ${TWO_WAY} hai chiều, không phụ phí. Thanh toán VietQR, nhận vé ngay.`;
