import type { Db } from "./db";
import type { StaffRole } from "@shared/types";

export interface StaffSession {
	kind: "staff";
	id: number;
	role: Exclude<StaffRole, "driver">;
	name: string;
}

export interface DriverSession {
	kind: "driver";
	runId: number;
}

export type AppEnv = {
	Bindings: Env;
	Variables: {
		db: Db;
		staff: StaffSession;
		driver: DriverSession;
	};
};
