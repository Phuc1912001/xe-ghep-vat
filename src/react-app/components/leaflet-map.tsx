/** Bản đồ điểm đón dự phòng (Leaflet + OpenStreetMap) khi chưa có khoá Google Maps. */
import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { DEFAULT_MAP_CLASS, HANOI, themeColor, type PickupMapProps } from "@/lib/map";

export default function PickupMap({ points, selectedId, highlightIds, userLocation, onSelect, onMapClick, className }: PickupMapProps) {
	const el = useRef<HTMLDivElement>(null);
	const map = useRef<L.Map | null>(null);
	const layer = useRef<L.LayerGroup | null>(null);
	const userLayer = useRef<L.LayerGroup | null>(null);
	const handlers = useRef({ onSelect, onMapClick });
	useEffect(() => {
		handlers.current = { onSelect, onMapClick };
	});

	useEffect(() => {
		if (!el.current || map.current) return;
		const m = L.map(el.current, { zoomControl: true, attributionControl: true }).setView([HANOI.lat, HANOI.lng], 12);
		L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
			maxZoom: 19,
			attribution: "&copy; OpenStreetMap",
		}).addTo(m);
		m.on("click", (e: L.LeafletMouseEvent) => handlers.current.onMapClick?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
		layer.current = L.layerGroup().addTo(m);
		userLayer.current = L.layerGroup().addTo(m);
		map.current = m;
		return () => {
			m.remove();
			map.current = null;
		};
	}, []);

	useEffect(() => {
		const g = layer.current;
		if (!g) return;
		g.clearLayers();
		const primary = themeColor("primary");
		const muted = themeColor("muted-foreground");
		for (const p of points) {
			const selected = p.id === selectedId;
			const hl = !highlightIds || highlightIds.includes(p.id);
			L.circleMarker([p.lat, p.lng], {
				radius: selected ? 11 : 8,
				color: themeColor("background"),
				weight: 2,
				fillColor: hl || selected ? primary : muted,
				fillOpacity: selected ? 1 : hl ? 0.85 : 0.5,
			})
				.bindTooltip(p.name, { direction: "top", offset: [0, -8] })
				.on("click", () => handlers.current.onSelect?.(p.id))
				.addTo(g);
		}
	}, [points, selectedId, highlightIds]);

	useEffect(() => {
		const m = map.current;
		const g = userLayer.current;
		if (!m || !g) return;
		g.clearLayers();
		if (userLocation) {
			L.circleMarker([userLocation.lat, userLocation.lng], { radius: 8, color: themeColor("background"), weight: 3, fillColor: themeColor("location"), fillOpacity: 1 })
				.bindTooltip("Vị trí của bạn")
				.addTo(g);
		}
	}, [userLocation]);

	// Bay tới điểm đang chọn / vị trí người dùng / vừa khung các điểm nổi bật
	useEffect(() => {
		const m = map.current;
		if (!m) return;
		const sel = points.find((p) => p.id === selectedId);
		if (sel && userLocation) {
			m.flyToBounds(L.latLngBounds([sel.lat, sel.lng], [userLocation.lat, userLocation.lng]).pad(0.4), { duration: 0.6 });
		} else if (sel) m.flyTo([sel.lat, sel.lng], 15, { duration: 0.6 });
		else if (userLocation) m.flyTo([userLocation.lat, userLocation.lng], 14, { duration: 0.6 });
		else if (highlightIds?.length) {
			const hl = points.filter((p) => highlightIds.includes(p.id));
			if (hl.length) m.flyToBounds(L.latLngBounds(hl.map((p) => [p.lat, p.lng] as L.LatLngTuple)).pad(0.3), { duration: 0.6, maxZoom: 15 });
		}
	}, [selectedId, userLocation, highlightIds, points]);

	return <div ref={el} className={className ?? DEFAULT_MAP_CLASS} />;
}
