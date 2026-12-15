import { useSyncExternalStore } from "react";
import { WifiOff } from "lucide-react";

function subscribe(cb: () => void) {
	window.addEventListener("online", cb);
	window.addEventListener("offline", cb);
	return () => {
		window.removeEventListener("online", cb);
		window.removeEventListener("offline", cb);
	};
}

/** Thanh báo mất mạng ở đáy màn hình; có mạng lại thì tự ẩn và các trang tự tải lại. */
export function OfflineBanner() {
	const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
	if (online) return null;
	return (
		<div
			role="status"
			className="fixed inset-x-3 bottom-3 z-[60] mx-auto flex max-w-md items-center gap-2 rounded-md bg-foreground px-4 py-3 text-body-sm text-background shadow-card animate-in fade-in-0 slide-in-from-bottom-2"
		>
			<WifiOff className="size-5 shrink-0" />
			Mất kết nối mạng. Có mạng lại trang sẽ tự cập nhật.
		</div>
	);
}
