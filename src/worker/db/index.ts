import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/**
 * Tạo kết nối database. Mỗi request một kết nối, đóng lại khi request xong.
 * Workers không hỗ trợ channel binding của Postgres, nên bỏ tham số này khỏi
 * connection string của Neon; kết nối vẫn được mã hoá TLS (sslmode=require).
 */
export function createDb(databaseUrl: string) {
	const url = new URL(databaseUrl);
	url.searchParams.delete("channel_binding");
	const client = postgres(url.toString(), { max: 5, fetch_types: false, prepare: false });
	const db = drizzle(client, { schema, casing: "snake_case" });
	return Object.assign(db, { close: () => client.end({ timeout: 5 }) });
}

export type Db = ReturnType<typeof createDb>;
export { schema };
