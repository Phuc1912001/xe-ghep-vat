/**
 * Xem theo concert, 3 tầng: danh sách concert → các xe của concert (theo từng chặng) → khách trên một xe.
 * Chỉ để xem; muốn chuyển khách giữa các xe thì vào mục Xếp xe. Tầng đang xem nằm trên địa chỉ (?c=…&xe=…)
 * nên bấm nút quay lại của trình duyệt hay gửi link cho người khác đều mở đúng chỗ.
 */
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ArrowLeft, Bus, CheckCircle2, ChevronRight, Circle, MapPin, Phone, RefreshCw, Search, TriangleAlert, Users } from "lucide-react";
import { formatDateRange, formatNumber } from "@shared/format";
import { formatPhone } from "@shared/phone";
import type { ConcertOverviewRow, ConcertView, ConcertViewLeg, ConcertViewPassenger, ConcertViewRun } from "@shared/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useApi } from "@/hooks/use-api";
import { cn } from "@/lib/utils";
import { Kpi, legLabel, PageHeader } from "./shared";

const today = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

function Bar({ value, max, className }: { value: number; max: number; className?: string }) {
	const pct = max > 0 ? Math.min(1, value / max) : 0;
	return (
		<div className={cn("h-2 overflow-hidden rounded-full bg-muted", className)}>
			<div className={cn("h-full rounded-full", value > max ? "bg-warning" : "bg-primary")} style={{ width: `${pct * 100}%` }} />
		</div>
	);
}

function BackLink({ to, children }: { to: string; children: React.ReactNode }) {
	return (
		<Link to={to} className="mb-3 inline-flex h-9 items-center gap-1 rounded-md pr-2 text-label-md text-muted-foreground hover:text-foreground">
			<ArrowLeft className="size-4" /> {children}
		</Link>
	);
}

// ---------- Tầng 1: danh sách concert ----------

function ConcertList() {
	const list = useApi<ConcertOverviewRow[]>("/admin/by-concert");
	const t = today();
	return (
		<>
			<PageHeader title="Theo concert" />
			<p className="-mt-3 mb-5 text-body-sm text-muted-foreground">Bấm vào một concert để xem có bao nhiêu xe, bấm tiếp vào xe để xem danh sách khách trên xe.</p>
			{!list.data ? (
				<div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
					{[0, 1, 2].map((i) => (
						<Skeleton key={i} className="h-44" />
					))}
				</div>
			) : !list.data.length ? (
				<EmptyState title="Chưa có concert nào">Tạo concert trong mục Concert trước.</EmptyState>
			) : (
				<div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
					{list.data.map((c) => {
						const ended = c.endDate < t;
						return (
							<Link
								key={c.id}
								to={`?c=${c.id}`}
								className={cn(
									"group flex flex-col gap-3 rounded-lg border border-border bg-background p-5 transition-colors hover:border-primary hover:shadow-card",
									ended && "opacity-70",
								)}
							>
								<div className="flex items-start justify-between gap-3">
									<div className="min-w-0">
										<p className="truncate text-headline-sm">{c.name}</p>
										<p className="truncate text-body-sm text-muted-foreground">
											{formatDateRange(c.startDate, c.endDate)} · {c.venue}
										</p>
									</div>
									<ChevronRight className="mt-1 size-5 shrink-0 text-muted-foreground group-hover:text-primary" />
								</div>
								<div className="flex flex-wrap gap-2">
									{ended ? <Badge tone="muted">Đã diễn ra</Badge> : c.published ? <Badge tone="success">Đang mở bán</Badge> : <Badge tone="muted">Chưa công khai</Badge>}
									{c.unassigned > 0 && (
										<Badge tone="warning">
											<TriangleAlert className="size-3.5" /> {c.unassigned} lượt chưa xếp xe
										</Badge>
									)}
								</div>
								<dl className="grid grid-cols-3 gap-2 border-t border-hairline pt-3 text-center">
									<div>
										<dt className="text-label-sm text-muted-foreground">Khách</dt>
										<dd className="text-headline-sm tabular-nums">{formatNumber(c.passengers)}</dd>
									</div>
									<div>
										<dt className="text-label-sm text-muted-foreground">Đơn</dt>
										<dd className="text-headline-sm tabular-nums">{formatNumber(c.orders)}</dd>
									</div>
									<div>
										<dt className="text-label-sm text-muted-foreground">Xe</dt>
										<dd className="text-headline-sm text-primary tabular-nums">{formatNumber(c.vehicles)}</dd>
									</div>
								</dl>
							</Link>
						);
					})}
				</div>
			)}
		</>
	);
}

