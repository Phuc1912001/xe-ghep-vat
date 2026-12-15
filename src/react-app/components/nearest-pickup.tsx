import { lazy, Suspense, useMemo, useState } from "react";
import { LocateFixed, MapPin, MapPinned, Search } from "lucide-react";
import { toast } from "sonner";
import { formatDistance } from "@shared/format";
import type { PickupPointDto } from "@shared/types";
import { Button } from "@/components/ui/button";
import { Skeleton, Spinner } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { distanceMeters } from "@/lib/utils";

const PickupMap = lazy(() => import("./pickup-map"));

interface Place {
	label: string;
	lat: number;
	lng: number;
}

/** Tìm địa chỉ bằng Nominatim (OpenStreetMap). Theo quy định của Nominatim: chỉ tìm khi bấm, không gợi ý theo từng phím. */
async function searchPlaces(q: string): Promise<Place[]> {
	const params = new URLSearchParams({
		format: "jsonv2",
		q,
		countrycodes: "vn",
		viewbox: "105.55,21.25,106.05,20.8",
		bounded: "1",
		limit: "5",
		"accept-language": "vi",
	});
	const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`);
	if (!res.ok) throw new Error("search failed");
	const rows = (await res.json()) as { display_name: string; lat: string; lon: string }[];
	return rows.map((r) => ({ label: r.display_name.split(", Việt Nam")[0], lat: Number(r.lat), lng: Number(r.lon) }));
}

export function NearestPickupDialog({
	open,
	onOpenChange,
	points,
	onSelect,
	title = "Tìm điểm đón gần bạn",
}: {
	open: boolean;
	onOpenChange: (o: boolean) => void;
	points: PickupPointDto[];
	onSelect: (id: number) => void;
	title?: string;
}) {
	const [query, setQuery] = useState("");
	const [places, setPlaces] = useState<Place[] | null>(null);
	const [searching, setSearching] = useState(false);
	const [locating, setLocating] = useState(false);
	const [origin, setOrigin] = useState<{ lat: number; lng: number; label?: string } | null>(null);
	const [picked, setPicked] = useState<number | null>(null);

	const nearest = useMemo(() => {
		if (!origin) return [];
		return points
			.map((p) => ({ p, d: distanceMeters(origin, p) }))
			.sort((a, b) => a.d - b.d)
			.slice(0, 5);
	}, [origin, points]);

	async function onSearch(e: React.FormEvent) {
		e.preventDefault();
		if (query.trim().length < 3) return;
		setSearching(true);
		try {
			const r = await searchPlaces(query.trim());
			setPlaces(r);
			if (!r.length) toast("Không tìm thấy địa chỉ này, thử gõ tên đường hoặc chọn trên bản đồ");
		} catch {
			toast.error("Không tìm được địa chỉ, thử lại sau");
		} finally {
			setSearching(false);
		}
	}

	function useMyLocation() {
		if (!navigator.geolocation) return toast.error("Máy không hỗ trợ định vị");
		setLocating(true);
		navigator.geolocation.getCurrentPosition(
			(pos) => {
				setLocating(false);
				setPlaces(null);
				setOrigin({ lat: pos.coords.latitude, lng: pos.coords.longitude, label: "Vị trí hiện tại" });
			},
			() => {
				setLocating(false);
				toast.error("Chưa lấy được vị trí. Hãy cho phép truy cập vị trí hoặc gõ địa chỉ.");
			},
			{ enableHighAccuracy: true, timeout: 10000 },
		);
	}

	const choose = (id: number) => {
		onSelect(id);
		onOpenChange(false);
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange} title={title} className="md:max-w-2xl">
			<div className="flex flex-col gap-4">
				<form onSubmit={onSearch} className="flex gap-2">
					<div className="relative flex-1">
						<Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
						<Input
							value={query}
							onChange={(e) => setQuery(e.target.value)}
							placeholder="Nhập địa chỉ, tên đường, khách sạn…"
							className="pl-10"
							enterKeyHint="search"
						/>
					</div>
					<Button type="submit" variant="secondary" disabled={searching}>
						{searching ? <Spinner /> : "Tìm"}
					</Button>
				</form>

				{places && places.length > 0 && (
					<div className="flex flex-col overflow-hidden rounded-md border border-border">
						{places.map((pl) => (
							<button
								key={`${pl.lat},${pl.lng}`}
								type="button"
								onClick={() => {
									setOrigin(pl);
									setPlaces(null);
								}}
								className="flex items-start gap-2 border-b border-hairline px-3 py-3 text-left text-body-md last:border-0 hover:bg-muted"
							>
								<MapPin className="mt-0.5 size-5 shrink-0 text-primary" /> {pl.label}
							</button>
						))}
					</div>
				)}

				<div className="grid grid-cols-2 gap-2">
					<Button type="button" variant="outline" onClick={useMyLocation} disabled={locating}>
						{locating ? <Spinner /> : <LocateFixed />} Vị trí hiện tại
					</Button>
					<Button type="button" variant="outline" onClick={() => toast("Chạm vào bản đồ ở chỗ bạn muốn đón")}>
						<MapPinned /> Chọn trên bản đồ
					</Button>
				</div>

				<Suspense fallback={<Skeleton className="h-64 w-full" />}>
					<PickupMap
						points={points}
						selectedId={picked ?? nearest[0]?.p.id ?? null}
						userLocation={origin}
						onSelect={(id) => setPicked(id)}
						onMapClick={(pos) => {
							setPlaces(null);
							setPicked(null);
							setOrigin({ ...pos, label: "Điểm đã chọn trên bản đồ" });
						}}
					/>
				</Suspense>

				{origin ? (
					<div className="flex flex-col gap-2">
						<p className="text-label-md text-muted-foreground">
							Điểm đón gần {origin.label ? `"${origin.label}"` : "bạn"} nhất · khoảng cách đường chim bay
						</p>
						{nearest.map(({ p, d }) => (
							<div
								key={p.id}
								className="flex items-center justify-between gap-3 rounded-md border border-border p-3 data-[picked=true]:border-primary data-[picked=true]:bg-primary-soft"
								data-picked={picked === p.id}
							>
								<div className="min-w-0">
									<p className="text-label-lg">{p.name}</p>
									<p className="text-body-sm text-muted-foreground">
										{p.address} · <span className="tabular-nums">{formatDistance(d)}</span>
									</p>
								</div>
								<Button size="sm" onClick={() => choose(p.id)}>
									Chọn điểm này
								</Button>
							</div>
						))}
					</div>
				) : (
					picked && (
						<div className="flex items-center justify-between gap-3 rounded-md border border-primary bg-primary-soft p-3">
							<p className="text-label-lg">{points.find((p) => p.id === picked)?.name}</p>
							<Button size="sm" onClick={() => choose(picked)}>
								Chọn điểm này
							</Button>
						</div>
					)
				)}
			</div>
		</Dialog>
	);
}
