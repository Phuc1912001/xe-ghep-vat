import { DurableObject } from "cloudflare:workers";

/**
 * Mỗi chặng xe một SeatLeg. Mọi lượt giữ ghế của chặng đi qua đây lần lượt từng cái,
 * nên không bao giờ bán quá sức chứa dù hàng nghìn người đặt cùng lúc,
 * và không phải khoá database.
 */
export class SeatLeg extends DurableObject<Env> {
	private sql: SqlStorage;

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
		this.sql.exec(`CREATE TABLE IF NOT EXISTS holds (
			order_code TEXT PRIMARY KEY,
			seats INTEGER NOT NULL,
			expires_at INTEGER,
			paid INTEGER NOT NULL DEFAULT 0
		)`);
	}

	private purge() {
		this.sql.exec("DELETE FROM holds WHERE paid = 0 AND expires_at < ?", Date.now());
	}

	private used(): number {
		return this.sql.exec<{ u: number }>("SELECT COALESCE(SUM(seats), 0) AS u FROM holds").one().u;
	}

	/** Giữ ghế cho đơn đến hết hạn giữ chỗ. Gọi lại với cùng mã đơn không tính hai lần. */
	reserve(orderCode: string, seats: number, capacity: number, expiresAt: number): { ok: boolean; remaining: number } {
		this.purge();
		const existing = this.sql.exec("SELECT 1 FROM holds WHERE order_code = ?", orderCode).toArray();
		if (existing.length) return { ok: true, remaining: capacity - this.used() };
		const used = this.used();
		if (used + seats > capacity) return { ok: false, remaining: Math.max(0, capacity - used) };
		this.sql.exec("INSERT INTO holds (order_code, seats, expires_at) VALUES (?, ?, ?)", orderCode, seats, expiresAt);
		return { ok: true, remaining: capacity - used - seats };
	}

	/** Đơn đã trả tiền: giữ ghế vĩnh viễn (kể cả tiền về sau khi hết hạn giữ chỗ). */
	confirm(orderCode: string, seats: number): void {
		this.sql.exec(
			"INSERT INTO holds (order_code, seats, expires_at, paid) VALUES (?, ?, NULL, 1) ON CONFLICT(order_code) DO UPDATE SET paid = 1, expires_at = NULL, seats = excluded.seats",
			orderCode,
			seats,
		);
	}

	release(orderCode: string): void {
		this.sql.exec("DELETE FROM holds WHERE order_code = ?", orderCode);
	}

	remaining(capacity: number): number {
		this.purge();
		return Math.max(0, capacity - this.used());
	}

	/** Đồng bộ lại từ database (cron), phòng khi hai bên lệch nhau. */
	sync(holds: { orderCode: string; seats: number; expiresAt: number | null; paid: boolean }[]): void {
		this.ctx.storage.transactionSync(() => {
			this.sql.exec("DELETE FROM holds");
			for (const h of holds) {
				this.sql.exec(
					"INSERT INTO holds (order_code, seats, expires_at, paid) VALUES (?, ?, ?, ?)",
					h.orderCode,
					h.seats,
					h.expiresAt,
					h.paid ? 1 : 0,
				);
			}
		});
	}
}