// ---------- Tầng 2: các xe của một concert ----------

function RunCard({ run, href }: { run: ConcertViewRun; href: string }) {
	const districts = [...new Set(run.passengers.map((p) => p.pickupDistrict))];
	return (
		<Link to={href} className="group flex flex-col gap-2 rounded-lg border border-border bg-background p-4 transition-colors hover:border-primary hover:shadow-card">
			<div className="flex items-center justify-between gap-2">
				<span className="flex min-w-0 items-center gap-2">
					<Bus className="size-5 shrink-0 text-primary" />
					<span className="truncate text-label-lg">{run.plate}</span>
				</span>
				<ChevronRight className="size-5 shrink-0 text-muted-foreground group-hover:text-primary" />
			</div>
			<p className="truncate text-label-sm text-muted-foreground">
				{run.seatType} chỗ · {run.operatorName}
				{run.driverName && ` · ${run.driverName}`}
			</p>
			<div className="flex items-baseline justify-between">
				<span className="text-headline-sm tabular-nums">
					{run.total}
					<span className="text-label-md text-muted-foreground">/{run.seatType} khách</span>
				</span>
				{run.total > 0 && (
					<span className={cn("text-label-sm tabular-nums", run.checkedIn >= run.total ? "text-success" : "text-muted-foreground")}>
						Đã lên {run.checkedIn}/{run.total}
					</span>
				)}
			</div>
			<Bar value={run.total} max={run.seatType} />
			<p className="truncate text-label-sm text-muted-foreground">{districts.length ? districts.join(", ") : "Chưa có khách"}</p>
		</Link>
	);
}

function LegSection({ leg, concertId }: { leg: ConcertViewLeg; concertId: number }) {
	const waiting = leg.unassigned.reduce((s, x) => s + x.passengerCount, 0);
	const seats = leg.runs.reduce((s, r) => s + r.seatType, 0);
	return (
		<section className="flex flex-col gap-3">
			<div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
				<h2 className="text-headline-sm">{legLabel(leg)}</h2>
				<p className="text-body-sm text-muted-foreground tabular-nums">
					{leg.paid} khách · {leg.runs.length} xe · {seats} ghế
				</p>
			</div>
			<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
				{leg.runs.map((r) => (
					<RunCard key={r.runId} run={r} href={`?c=${concertId}&xe=${r.runId}`} />
				))}
				{waiting > 0 && (
					<Link
						to={`?c=${concertId}&xe=cho-${leg.id}`}
						className="group flex flex-col justify-between gap-2 rounded-lg border border-dashed border-warning bg-warning-soft p-4 text-warning-dark"
					>
						<span className="flex items-center justify-between gap-2 text-label-lg">
							<span className="flex items-center gap-2">
								<TriangleAlert className="size-5" /> Chưa xếp xe
							</span>
							<ChevronRight className="size-5" />
						</span>
						<span className="text-headline-sm tabular-nums">{waiting} khách</span>
						<span className="text-label-sm">Vào mục Xếp xe để đưa khách lên xe.</span>
					</Link>
				)}
				{!leg.runs.length && !waiting && (
					<p className="rounded-lg border border-dashed border-border p-4 text-body-sm text-muted-foreground sm:col-span-2">Chặng này chưa có khách và chưa có xe.</p>
				)}
			</div>
		</section>
	);
}

