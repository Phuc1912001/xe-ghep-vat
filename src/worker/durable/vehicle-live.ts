import { DurableObject } from "cloudflare:workers";

/**
 * Mỗi xe của một chặng một VehicleLive:
 * - giữ các kết nối WebSocket của màn hình phụ xe và đẩy tin "vừa điểm danh" tới đó;
 * - đếm số lần thử (điểm danh, PIN) để chặn dò số.
 * Dùng WebSocket Hibernation nên lúc không có tin thì không tốn tiền chạy.
 * Bản tên "cron" còn giữ mốc "còn đơn chờ thanh toán tới lúc nào" để cron biết khi nào cần mở database.
 */
export class VehicleLive extends DurableObject<Env> {
	private attempts = new Map<string, number[]>();

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		// Trình duyệt gửi "ping" 25 giây một lần để giữ kết nối: Cloudflare tự trả "pong",
		// không đánh thức Durable Object nên không tính vào lượt gọi của gói miễn phí.
		ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
	}

	/** Ghi nhận còn đơn cần cron theo dõi tới mốc `until` (chỉ kéo dài, không rút ngắn). */
	async markPending(until: number): Promise<void> {
		const cur = (await this.ctx.storage.get<number>("pendingUntil")) ?? 0;
		if (until > cur) await this.ctx.storage.put("pendingUntil", until);
	}

	/** Còn đơn chờ thanh toán / vừa hết hạn cần đối chiếu không. */
	async hasPending(): Promise<boolean> {
		const until = await this.ctx.storage.get<number>("pendingUntil");
		if (until === undefined) {
			// Lần đầu sau khi cập nhật: chưa có mốc, có thể còn đơn cũ đang chờ, nên theo dõi thêm 3 tiếng
			await this.ctx.storage.put("pendingUntil", Date.now() + 3 * 3600_000);
			return true;
		}
		return until > Date.now();
	}

	async fetch(request: Request): Promise<Response> {
		if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected websocket", { status: 426 });
		const pair = new WebSocketPair();
		this.ctx.acceptWebSocket(pair[1]);
		return new Response(null, { status: 101, webSocket: pair[0] });
	}

	broadcast(message: string): void {
		for (const ws of this.ctx.getWebSockets()) {
			try {
				ws.send(message);
			} catch {
				// kết nối đã đóng
			}
		}
	}

	/** true nếu còn được thử: tối đa `limit` lần trong `windowMs` cho mỗi key. */
	allow(key: string, limit: number, windowMs: number): boolean {
		const now = Date.now();
		const list = (this.attempts.get(key) ?? []).filter((t) => now - t < windowMs);
		if (list.length >= limit) {
			this.attempts.set(key, list);
			return false;
		}
		list.push(now);
		this.attempts.set(key, list);
		if (this.attempts.size > 5000) this.attempts.clear();
		return true;
	}

	/** Chỉ xem đã chạm giới hạn chưa, không tính thêm lần nào (dùng cho "chỉ đếm lần sai"). */
	blocked(key: string, limit: number, windowMs: number): boolean {
		const now = Date.now();
		const list = (this.attempts.get(key) ?? []).filter((t) => now - t < windowMs);
		this.attempts.set(key, list);
		return list.length >= limit;
	}

	/** Ghi thêm một lần (ví dụ một lần nhập sai). */
	record(key: string): void {
		const list = this.attempts.get(key) ?? [];
		list.push(Date.now());
		this.attempts.set(key, list.slice(-200));
		if (this.attempts.size > 5000) this.attempts.clear();
	}

	async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
		if (message === "ping") ws.send("pong");
	}

	async webSocketClose(ws: WebSocket, code: number): Promise<void> {
		ws.close(code, "closing");
	}
}
