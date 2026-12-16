import { lazy, Suspense, useState } from "react";
import { Link } from "react-router";
import { Download } from "lucide-react";
import { formatDateTime, formatNumber, formatVnd } from "@shared/format";
import type { AdminConcert, AdminOrderRow, DashboardData } from "@shared/types";
import { NumberTicker } from "@/components/number-ticker";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useApi } from "@/hooks/use-api";
import { downloadUrl, Kpi, PageHeader, Table, Td, Th } from "./shared";

/** Ngày hôm nay theo giờ Việt Nam, dạng YYYY-MM-DD */
const vnToday = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

function RevenueExportDialog({ open, onOpenChange, concertId }: { open: boolean; onOpenChange: (o: boolean) => void; concertId: string }) {
	const [from, setFrom] = useState(() => vnToday().slice(0, 8) + "01");
	const [to, setTo] = useState(vnToday);
	const [all, setAll] = useState(false);
	function download(e: React.FormEvent) {
		e.preventDefault();
		const p = new URLSearchParams();
		if (concertId) p.set("concertId", concertId);
		if (!all) {
			if (from) p.set("from", from);
			if (to) p.set("to", to);
		}
		downloadUrl(`/api/admin/revenue.csv?${p}`);
		onOpenChange(false);
	}
	return (
		<Dialog open={open} onOpenChange={onOpenChange} title="Xuất doanh thu">
			<form onSubmit={download} className="flex flex-col gap-4">
				<p className="text-body-sm text-muted-foreground">
					File Excel (CSV) chia theo concert và người phụ trách, tính theo ngày khách thanh toán{concertId ? ", chỉ concert đang chọn" : ""}.
				</p>
				<label className="flex items-center gap-2 text-body-md">
					<input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} className="size-5 accent-primary" />
					Toàn bộ thời gian
				</label>
				{!all && (
					<div className="grid grid-cols-2 gap-3">
						<Field label="Từ ngày">
							<Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} max={to || undefined} />
						</Field>
						<Field label="Đến ngày">
							<Input type="date" value={to} onChange={(e) => setTo(e.target.value)} min={from || undefined} />
						</Field>
					</div>
				)}
				<Button type="submit">
					<Download /> Tải file
				</Button>
			</form>
		</Dialog>
	);
}

const RevenueChart = lazy(() => import("./revenue-chart"));

export function OrdersTable({ rows, onOpen }: { rows: AdminOrderRow[]; onOpen?: (id: number) => void }) {
	return (
		<Table>
			<thead>
				<tr>
					<Th>Mã đơn</Th>
					<Th>Khách</Th>
					<Th>SĐT</Th>
					<Th className="text-right">Số khách</Th>
					<Th className="text-right">Tổng tiền</Th>
					<Th>Phụ trách</Th>
					<Th>Trạng thái</Th>
					<Th>Thời gian</Th>
				</tr>
			</thead>
			<tbody>
				{rows.map((o) => (
					<tr key={o.id} onClick={() => onOpen?.(o.id)} className={onOpen ? "cursor-pointer hover:bg-primary-soft/40" : undefined}>
						<Td className="text-label-md">{o.code}</Td>
						<Td>{o.customerName}</Td>
						<Td className="tabular-nums">{o.customerPhone}</Td>
						<Td className="text-right tabular-nums">{o.passengerCount}</Td>
						<Td className="text-right tabular-nums">{formatVnd(o.totalAmount)}</Td>
						<Td>{o.ownerName ?? "Chung"}</Td>
						<Td>
							<StatusBadge status={o.status} />
						</Td>
						<Td className="whitespace-nowrap text-muted-foreground">{formatDateTime(o.createdAt)}</Td>
					</tr>
				))}
				{!rows.length && (
					<tr>
						<Td className="py-8 text-center text-muted-foreground">Chưa có đơn</Td>
					</tr>
				)}
			</tbody>
		</Table>
	);
}

