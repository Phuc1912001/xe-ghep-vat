import type { Db } from "./db";
import type { StaffRole } from "@shared/types";

export interface StaffSession {
	kind: "staff";
	id: number;
	role: Exclude<StaffRole, "driver">;
	name: string;
	/** Phiên bản phiên đăng nhập, khớp staff.session_version */
	sv: number;
}

export interface DriverSession {
	kind: "driver";
	runId: number;
	/** Dấu vân tay PIN lúc đăng nhập */
	pv: string;
}

export type AppEnv = {
	Bindings: Env;
	Variables: {
		db: Db;
		staff: StaffSession;
		driver: DriverSession;
	};
};
