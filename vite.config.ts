import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig({
	plugins: [react(), tailwindcss(), cloudflare()],
	build: {
		rollupOptions: {
			output: {
				// React + router ít khi đổi: để gói riêng thì sau mỗi lần deploy trình duyệt vẫn dùng lại bản đã lưu.
				// GSAP để gói riêng, chỉ trang chủ tải (nếu không Rollup gộp nó vào gói dùng chung với trang đặt xe).
				manualChunks: (id) =>
					/node_modules\/(react|react-dom|scheduler|react-router)\//.test(id)
						? "react"
						: /node_modules\/(gsap|@gsap)\//.test(id)
							? "gsap"
							: undefined,
			},
		},
	},
	resolve: {
		alias: {
			"@": path.resolve(__dirname, "./src/react-app"),
			"@shared": path.resolve(__dirname, "./src/shared"),
		},
	},
});
