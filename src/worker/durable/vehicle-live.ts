import { DurableObject } from "cloudflare:workers";

/**
 * Mỗi xe của một chặng một VehicleLive:
 * - giữ các kết nối WebSocket của màn hình phụ xe và đẩy tin "vừa điểm danh" tới đó;
 * - đếm số lần thử (điểm danh, PIN) để chặn dò số.
 * Dùng WebSocket Hibernation nên lúc không có tin thì không tốn tiền chạy.
 */
export class VehicleLive extends DurableObject<Env> {
	private attempts = new Map<string, number[]>();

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

	async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
		if (message === "ping") ws.send("pong");
	}

	async webSocketClose(ws: WebSocket, code: number): Promise<void> {
		ws.close(code, "closing");
	}
}