function ConcertVehicles({ view, reload }: { view: ConcertView; reload: () => void }) {
	const all = view.legs.flatMap((l) => l.runs);
	const paid = view.legs.reduce((s, l) => s + l.paid, 0);
	const checked = all.reduce((s, r) => s + r.checkedIn, 0);
	const waiting = view.legs.reduce((s, l) => s + l.unassigned.reduce((t, x) => t + x.passengerCount, 0), 0);
	return (
		<>
			<BackLink to="?">Tất cả concert</BackLink>
			<PageHeader title={view.concert.name}>
				<Button variant="outline" size="sm" onClick={reload}>
					<RefreshCw className="size-4" /> Làm mới
				</Button>
			</PageHeader>
			<p className="-mt-4 mb-5 text-body-sm text-muted-foreground">
				{formatDateRange(view.concert.startDate, view.concert.endDate)} · {view.concert.venue}
			</p>
			<div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
				<Kpi label="Lượt khách (mọi chặng)" value={formatNumber(paid)} />
				<Kpi label="Số xe" value={formatNumber(all.length)} tone="primary" />
				<Kpi label="Đã điểm danh" value={formatNumber(checked)} tone="success" />
				<Kpi label="Chưa xếp xe" value={formatNumber(waiting)} hint={waiting ? "lượt khách" : "đã xếp hết"} />
			</div>
			{view.legs.length ? (
				<div className="flex flex-col gap-8">
					{view.legs.map((l) => (
						<LegSection key={l.id} leg={l} concertId={view.concert.id} />
					))}
				</div>
			) : (
				<EmptyState title="Concert này chưa có ca xe">Thêm ca xe trong mục Concert.</EmptyState>
			)}
		</>
	);
}

// ---------- Tầng 3: khách trên một xe ----------

function PassengerRow({ p, index }: { p: ConcertViewPassenger; index: number }) {
	return (
		<li className="flex gap-3 p-4">
			<span className="w-6 shrink-0 pt-0.5 text-label-md text-muted-foreground tabular-nums">{index}</span>
			<div className="flex min-w-0 flex-1 flex-col gap-1">
				<div className="flex flex-wrap items-center gap-x-3 gap-y-1">
					<span className="text-label-lg">{p.customerName}</span>
					<Badge tone="primary" className="tabular-nums">
						<Users className="size-3.5" /> {p.passengerCount} người
					</Badge>
					{p.checkedIn ? (
						<Badge tone="success">
							<CheckCircle2 className="size-3.5" /> Đã lên xe
						</Badge>
					) : (
						<Badge tone="muted">
							<Circle className="size-3.5" /> Chưa điểm danh
						</Badge>
					)}
				</div>
				{p.names.length > 0 && <p className="text-body-sm text-muted-foreground">Đi cùng: {p.names.join(", ")}</p>}
				<div className="flex flex-wrap gap-x-4 gap-y-1 text-body-sm">
					<a href={`tel:${p.customerPhone}`} className="inline-flex items-center gap-1 text-primary tabular-nums">
						<Phone className="size-3.5" /> {formatPhone(p.customerPhone)}
					</a>
					<span className="inline-flex min-w-0 items-center gap-1 text-muted-foreground">
						<MapPin className="size-3.5 shrink-0" />
						<span className="truncate">
							{p.pickupName} ({p.pickupDistrict})
						</span>
					</span>
					<Link to={`/admin/don-hang?q=${encodeURIComponent(p.orderCode)}`} className="text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
						Đơn {p.orderCode}
					</Link>
				</div>
			</div>
		</li>
	);
}

function PassengerList({ list }: { list: ConcertViewPassenger[] }) {
	const [q, setQ] = useState("");
	const key = q.trim().toLowerCase();
	const digits = key.replace(/\D/g, "");
	const shown = key
		? list.filter(
				(p) =>
					p.customerName.toLowerCase().includes(key) ||
					p.orderCode.toLowerCase().includes(key) ||
					p.pickupName.toLowerCase().includes(key) ||
					p.names.some((n) => n.toLowerCase().includes(key)) ||
					(digits.length >= 3 && p.customerPhone.includes(digits)),
			)
		: list;
	if (!list.length) return <EmptyState title="Xe này chưa có khách">Vào mục Xếp xe để đưa khách lên xe.</EmptyState>;
	return (
		<div className="flex flex-col gap-3">
			{list.length > 6 && (
				<div className="relative md:max-w-sm">
					<Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
					<Input aria-label="Tìm khách trên xe" placeholder="Tìm tên, SĐT, mã đơn, điểm đón…" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
				</div>
			)}
			{shown.length ? (
				<ol className="flex flex-col divide-y divide-hairline rounded-lg border border-border bg-background">
					{shown.map((p) => (
						<PassengerRow key={p.orderLegId} p={p} index={list.indexOf(p) + 1} />
					))}
				</ol>
			) : (
				<p className="text-body-sm text-muted-foreground">Không thấy khách nào khớp “{q}”.</p>
			)}
		</div>
	);
}

