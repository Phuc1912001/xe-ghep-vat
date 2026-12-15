import { Hono } from "hono";
import type { HealthResponse } from "../shared/types";

const app = new Hono<{ Bindings: Env }>();

app.get("/api/health", (c) =>
	c.json<HealthResponse>({ status: "ok", time: new Date().toISOString() }),
);

export default app;
