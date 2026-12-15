/** Kiểu dữ liệu dùng chung giữa FE (src/react-app) và BE (src/worker). */

export interface HealthResponse {
	status: "ok";
	time: string;
}