function VehicleDetail({ view, runKey }: { view: ConcertView; runKey: string }) {
	const back = `?c=${view.concert.id}`;
	const waitingLeg = runKey.startsWith("cho-") ? view.legs.find((l) => `cho-${l.id}` === runKey) : undefined;
	const leg = waitingLeg ?? view.legs.find((l) => l.runs.some((r) => String(r.runId) === runKey));
	const run = leg?.runs.find((r) => String(r.runId) === runKey);
	if (!leg || (!run && !waitingLeg))
		return (
			<>
				<BackLink to={back}>{view.concert.name}</BackLink>
				<EmptyState title="Không tìm thấy xe này">Xe có thể đã bị xoá. Quay lại để xem các xe còn lại.</EmptyState>
			</>
		);

	if (!run) {
		const total = leg.unassigned.reduce((s, x) => s + x.passengerCount, 0);
		return (
			<>
				<BackLink to={back}>{view.concert.name}</BackLink>
				<PageHeader title="Khách chưa xếp xe">
					<Link to="/admin/xep-xe" className="inline-flex h-9 items-center gap-1 rounded-md bg-primary px-3 text-label-md text-primary-foreground hover:bg-primary-dark">
						<Bus className="size-4" /> Mở Xếp xe
					</Link>
				</PageHeader>
				<p className="-mt-4 mb-5 text-body-sm text-muted-foreground">
					{legLabel(leg)} · {total} khách
				</p>
				<PassengerList list={leg.unassigned} />
			</>
		);
	}

	const districts = [...new Set(run.passengers.map((p) => p.pickupDistrict))];
	return (
		<>
			<BackLink to={back}>{view.concert.name}</BackLink>
			<PageHeader title={`Xe ${run.plate}`}>
				<a
					href={`/phu-xe/${run.code}`}
					target="_blank"
					rel="noreferrer"
					className="inline-flex h-9 items-center gap-1 rounded-md border border-border px-3 text-label-md hover:bg-muted"
				>
					Mở màn hình phụ xe
				</a>
			</PageHeader>
			<p className="-mt-4 mb-5 text-body-sm text-muted-foreground">
				{legLabel(leg)} · {run.seatType} chỗ · {run.operatorName}
			</p>
			<div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
				<Kpi label="Khách trên xe" value={`${run.total}/${run.seatType}`} tone="primary" hint={`${run.passengers.length} đơn`} />
				<Kpi label="Đã lên xe" value={`${run.checkedIn}/${run.total}`} tone="success" />
				<Kpi label="Ghế trống" value={Math.max(0, run.seatType - run.total)} hint={run.total > run.seatType ? `quá ${run.total - run.seatType} khách` : undefined} />
				<div className="rounded-lg border border-border bg-background p-4">
					<p className="text-label-md text-muted-foreground">Tài xế</p>
					<p className="mt-1 truncate text-label-lg">{run.driverName || "Chưa có tên"}</p>
					{run.driverPhone ? (
						<a href={`tel:${run.driverPhone}`} className="inline-flex items-center gap-1 text-label-md text-primary tabular-nums">
							<Phone className="size-3.5" /> {formatPhone(run.driverPhone)}
						</a>
					) : (
						<p className="text-label-sm text-muted-foreground">Chưa có số</p>
					)}
				</div>
			</div>
			{districts.length > 0 && <p className="mb-3 text-body-sm text-muted-foreground">Đón ở: {districts.join(", ")}</p>}
			<PassengerList list={run.passengers} />
		</>
	);
}

export default function ByConcert() {
	const [params] = useSearchParams();
	const concertId = Number(params.get("c")) || null;
	const runKey = params.get("xe");
	const view = useApi<ConcertView>(concertId ? `/admin/by-concert/${concertId}` : null);

	if (!concertId) return <ConcertList />;
	if (view.error)
		return (
			<>
				<BackLink to="?">Tất cả concert</BackLink>
				<EmptyState title="Không mở được concert này">{view.error.message}</EmptyState>
			</>
		);
	if (!view.data)
		return (
			<div className="flex flex-col gap-4">
				<Skeleton className="h-9 w-40" />
				<Skeleton className="h-10 w-72" />
				<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
					{[0, 1, 2, 3].map((i) => (
						<Skeleton key={i} className="h-24" />
					))}
				</div>
				<Skeleton className="h-64 w-full" />
			</div>
		);
	return runKey ? <VehicleDetail view={view.data} runKey={runKey} /> : <ConcertVehicles view={view.data} reload={view.reload} />;
}
