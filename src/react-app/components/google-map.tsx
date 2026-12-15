/** Bản đồ điểm đón bằng Google Maps. Chỉ tải khi có khoá API (xem pickup-map.tsx). */
import { useEffect, useRef } from "react";
import { DEFAULT_MAP_CLASS, directionsUrl, HANOI, themeColor, type PickupMapProps } from "@/lib/map";

type Libs = { Map: typeof google.maps.Map; Marker: typeof google.maps.Marker; InfoWindow: typeof google.maps.InfoWindow };

let loader: Promise<Libs> | null = null;
const authListeners = new Set<() => void>();

/** Nạp script Google Maps một lần cho cả trang. */
function loadGoogleMaps(key: string): Promise<Libs> {
	if (loader) return loader;
	loader = new Promise<Libs>((resolve, reject) => {
		const w = window as unknown as Record<string, unknown>;
		w.__xgvMapsReady = async () => {
			try {
				const [maps, marker] = await Promise.all([
					google.maps.importLibrary("maps") as Promise<google.maps.MapsLibrary>,
					google.maps.importLibrary("marker") as Promise<google.maps.MarkerLibrary>,
				]);
				resolve({ Map: maps.Map, Marker: marker.Marker, InfoWindow: maps.InfoWindow });
			} catch (err) {
				reject(err);
			}
		};
		// Google gọi hàm này khi khoá sai, chưa bật thanh toán hoặc sai tên miền
		w.gm_authFailure = () => authListeners.forEach((fn) => fn());
		const s = document.createElement("script");
		s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&language=vi&region=VN&loading=async&callback=__xgvMapsReady`;
		s.async = true;
		s.onerror = () => {
			loader = null;
			reject(new Error("Không tải được Google Maps"));
		};
		document.head.appendChild(s);
	});
	return loader;
}

/** Chạy fn ngay nếu bản đồ đã sẵn sàng, không thì xếp hàng chờ; trả về hàm huỷ cho useEffect. */
function whenReady(map: { current: unknown }, queue: { current: (() => void)[] }, fn: () => void) {
	if (map.current) {
		fn();
		return;
	}
	queue.current.push(fn);
	return () => {
		queue.current = queue.current.filter((f) => f !== fn);
	};
}

/** Ghim dạng giọt nước, tô màu theo theme. */
function pinIcon(color: string, big: boolean): google.maps.Icon {
	const w = big ? 36 : 28;
	const h = Math.round(w * 1.33);
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 32" width="${w}" height="${h}"><path d="M12 31s10-10.3 10-18.5C22 6.1 17.5 1 12 1S2 6.1 2 12.5C2 20.7 12 31 12 31z" fill="${color}" stroke="white" stroke-width="2"/><circle cx="12" cy="12.5" r="4" fill="white"/></svg>`;
	return {
		url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
		scaledSize: new google.maps.Size(w, h),
		anchor: new google.maps.Point(w / 2, h),
	};
}

// Ẩn bớt hàng quán, bến xe buýt cho bản đồ gọn, dễ nhìn điểm đón
const MAP_STYLES: google.maps.MapTypeStyle[] = [
	{ featureType: "poi.business", stylers: [{ visibility: "off" }] },
	{ featureType: "poi", elementType: "labels.icon", stylers: [{ visibility: "simplified" }] },
	{ featureType: "transit", elementType: "labels.icon", stylers: [{ visibility: "off" }] },
];

export default function GoogleMap({
	apiKey,
	onFail,
	points,
	selectedId,
	highlightIds,
	userLocation,
	onSelect,
	onMapClick,
	className,
}: PickupMapProps & { apiKey: string; onFail: () => void }) {
	const el = useRef<HTMLDivElement>(null);
	const libs = useRef<Libs | null>(null);
	const map = useRef<google.maps.Map | null>(null);
	const info = useRef<google.maps.InfoWindow | null>(null);
	const markers = useRef<google.maps.Marker[]>([]);
	const userMarker = useRef<google.maps.Marker | null>(null);
	const handlers = useRef({ onSelect, onMapClick, onFail });
	const ready = useRef<(() => void)[]>([]);
	useEffect(() => {
		handlers.current = { onSelect, onMapClick, onFail };
	});

	// Tạo bản đồ
	useEffect(() => {
		let cancelled = false;
		const fail = () => handlers.current.onFail();
		authListeners.add(fail);
		loadGoogleMaps(apiKey)
			.then((l) => {
				if (cancelled || !el.current) return;
				libs.current = l;
				const m = new l.Map(el.current, {
					center: HANOI,
					zoom: 12,
					disableDefaultUI: true,
					zoomControl: true,
					clickableIcons: false,
					gestureHandling: "cooperative",
					styles: MAP_STYLES,
				});
				m.addListener("click", (e: google.maps.MapMouseEvent) => {
					if (e.latLng) handlers.current.onMapClick?.({ lat: e.latLng.lat(), lng: e.latLng.lng() });
				});
				info.current = new l.InfoWindow();
				map.current = m;
				ready.current.forEach((fn) => fn());
			})
			.catch(fail);
		return () => {
			cancelled = true;
			authListeners.delete(fail);
			markers.current.forEach((mk) => mk.setMap(null));
			markers.current = [];
			userMarker.current?.setMap(null);
			userMarker.current = null;
			map.current = null;
		};
	}, [apiKey]);

	// Ghim điểm đón
	useEffect(
		() =>
			whenReady(map, ready, () => {
				const m = map.current!;
				const l = libs.current!;
				const primary = themeColor("primary");
				const muted = themeColor("muted-foreground");
				markers.current.forEach((mk) => mk.setMap(null));
				markers.current = points.map((p) => {
					const selected = p.id === selectedId;
					const hl = !highlightIds || highlightIds.includes(p.id);
					const mk = new l.Marker({
						map: m,
						position: { lat: p.lat, lng: p.lng },
						title: p.name,
						icon: pinIcon(hl || selected ? primary : muted, selected),
						opacity: hl || selected ? 1 : 0.6,
						zIndex: selected ? 1000 : hl ? 100 : 1,
					});
					mk.addListener("click", () => {
						handlers.current.onSelect?.(p.id);
						// Nội dung dựng bằng DOM để không chèn HTML từ dữ liệu
						const box = document.createElement("div");
						box.style.cssText = "font-family:inherit;max-width:220px;display:flex;flex-direction:column;gap:4px";
						const name = document.createElement("strong");
						name.textContent = p.name;
						const addr = document.createElement("span");
						addr.textContent = p.address;
						addr.style.cssText = `color:${muted};font-size:13px`;
						const link = document.createElement("a");
						link.href = p.mapsUrl || directionsUrl(p);
						link.target = "_blank";
						link.rel = "noreferrer";
						link.textContent = "Chỉ đường bằng Google Maps";
						link.style.cssText = `color:${primary};font-weight:600;font-size:13px`;
						box.append(name, addr, link);
						info.current?.setContent(box);
						info.current?.open({ map: m, anchor: mk });
					});
					return mk;
				});
			}),
		[points, selectedId, highlightIds],
	);

	// Chấm xanh "vị trí của bạn"
	useEffect(
		() =>
			whenReady(map, ready, () => {
				userMarker.current?.setMap(null);
				userMarker.current = null;
				if (!userLocation) return;
				userMarker.current = new libs.current!.Marker({
					map: map.current!,
					position: userLocation,
					title: "Vị trí của bạn",
					zIndex: 2000,
					icon: {
						path: google.maps.SymbolPath.CIRCLE,
						scale: 8,
						fillColor: themeColor("location"),
						fillOpacity: 1,
						strokeColor: themeColor("background"),
						strokeWeight: 3,
					},
				});
			}),
		[userLocation],
	);

	// Di chuyển tới điểm đang chọn / vị trí người dùng / vừa khung các điểm nổi bật
	useEffect(
		() =>
			whenReady(map, ready, () => {
				const m = map.current!;
				const sel = points.find((p) => p.id === selectedId);
				if (sel && userLocation) {
					const b = new google.maps.LatLngBounds();
					b.extend(sel);
					b.extend(userLocation);
					m.fitBounds(b, 48);
				} else if (sel) {
					m.panTo(sel);
					m.setZoom(15);
				} else if (userLocation) {
					m.panTo(userLocation);
					m.setZoom(14);
				} else if (highlightIds?.length) {
					const hl = points.filter((p) => highlightIds.includes(p.id));
					if (!hl.length) return;
					const b = new google.maps.LatLngBounds();
					hl.forEach((p) => b.extend(p));
					m.fitBounds(b, 40);
					if (hl.length === 1) m.setZoom(15);
				}
			}),
		[selectedId, userLocation, highlightIds, points],
	);

	return <div ref={el} className={className ?? DEFAULT_MAP_CLASS} />;
}
