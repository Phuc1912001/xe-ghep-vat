import { Hono } from "hono";
import { sql } from "drizzle-orm";
import type { HealthResponse } from "@shared/types";
import { createDb } from "./db";

const app = new Hono<{ Bindings: Env }>();

app.get("/api/health", (c) =>
	c.json<HealthResponse>({ status: "ok", time: new Date().toISOString() }),
);

/** Kiểm tra kết nối database. Tách riêng để /api/health không đánh thức Neon. */
app.get("/api/health/db", async (c) => {
	const started = Date.now();
	try {
		const db = createDb(c.env.DATABASE_URL);
		await db.execute(sql`select 1`);
		return c.json({ status: "ok", latencyMs: Date.now() - started });
	} catch (err) {
		console.error("DB health check failed", err);
		return c.json({ status: "error" }, 503);
	}
});

export default app;
