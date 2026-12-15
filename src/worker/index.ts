import { Hono } from "hono";
import { sql } from "drizzle-orm";
import type { HealthResponse } from "@shared/types";
import { createDb } from "./db";
import { HttpError } from "./lib/errors";
import { expireOrders, syncSeatLegs } from "./lib/orders";
import { coreRoutes } from "./routes/admin/core";
import { orderRoutes } from "./routes/admin/orders";
import { peopleRoutes } from "./routes/admin/people";
import { liveRoutes, vehicleRoutes } from "./routes/admin/vehicles";
import { checkInRoutes, driverRoutes } from "./routes/checkin";
import { publicRoutes } from "./routes/public";
import { webhookRoutes } from "./routes/webhooks";
import type { AppEnv } from "./types";

export { SeatLeg } from "./durable/seat-leg";
export { VehicleLive } from "./durable/vehicle-live";

const app = new Hono<AppEnv>().basePath("/api");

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
app.route("/admin", peopleRoutes);

app.notFound((c) => c.json({ error: "Không tìm thấy" }, 404));

app.onError((err, c) => {
	if (err instanceof HttpError) return c.json({ error: err.message, code: err.code }, err.status);
	if (err instanceof SyntaxError) return c.json({ error: "Dữ liệu gửi lên không hợp lệ" }, 400);
	console.error("Unhandled error", err);
	return c.json({ error: "Có lỗi xảy ra, vui lòng thử lại" }, 500);
});

export default {
	fetch: app.fetch,

	/** Cron mỗi phút: huỷ đơn quá hạn giữ chỗ; 15 phút một lần đồng bộ lại số ghế. */
	async scheduled(controller, env, ctx) {
		const db = createDb(env.DATABASE_URL);
		try {
			const expired = await expireOrders(db);
			if (expired) console.log(`Expired ${expired} orders`);
			if (new Date(controller.scheduledTime).getUTCMinutes() % 15 === 0) await syncSeatLegs(db, env);
		} finally {
			ctx.waitUntil(db.close());
		}
	},
} satisfies ExportedHandler<Env>;
