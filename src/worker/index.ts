import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { sql } from "drizzle-orm";
import type { HealthResponse } from "@shared/types";
import { createDb } from "./db";
import { cronState } from "./lib/durable";
import { HttpError } from "./lib/errors";
import { expireOrders, reconcilePendingPayments, syncSeatLegs } from "./lib/orders";
import { coreRoutes } from "./routes/admin/core";
import { orderRoutes } from "./routes/admin/orders";
import { peopleRoutes } from "./routes/admin/people";
import { moneyRoutes } from "./routes/admin/money";
import { concertViewRoutes, liveRoutes, vehicleRoutes } from "./routes/admin/vehicles";
import { checkInRoutes, driverRoutes } from "./routes/checkin";
import { publicRoutes } from "./routes/public";
import { renderPage, robotsTxt, sitemapXml } from "./routes/seo";
import { webhookRoutes } from "./routes/webhooks";
import type { AppEnv } from "./types";

export { SeatLeg } from "./durable/seat-leg";
export { VehicleLive } from "./durable/vehicle-live";

const app = new Hono<AppEnv>().basePath("/api");

/** Header bảo mật cho mọi phản hồi API; dữ liệu cá nhân không được lưu đệm ở trình duyệt hay proxy. */
app.use("*", async (c, next) => {
	await next();
	if (c.res.status === 101) return; // WebSocket
	try {
		c.res.headers.set("X-Content-Type-Options", "nosniff");
	} catch {
		c.res = new Response(c.res.body, c.res); // header của phản hồi từ Durable Object không sửa được
	}
	const h = c.res.headers;
	h.set("X-Content-Type-Options", "nosniff");
	h.set("X-Frame-Options", "DENY");
	h.set("Referrer-Policy", "strict-origin-when-cross-origin");
	h.set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
	h.set("Cross-Origin-Resource-Policy", "same-origin");
	if (new URL(c.req.url).protocol === "https:") h.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
	if (!h.has("Cache-Control")) h.set("Cache-Control", "no-store");
});

/**
 * Chống CSRF: yêu cầu thay đổi dữ liệu phải đến từ chính trang web này và gửi JSON.
 * Trang lạ không gửi được JSON sang đây (trình duyệt chặn vì không có CORS), còn form hay ảnh thì bị chặn ở đây.
 * Webhook (payOS, SePay) gọi từ máy chủ nên được bỏ qua, chúng có chữ ký riêng.
 */
const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);
app.use("*", async (c, next) => {
	if (!UNSAFE.has(c.req.method) || c.req.path.startsWith("/api/webhooks/")) return next();
	const site = c.req.header("Sec-Fetch-Site");
	const origin = c.req.header("Origin");
	if ((site && site !== "same-origin" && site !== "none") || (origin && origin !== new URL(c.req.url).origin))
		return c.json({ error: "Yêu cầu không hợp lệ" }, 403);
	const hasBody = Number(c.req.header("Content-Length") ?? 0) > 0 || c.req.header("Transfer-Encoding") !== undefined;
	if (hasBody && !(c.req.header("Content-Type") ?? "").toLowerCase().startsWith("application/json"))
		return c.json({ error: "Dữ liệu gửi lên không hợp lệ" }, 415);
	return next();
});

app.use(
	"*",
	bodyLimit({ maxSize: 64 * 1024, onError: (c) => c.json({ error: "Dữ liệu gửi lên quá lớn" }, 413) }),
);

app.get("/health", (c) => c.json<HealthResponse>({ status: "ok", time: new Date().toISOString() }));

/** Mỗi request một kết nối database, đóng khi xong. */
app.use("*", async (c, next) => {
	const db = createDb(c.env.DATABASE_URL);
	c.set("db", db);
	try {
		await next();
	} finally {
		c.executionCtx.waitUntil(db.close());
	}
});

/** Kiểm tra kết nối database. Tách riêng để /api/health không đánh thức Neon. */
app.get("/health/db", async (c) => {
	const started = Date.now();
	try {
		await c.get("db").execute(sql`select 1`);
		return c.json({ status: "ok", latencyMs: Date.now() - started });
	} catch (err) {
		console.error("DB health check failed", err);
		return c.json({ status: "error" }, 503);
	}
});

app.route("/", publicRoutes);
app.route("/checkin", checkInRoutes);
app.route("/driver", driverRoutes);
app.route("/webhooks", webhookRoutes);
app.route("/admin", coreRoutes);
app.route("/admin/orders", orderRoutes);
app.route("/admin/vehicles", vehicleRoutes);
app.route("/admin/live", liveRoutes);
app.route("/admin/by-concert", concertViewRoutes);
app.route("/admin/money", moneyRoutes);
app.route("/admin", peopleRoutes);

app.notFound((c) => c.json({ error: "Không tìm thấy" }, 404));

app.onError((err, c) => {
	if (err instanceof HttpError) return c.json({ error: err.message, code: err.code }, err.status);
	if (err instanceof SyntaxError) return c.json({ error: "Dữ liệu gửi lên không hợp lệ" }, 400);
	console.error("Unhandled error", err);
	return c.json({ error: "Có lỗi xảy ra, vui lòng thử lại" }, 500);
});

export default {
	/** /api/* đi qua Hono; các trang HTML (xem run_worker_first trong wrangler.json) được chèn thẻ SEO. */
	fetch(req, env, ctx) {
		const path = new URL(req.url).pathname;
		if (path === "/api" || path.startsWith("/api/")) return app.fetch(req, env, ctx);
		if (path === "/robots.txt") return robotsTxt(req, env);
		if (path === "/sitemap.xml") return sitemapXml(req, env, ctx);
		if (req.method === "GET" || req.method === "HEAD") return renderPage(req, env, ctx);
		return env.ASSETS.fetch(req);
	},

	/**
	 * Cron mỗi phút: đối chiếu tiền với payOS, huỷ đơn quá hạn giữ chỗ; 15 phút một lần đồng bộ lại số ghế.
	 * Chỉ làm khi còn đơn chờ thanh toán (mốc do POST /orders ghi). Không có thì không mở database,
	 * để Neon được ngủ, không tốn giờ chạy của gói miễn phí. Hỏi mốc lỗi thì vẫn chạy cho chắc.
	 */
	async scheduled(controller, env, ctx) {
		const busy = await cronState(env)
			.hasPending()
			.catch(() => true);
		if (!busy) return;
		const db = createDb(env.DATABASE_URL);
		try {
			// Đối chiếu payOS trước khi cho hết hạn: tiền đã về mà webhook lạc thì vẫn kịp chốt đơn
			const minute = new Date(controller.scheduledTime).getUTCMinutes();
			const recovered = await reconcilePendingPayments(db, env, minute % 10 === 0).catch((e) => {
				console.error("Đối chiếu payOS lỗi", e);
				return 0;
			});
			if (recovered) console.log(`Recovered ${recovered} paid orders from payOS`);
			const expired = await expireOrders(db);
			if (expired) console.log(`Expired ${expired} orders`);
			if (minute % 15 === 0) await syncSeatLegs(db, env);
		} finally {
			ctx.waitUntil(db.close());
		}
	},
} satisfies ExportedHandler<Env>;
