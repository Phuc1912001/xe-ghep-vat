/** Lấy stub Durable Object theo id trong database. */
export const seatLeg = (env: Env, tripLegId: number) => env.SEAT_LEG.get(env.SEAT_LEG.idFromName(`leg:${tripLegId}`));
export const vehicleLive = (env: Env, runId: number) =>
	env.VEHICLE_LIVE.get(env.VEHICLE_LIVE.idFromName(`run:${runId}`));
/** Kênh WebSocket của trang thanh toán một đơn: báo "đã nhận tiền" ngay khi webhook tới. Dùng chung lớp VehicleLive. */
export const orderLive = (env: Env, code: string) =>
	env.VEHICLE_LIVE.get(env.VEHICLE_LIVE.idFromName(`order:${code}`));
/** Mốc "còn đơn chờ thanh toán" cho cron (xem VehicleLive.markPending). */
export const cronState = (env: Env) => env.VEHICLE_LIVE.get(env.VEHICLE_LIVE.idFromName("cron"));
