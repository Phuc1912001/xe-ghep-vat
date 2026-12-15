import { useEffect, useState } from "react";
import type { HealthResponse } from "../shared/types";

function App() {
	const [health, setHealth] = useState<string>("Đang kiểm tra…");

	useEffect(() => {
		fetch("/api/health")
			.then((res) => res.json() as Promise<HealthResponse>)
			.then((data) => setHealth(data.status === "ok" ? "Máy chủ hoạt động bình thường" : "Máy chủ lỗi"))
			.catch(() => setHealth("Không kết nối được máy chủ"));
	}, []);

	return (
		<main>
			<h1>Xe Ghép VAT</h1>
			<p>Đặt xe ghép đi concert ở Hà Nội</p>
			<p>{health}</p>
		</main>
	);
}

export default App;
