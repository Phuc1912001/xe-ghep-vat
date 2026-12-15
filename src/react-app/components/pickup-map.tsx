/** Bản đồ điểm đón: Google Maps khi đã cấu hình khoá, không thì (hoặc khi khoá lỗi) dùng Leaflet. */
import { lazy, Suspense, useState } from "react";
import { Skeleton } from "@/components/ui/card";
import { useSiteConfig } from "@/components/site-layout";
import { DEFAULT_MAP_CLASS, type PickupMapProps } from "@/lib/map";

const GoogleMap = lazy(() => import("./google-map"));
const LeafletMap = lazy(() => import("./leaflet-map"));

export default function PickupMap(props: PickupMapProps) {
	const cfg = useSiteConfig();
	const [googleFailed, setGoogleFailed] = useState(false);
	const fallback = <Skeleton className={props.className ?? DEFAULT_MAP_CLASS} />;
	if (!cfg.loaded) return fallback;
	return (
		<Suspense fallback={fallback}>
			{cfg.googleMapsKey && !googleFailed ? (
				<GoogleMap {...props} apiKey={cfg.googleMapsKey} onFail={() => setGoogleFailed(true)} />
			) : (
				<LeafletMap {...props} />
			)}
		</Suspense>
	);
}
