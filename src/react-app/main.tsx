import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, Link, RouterProvider } from "react-router";
import { LazyMotion, MotionConfig } from "motion/react";
import { Toaster } from "sonner";
import "./index.css";
import { OfflineBanner } from "@/components/offline-banner";
import { PublicLayout } from "@/components/site-layout";
import { EmptyState } from "@/components/ui/card";
import HomePage from "@/pages/home";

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

const router = createBrowserRouter([
	{
		element: <PublicLayout />,
		children: [
			{ index: true, element: <HomePage /> },
			{ path: "book/:code", lazy: page(() => import("@/pages/book")) },
			{ path: "book/:code/thong-tin", lazy: page(() => import("@/pages/book-info")) },
			{ path: "thanh-toan/:code", lazy: page(() => import("@/pages/pay")) },
			{ path: "tra-cuu", lazy: page(() => import("@/pages/lookup")) },
			{ path: "*", element: <NotFound /> },
		],
	},
	{ path: "dd/:code", lazy: page(() => import("@/pages/checkin")) },
	{ path: "phu-xe/:code", lazy: page(() => import("@/pages/driver")) },
	{ path: "admin/*", lazy: page(() => import("@/pages/admin/app")) },
]);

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
				<Toaster position="top-center" toastOptions={{ className: "font-sans" }} />
			</LazyMotion>
		</MotionConfig>
	</StrictMode>,
);
