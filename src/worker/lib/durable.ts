/** Lấy stub Durable Object theo id trong database. */
export const seatLeg = (env: Env, tripLegId: number) => env.SEAT_LEG.get(env.SEAT_LEG.idFromName(`leg:${tripLegId}`));
export const vehicleLive = (env: Env, runId: number) =>
	env.VEHICLE_LIVE.get(env.VEHICLE_LIVE.idFromName(`run:${runId}`));
