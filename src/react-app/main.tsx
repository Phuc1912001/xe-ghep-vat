import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, Link, RouterProvider } from "react-router";
import { LazyMotion, MotionConfig } from "motion/react";
import { Toaster } from "sonner";
import { ConfirmHost } from "@/components/ui/confirm";
import "./index.css";
import { OfflineBanner } from "@/components/offline-banner";
import { PublicLayout } from "@/components/site-layout";
import { EmptyState } from "@/components/ui/card";

// Trang chủ (kèm GSAP ~120KB) tách gói riêng: khách mở link /book/... không phải tải GSAP.
// Đang ở trang chủ thì bắt đầu tải ngay khi gói chính chạy, không đợi router.
const loadHome = () => import("@/pages/home");
if (location.pathname === "/") void loadHome();

const loadFeatures = () => import("@/lib/motion-features").then((m) => m.default);

function NotFound() {
	return (
		<EmptyState title="Không tìm thấy trang">
			<Link to="/" className="text-primary">
				Về trang chủ
			</Link>
		</EmptyState>
	);
}

const page = (load: () => Promise<{ default: React.ComponentType }>) => async () => ({ Component: (await load()).default });
/** Hiện trong lúc tải gói của trang đầu tiên (trống, giống trước; khai báo để router không cảnh báo). */
const Loading = () => null;

const router = createBrowserRouter([
	{
		element: <PublicLayout />,
		HydrateFallback: Loading,
		children: [
			{ index: true, lazy: page(loadHome) },
			{ path: "book/:code", lazy: page(() => import("@/pages/book")) },
			{ path: "book/:code/thong-tin", lazy: page(() => import("@/pages/book-info")) },
			{ path: "thanh-toan/:code", lazy: page(() => import("@/pages/pay")) },
			{ path: "tra-cuu", lazy: page(() => import("@/pages/lookup")) },
			{ path: "huong-dan", lazy: page(() => import("@/pages/guide")) },
			{ path: "*", element: <NotFound /> },
		],
	},
	{ path: "dd/:code", HydrateFallback: Loading, lazy: page(() => import("@/pages/checkin")) },
	{ path: "phu-xe/:code", HydrateFallback: Loading, lazy: page(() => import("@/pages/driver")) },
	{ path: "admin/*", HydrateFallback: Loading, lazy: page(() => import("@/pages/admin/app")) },
]);

// Không tải được gói JS của trang (thường do vừa deploy bản mới, file cũ đã bị thay, hoặc mạng chập chờn):
// tự tải lại trang một lần để lấy bản mới, thay vì hiện màn hình lỗi. Chặn lặp: tối đa 1 lần mỗi 30 giây.
window.addEventListener("vite:preloadError", (event) => {
	const last = Number(sessionStorage.getItem("xgv-reload-at") ?? 0);
	if (Date.now() - last < 30_000) return;
	sessionStorage.setItem("xgv-reload-at", String(Date.now()));
	event.preventDefault();
	location.reload();
});

// Cài service worker để mở được web và xem vé đã lưu khi mất mạng (chỉ bản build)
if (import.meta.env.PROD && "serviceWorker" in navigator) {
	window.addEventListener("load", () => {
		navigator.serviceWorker.register("/sw.js").catch(() => undefined);
	});
}

createRoot(document.getElementById("root")!).render(
	<StrictMode>
		<MotionConfig reducedMotion="user">
			<LazyMotion features={loadFeatures} strict>
				<RouterProvider router={router} />
				<OfflineBanner />
				<ConfirmHost />
				<Toaster position="top-center" toastOptions={{ className: "font-sans" }} />
			</LazyMotion>
		</MotionConfig>
	</StrictMode>,
);
