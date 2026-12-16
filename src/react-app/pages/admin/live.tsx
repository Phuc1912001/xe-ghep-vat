import { useState } from "react";
import { formatNumber } from "@shared/format";
import type { AdminConcert, LiveBoard } from "@shared/types";
import { NumberTicker } from "@/components/number-ticker";
import { EmptyState, Skeleton } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { useApi } from "@/hooks/use-api";
import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";
import { defaultLegId, legOptions, PageHeader } from "./shared";

export default function Live() {
	const concerts = useApi<AdminConcert[]>("/admin/concerts");
	const [picked, setPicked] = useState<number | null>(null);
	const legId = picked ?? (concerts.data ? defaultLegId(concerts.data) : null);
	const board = useApi<LiveBoard>(legId ? `/admin/live?tripLegId=${legId}` : null, { pollMs: 15_000 });
	const now = useNow(30_000);
	const b = board.data;
	const pct = b && b.total ? b.checkedIn / b.total : 0;
	const minsLeft = b ? Math.round((new Date(b.tripLeg.departAt).getTime() - now) / 60000) : 0;

	return (
		<>
			<PageHeader title="Điểm danh trực tiếp">
				<Select
					aria-label="Chọn ca xe"
					placeholder="Chọn ca xe…"
					value={legId}
					onValueChange={(v) => setPicked(Number(v))}
					className="w-full md:w-96"
					options={(concerts.data ? legOptions(concerts.data) : []).map((o) => ({ value: String(o.id), label: o.label }))}
				/>
			</PageHeader>
			{!b ? (
				<Skeleton className="h-64 w-full" />
			) : (
				<div className="flex flex-col gap-6">
					<div className="flex flex-wrap items-end justify-between gap-4 rounded-lg border border-border bg-background p-5">
						<div>
							<p className="text-display-sm tabular-nums">
								<NumberTicker value={b.checkedIn} format={formatNumber} /> / {formatNumber(b.total)}
							</p>
							<p className="text-body-md text-muted-foreground">khách đã điểm danh</p>
						</div>
						<div className="flex-1 md:max-w-md">
							<div className="mb-1 flex justify-between text-label-md">
								<span>{Math.round(pct * 100)}%</span>
								<span className="text-muted-foreground">
									{minsLeft > 0 ? `${minsLeft} phút nữa chạy` : minsLeft > -60 ? "Đã tới giờ chạy" : "Đã chạy"}
								</span>
							</div>
							<div className="h-3 overflow-hidden rounded-full bg-primary-light">
								<div className="h-full rounded-full bg-primary transition-[width] duration-700 ease-out" style={{ width: `${pct * 100}%` }} />
							</div>
						</div>
					</div>
					{b.runs.length ? (
						<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
							{b.runs
								.slice()
								.sort((x, y) => x.checkedIn / Math.max(1, x.total) - y.checkedIn / Math.max(1, y.total))
								.map((r) => {
									const full = r.total > 0 && r.checkedIn >= r.total;
									const p = r.total ? r.checkedIn / r.total : 0;
									return (
										<div
											key={r.runId}
											className={cn(
												"flex flex-col gap-2 rounded-lg border p-4 transition-colors duration-500",
												full ? "border-success bg-success-soft" : "border-border bg-background",
											)}
										>
											<div className="flex items-center justify-between">
												<span className="text-label-lg">{r.plate}</span>
												<span className={cn("text-headline-sm tabular-nums", full ? "text-success" : "text-foreground")}>
													{r.checkedIn}/{r.total}
												</span>
											</div>
											<div className={cn("h-2 overflow-hidden rounded-full", full ? "bg-success/20" : "bg-primary-light")}>
												<div className={cn("h-full rounded-full transition-[width] duration-700", full ? "bg-success" : "bg-primary")} style={{ width: `${p * 100}%` }} />
											</div>
											<p className="truncate text-label-sm text-muted-foreground">
												{r.seatType} chỗ · {r.pickupNames.join(", ") || "chưa xếp khách"}
											</p>
											<a href={`/phu-xe/${r.code}`} target="_blank" rel="noreferrer" className="text-label-sm text-primary">
												Mở màn hình phụ xe
											</a>
										</div>
									);
								})}
						</div>
					) : (
						<EmptyState title="Chặng này chưa có xe">Vào mục Xếp xe để thêm xe thuê.</EmptyState>
					)}
				</div>
			)}
		</>
	);
}
