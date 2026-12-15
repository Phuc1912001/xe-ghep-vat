/*
 * Service worker của Xe Ghép VAT: mở được trang khi mất mạng (đặc biệt là trang tra cứu vé).
 * - Trang (điều hướng): lấy từ mạng trước, mất mạng thì dùng bản index.html đã lưu.
 * - /assets/* (tên file có mã băm, không bao giờ đổi): lấy từ bộ nhớ trước.
 * - Ảnh, icon, manifest: trả bản lưu ngay rồi cập nhật ngầm.
 * - /api/* không bao giờ lưu: dữ liệu đơn, ghế, thanh toán phải luôn mới.
 */
const VERSION = "v1";
const SHELL = `xgv-shell-${VERSION}`;
const ASSETS = `xgv-assets-${VERSION}`;
const MAX_ASSETS = 150;

self.addEventListener("install", (event) => {
	event.waitUntil(
		caches
			.open(SHELL)
			.then((c) => c.addAll(["/", "/manifest.webmanifest", "/icon.svg", "/icon-192.png"]))
			.then(() => self.skipWaiting()),
	);
});

self.addEventListener("activate", (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== ASSETS).map((k) => caches.delete(k))))
			.then(() => self.clients.claim()),
	);
});

async function trim(cacheName, max) {
	const cache = await caches.open(cacheName);
	const keys = await cache.keys();
	await Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map((k) => cache.delete(k)));
}

async function networkFirstPage(request) {
	try {
		const res = await fetch(request);
		if (res.ok) {
			const cache = await caches.open(SHELL);
			await cache.put("/", res.clone());
		}
		return res;
	} catch {
		return (await caches.match("/", { cacheName: SHELL })) ?? Response.error();
	}
}

async function cacheFirst(request) {
	const hit = await caches.match(request);
	if (hit) return hit;
	const res = await fetch(request);
	if (res.ok) {
		const cache = await caches.open(ASSETS);
		await cache.put(request, res.clone());
		trim(ASSETS, MAX_ASSETS);
	}
	return res;
}

async function staleWhileRevalidate(request) {
	const hit = await caches.match(request);
	const update = fetch(request)
		.then(async (res) => {
			if (res.ok) await (await caches.open(ASSETS)).put(request, res.clone());
			return res;
		})
		.catch(() => hit ?? Response.error());
	return hit ?? update;
}

self.addEventListener("fetch", (event) => {
	const { request } = event;
	if (request.method !== "GET") return;
	const url = new URL(request.url);
	if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

	if (request.mode === "navigate") event.respondWith(networkFirstPage(request));
	else if (url.pathname.startsWith("/assets/")) event.respondWith(cacheFirst(request));
	else if (/\.(png|svg|jpg|jpeg|webp|webmanifest|woff2?)$/.test(url.pathname)) event.respondWith(staleWhileRevalidate(request));
});
