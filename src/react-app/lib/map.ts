/** Phần dùng chung cho bản đồ điểm đón (Google Maps hoặc Leaflet). */
import type { PickupPointDto } from "@shared/types";

export interface PickupMapProps {
	points: PickupPointDto[];
	selectedId?: number | null;
	highlightIds?: number[];
	userLocation?: { lat: number; lng: number } | null;
	onSelect?: (id: number) => void;
	onMapClick?: (pos: { lat: number; lng: number }) => void;
	className?: string;
}

export const HANOI = { lat: 21.0278, lng: 105.8342 };
export const DEFAULT_MAP_CLASS = "h-64 w-full overflow-hidden rounded-lg";

/** Đọc màu từ biến CSS của theme (không viết cứng mã màu trong component). */
export function themeColor(name: "primary" | "muted-foreground" | "location" | "background") {
	return getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`).trim();
}

/** Link chỉ đường Google Maps tới một điểm (mở app trên điện thoại). */
export function directionsUrl(p: { lat: number; lng: number }) {
	return `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
}
