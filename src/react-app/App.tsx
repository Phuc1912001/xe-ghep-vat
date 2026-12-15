import { useEffect, useState } from "react";
import { Bus, CircleCheck, CircleAlert } from "lucide-react";
import type { HealthResponse } from "@shared/types";
import { Button } from "@/components/ui/button";
import { formatVnd } from "@/lib/utils";

type Health = "loading" | "ok" | "error";

function App() {
	const [health, setHealth] = useState<Health>("loading");

	useEffect(() => {
		fetch("/api/health")
			.then((res) => res.json() as Promise<HealthResponse>)
			.then((data) => setHealth(data.status === "ok" ? "ok" : "error"))
			.catch(() => setHealth("error"));
	}, []);

	return (
		<main className="mx-auto flex min-h-dvh max-w-[1200px] flex-col gap-6 px-4 py-12">
			<div className="flex items-center gap-3">
				<span className="flex size-12 items-center justify-center rounded-lg bg-primary-soft text-primary">
					<Bus className="size-6" />
				</span>
				<h1 className="text-display-sm text-foreground md:text-display-lg">Xe Ghép VAT</h1>
			</div>

			<p className="text-body-lg text-muted-foreground">
				Đặt xe ghép đi concert ở Hà Nội. Chỉ{" "}
				<span className="font-semibold text-primary">{formatVnd(100000)}</span>/khách/chiều.
			</p>

			<div className="rounded-lg border border-hairline bg-card p-4 shadow-card">
				{health === "loading" && <p className="text-body-md text-muted-foreground">Đang kiểm tra máy chủ…</p>}
				{health === "ok" && (
					<p className="inline-flex items-center gap-2 rounded-full bg-success-soft px-3 py-1 text-label-md text-success-dark">
						<CircleCheck className="size-4" /> Máy chủ hoạt động bình thường
					</p>
				)}
				{health === "error" && (
					<p className="inline-flex items-center gap-2 text-body-sm text-primary">
						<CircleAlert className="size-4" /> Không kết nối được máy chủ
					</p>
				)}
			</div>

			<div className="flex flex-wrap gap-3">
				<Button>Đặt xe ngay</Button>
				<Button variant="outline">Tra cứu vé</Button>
			</div>
		</main>
	);
}

export default App;