export default function Dashboard() {
	const concerts = useApi<AdminConcert[]>("/admin/concerts");
	const [concertId, setConcertId] = useState<string>("");
	const dash = useApi<DashboardData>(`/admin/dashboard${concertId ? `?concertId=${concertId}` : ""}`, { pollMs: 60_000 });
	const d = dash.data;
	const [exporting, setExporting] = useState(false);
	const maxOwner = Math.max(1, ...(d?.byOwner.map((o) => o.revenue) ?? [1]));

	return (
		<>
			<PageHeader title="Tổng quan">
				<Button variant="outline" onClick={() => setExporting(true)}>
					<Download /> Xuất doanh thu
				</Button>
				<Select
					aria-label="Concert"
					value={concertId}
					onValueChange={setConcertId}
					className="w-64"
					options={[{ value: "", label: "Tất cả concert" }, ...(concerts.data ?? []).map((c) => ({ value: String(c.id), label: c.name }))]}
				/>
			</PageHeader>

			{!d ? (
				<div className="grid gap-4 md:grid-cols-5">
					{[0, 1, 2, 3, 4].map((i) => (
						<Skeleton key={i} className="h-24" />
					))}
				</div>
			) : (
				<div className="flex flex-col gap-6">
					{d.openChangeRequests > 0 && (
						<Link
							to="/admin/don-hang?request=open"
							className="flex items-center justify-between gap-3 rounded-md border border-warning bg-warning-soft p-4 text-body-md text-warning-dark transition-colors hover:bg-warning-soft/70"
						>
							<span>
								<b>{d.openChangeRequests}</b> yêu cầu đổi vé đang chờ xử lý
							</span>
							<span className="text-label-md">Xem ngay</span>
						</Link>
					)}
					<div className="grid grid-cols-2 gap-4 md:grid-cols-5">
						<Kpi label="Doanh thu" tone="primary" value={<NumberTicker value={d.revenue} format={formatVnd} />} />
						<Kpi label="Đơn đã thanh toán" value={<NumberTicker value={d.paidOrders} format={formatNumber} />} />
						<Kpi label="Khách" value={<NumberTicker value={d.passengers} format={formatNumber} />} />
						<Kpi label="Ghế còn trống" value={<NumberTicker value={d.seatsRemaining} format={formatNumber} />} hint="tính theo từng chặng" />
						<Kpi label="Đã điểm danh" tone="success" value={`${Math.round(d.checkInRate * 100)}%`} />
					</div>

					<div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
						<Card className="p-5">
							<h2 className="mb-4 text-headline-sm">Doanh thu theo người phụ trách</h2>
							<div className="flex flex-col gap-4">
								{d.byOwner.map((o) => (
									<div key={o.ownerName}>
										<div className="mb-1 flex justify-between text-body-sm">
											<span className="text-label-md">{o.ownerName}</span>
											<span className="tabular-nums">
												{formatVnd(o.revenue)} · {o.orders} đơn · {o.passengers} khách
											</span>
										</div>
										<div className="h-3 overflow-hidden rounded-full bg-primary-soft">
											<div className="h-full rounded-full bg-primary transition-[width] duration-700 ease-out" style={{ width: `${(o.revenue / maxOwner) * 100}%` }} />
										</div>
									</div>
								))}
								{!d.byOwner.length && <p className="text-body-sm text-muted-foreground">Chưa có đơn đã thanh toán</p>}
							</div>
						</Card>
						<Card className="p-5">
							<h2 className="mb-2 text-headline-sm">Doanh thu theo ngày (30 ngày)</h2>
							<Suspense fallback={<Skeleton className="h-60 w-full" />}>
								{d.byDay.length ? <RevenueChart data={d.byDay} /> : <p className="py-16 text-center text-body-sm text-muted-foreground">Chưa có dữ liệu</p>}
							</Suspense>
						</Card>
					</div>

					<section>
						<div className="mb-3 flex items-center justify-between">
							<h2 className="text-headline-sm">Đơn mới nhất</h2>
							<Link to="/admin/don-hang" className="text-label-md text-primary">
								Xem tất cả
							</Link>
						</div>
						<OrdersTable rows={d.latest} />
					</section>
				</div>
			)}
			<RevenueExportDialog open={exporting} onOpenChange={setExporting} concertId={concertId} />
		</>
	);
}
