import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

// Connection string lấy từ .dev.vars (không commit), hoặc biến môi trường khi chạy CI
if (!process.env.DATABASE_URL && existsSync(".dev.vars")) {
	process.loadEnvFile(".dev.vars");
}

export default defineConfig({
	dialect: "postgresql",
	schema: "./src/worker/db/schema.ts",
	out: "./drizzle",
	casing: "snake_case",
	dbCredentials: {
		url: process.env.DATABASE_URL ?? "",
	},
});
