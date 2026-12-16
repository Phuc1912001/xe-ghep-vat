import { useState } from "react";
import { DndContext, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { KeyRound, Plus, Printer, QrCode, Trash2, Wand2 } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { toast } from "sonner";
import { formatTime } from "@shared/format";
import type { AdminConcert, AssignmentCard, VehicleBoard, VehicleInput, VehicleRunCard } from "@shared/types";
import { Button } from "@/components/ui/button";
import { askConfirm } from "@/components/ui/confirm";
import { EmptyState, Skeleton, Spinner } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useApi } from "@/hooks/use-api";
import { api, errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { defaultLegId, legLabel, legOptions, PageHeader } from "./shared";

function OrderCard({ card, runs, onMove }: { card: AssignmentCard; runs: VehicleRunCard[]; onMove: (runId: number | null) => void }) {
	const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: `card-${card.orderLegId}`, data: card });
	return (
		<div
			ref={setNodeRef}
			style={transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined}
			className={cn(
				"flex flex-col gap-1 rounded-md border border-border bg-background p-3 shadow-card",
				isDragging && "z-50 cursor-grabbing opacity-90 ring-4 ring-primary-light",
			)}
		>
			<div {...listeners} {...attributes} className="cursor-grab touch-none">
				<div className="flex items-center justify-between gap-2">
					<span className="truncate text-label-md">{card.customerName}</span>
					<span className="shrink-0 rounded-full bg-primary-soft px-2 text-label-sm text-primary tabular-nums">{card.passengerCount} khách</span>
				</div>
				<p className="text-label-sm text-muted-foreground">
					{card.pickupName} · {card.orderCode}
				</p>
			</div>
			<select
				aria-label="Chuyển sang xe"
				value=""
				onChange={(e) => onMove(e.target.value === "none" ? null : Number(e.target.value))}
				className="mt-1 h-8 rounded-sm border border-border bg-background px-2 text-label-sm text-muted-foreground md:hidden"
			>
				<option value="">Chuyển sang…</option>
				<option value="none">Chưa xếp xe</option>
				{runs.map((r) => (
					<option key={r.runId} value={r.runId}>
						{r.plate}
					</option>
				))}
			</select>
		</div>
	);
}

function Column({ id, title, subtitle, children, over, footer }: { id: string; title: React.ReactNode; subtitle?: React.ReactNode; children: React.ReactNode; over?: boolean; footer?: React.ReactNode }) {
	const { setNodeRef, isOver } = useDroppable({ id });
	return (
		<section
			ref={setNodeRef}
			className={cn(
				"flex w-full shrink-0 flex-col gap-2 rounded-lg border bg-muted/60 p-3 transition-colors md:w-72",
				isOver ? "border-primary bg-primary-soft" : "border-border",
				over && "border-warning",
			)}
		>
			<div className="px-1">
				<h2 className="text-label-lg">{title}</h2>
				{subtitle && <div className="text-label-sm text-muted-foreground">{subtitle}</div>}
			</div>
			<div className="flex min-h-20 flex-col gap-2">{children}</div>
			{footer}
		</section>
	);
}

const EMPTY_VEHICLE: VehicleInput = { operatorName: "", seatType: 29, plate: "", driverName: null, driverPhone: null, rentalPrice: null };

/** Mã hoá ký tự HTML: tên khách do khách tự nhập, không được chèn thẳng vào trang in. */
const esc = (v: unknown) =>
	String(v ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[ch]!);

function printList(board: VehicleBoard, run: VehicleRunCard) {
	const w = window.open("", "_blank");
	if (!w) return;
	const rows = run.assigned
		.map((a, i) => `<tr><td>${i + 1}</td><td>${esc(a.customerName)}</td><td>${esc(a.customerPhone)}</td><td style="text-align:center">${a.passengerCount}</td><td>${esc(a.pickupName)}</td><td>${esc(a.orderCode)}</td><td></td></tr>`)
		.join("");
	const total = run.assigned.reduce((s, a) => s + a.passengerCount, 0);
	w.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Xe ${esc(run.plate)}</title>
<style>body{font-family:system-ui,sans-serif;padding:24px;color:#18181b}h1{font-size:20px;margin:0}p{margin:4px 0 16px;color:#71717a}table{width:100%;border-collapse:collapse;font-size:14px}th,td{border:1px solid #e4e4e7;padding:6px 8px;text-align:left}th{background:#fff1f2}</style></head>
<body><h1>Xe ${esc(run.plate)} · ${run.seatType} chỗ · ${total} khách</h1><p>${esc(board.tripLeg.concertName)} · ${esc(legLabel(board.tripLeg))} · Tài xế: ${esc(run.driverName)} ${esc(run.driverPhone)}</p>
<table><thead><tr><th>#</th><th>Khách</th><th>SĐT</th><th>Số khách</th><th>Điểm</th><th>Mã đơn</th><th>Có mặt</th></tr></thead><tbody>${rows}</tbody></table>
<script>window.onload=()=>window.print()</script></body></html>`);
	w.document.close();
}

export default function Vehicles() {
	const concerts = useApi<AdminConcert[]>("/admin/concerts");
	const [pickedLeg, setLegId] = useState<number | null>(null);
	const legId = pickedLeg ?? (concerts.data ? defaultLegId(concerts.data) : null);
	const board = useApi<VehicleBoard>(legId ? `/admin/vehicles/board?tripLegId=${legId}` : null);
	const [adding, setAdding] = useState<VehicleInput | null>(null);
	const [saving, setSaving] = useState(false);
	const [pinInfo, setPinInfo] = useState<{ plate: string; code: string; pin: string } | null>(null);
	const [qrRun, setQrRun] = useState<VehicleRunCard | null>(null);
	const [auto, setAuto] = useState(false);
	const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }));

	const b = board.data;

	async function move(orderLegId: number, runId: number | null) {
		if (!b) return;
		// Đổi giao diện ngay, server xác nhận sau
		const card = [...b.unassigned, ...b.runs.flatMap((r) => r.assigned)].find((c) => c.orderLegId === orderLegId);
		if (!card) return;
		board.setData((d) =>
			d
				? {
						...d,
						unassigned: runId === null ? [...d.unassigned.filter((c) => c.orderLegId !== orderLegId), card] : d.unassigned.filter((c) => c.orderLegId !== orderLegId),
						runs: d.runs.map((r) => ({
							...r,
							assigned: r.runId === runId ? [...r.assigned.filter((c) => c.orderLegId !== orderLegId), card] : r.assigned.filter((c) => c.orderLegId !== orderLegId),
						})),
					}
				: d,
		);
		try {
			await api("/admin/vehicles/assign", { method: "PUT", body: { orderLegId, runId } });
		} catch (err) {
			toast.error(errorMessage(err));
			board.reload();
		}
	}

	function onDragEnd(e: DragEndEvent) {
		const card = e.active.data.current as AssignmentCard | undefined;
		if (!card || !e.over) return;
		const target = String(e.over.id);
		move(card.orderLegId, target === "unassigned" ? null : Number(target.replace("run-", "")));
	}

	async function addVehicle() {
		if (!adding || !legId) return;
		setSaving(true);
		try {
			const r = await api<{ runId: number; code: string; pin: string }>("/admin/vehicles", { body: { ...adding, tripLegId: legId } });
			setPinInfo({ plate: adding.plate, code: r.code, pin: r.pin });
			setAdding(null);
			board.reload();
		} catch (err) {
			toast.error(errorMessage(err));
		} finally {
			setSaving(false);
		}
	}

	async function resetPin(run: VehicleRunCard) {
		if (!(await askConfirm({ title: `Tạo PIN mới cho xe ${run.plate}?`, message: "PIN cũ hết hiệu lực ngay, phụ xe phải đăng nhập lại bằng PIN mới.", confirmLabel: "Tạo PIN mới" }))) return;
		try {
			const r = await api<{ pin: string }>(`/admin/vehicles/runs/${run.runId}/pin`, { body: {} });
			setPinInfo({ plate: run.plate, code: run.code, pin: r.pin });
		} catch (err) {
			toast.error(errorMessage(err));
		}
	}

	async function removeRun(run: VehicleRunCard) {
		if (!(await askConfirm({ title: `Xoá xe ${run.plate} khỏi chặng này?`, message: "Mã điểm danh và PIN của xe này sẽ không dùng được nữa.", confirmLabel: "Xoá xe", danger: true }))) return;
		try {
			await api(`/admin/vehicles/runs/${run.runId}`, { method: "DELETE" });
			board.reload();
		} catch (err) {
			toast.error(errorMessage(err));
		}
	}

	const options = concerts.data ? legOptions(concerts.data) : [];
	const origin = location.origin;

	return (
		<>
			<PageHeader title="Xếp xe">
				<Select
					aria-label="Chọn ca xe"
					placeholder="Chọn ca xe…"
					value={legId}
					onValueChange={(v) => setLegId(Number(v))}
					className="w-full md:w-96"
					options={options.map((o) => ({ value: String(o.id), label: o.label }))}
				/>
				<Button variant="outline" onClick={() => setAdding({ ...EMPTY_VEHICLE })} disabled={!legId}>
					<Plus /> Thêm xe thuê
				</Button>
				<Button
					disabled={!b || auto || !b.unassigned.length}
					onClick={async () => {
						setAuto(true);
						try {
							const r = await api<{ assigned: number; left: number }>("/admin/vehicles/auto", { body: { tripLegId: legId } });
							toast.success(`Đã xếp ${r.assigned} đơn${r.left ? `, còn ${r.left} đơn chưa đủ chỗ` : ""}`);
							board.reload();
						} catch (err) {
							toast.error(errorMessage(err));
						} finally {
							setAuto(false);
						}
					}}
				>
					{auto ? <Spinner /> : <Wand2 />} Tự động chia xe
				</Button>
			</PageHeader>

			{!legId && !concerts.loading ? (
				<EmptyState title="Chưa có chặng xe nào">Tạo concert và ca xe trước.</EmptyState>
			) : !b ? (
				<Skeleton className="h-96 w-full" />
			) : (
				<>
					<p className="mb-4 rounded-md bg-primary-soft px-4 py-3 text-body-md">
						<b className="tabular-nums">{b.totalPassengers}</b> khách đã thanh toán
						{b.suggestion.length > 0 && <> · Gợi ý: {b.suggestion.map((s) => `${s.count} xe ${s.seatType} chỗ`).join(" + ")}</>}
						<span className="hidden text-muted-foreground md:inline"> · Kéo thả thẻ đơn giữa các cột để điều phối</span>
					</p>
					<DndContext sensors={sensors} onDragEnd={onDragEnd}>
						<div className="flex flex-col gap-4 md:flex-row md:items-start md:overflow-x-auto md:pb-4">
							<Column id="unassigned" title="Chưa xếp xe" subtitle={`${b.unassigned.reduce((s, c) => s + c.passengerCount, 0)} khách`}>
								{b.unassigned.map((c) => (
									<OrderCard key={c.orderLegId} card={c} runs={b.runs} onMove={(r) => move(c.orderLegId, r)} />
								))}
							</Column>
							{b.runs.map((r) => {
								const used = r.assigned.reduce((s, c) => s + c.passengerCount, 0);
								return (
									<Column
										key={r.runId}
										id={`run-${r.runId}`}
										over={used > r.seatType}
										title={
											<span className="flex items-center justify-between">
												{r.plate} · {r.seatType} chỗ
												<span className={cn("tabular-nums", used > r.seatType ? "text-warning-dark" : "text-muted-foreground")}>
													{used}/{r.seatType}
												</span>
											</span>
										}
										subtitle={
											<>
												{r.operatorName}
												{r.driverName && ` · Tài xế: ${r.driverName}`} · Mã {r.code}
												{r.checkedIn > 0 && <span className="text-success"> · {r.checkedIn} đã điểm danh</span>}
											</>
										}
										footer={
											<div className="grid grid-cols-3 gap-1 pt-1">
												<Button size="sm" variant="ghost" className="px-1 text-label-sm" onClick={() => printList(b, r)}>
													<Printer className="size-4" /> In
												</Button>
												<Button size="sm" variant="ghost" className="px-1 text-label-sm" onClick={() => setQrRun(r)}>
													<QrCode className="size-4" /> QR
												</Button>
												<Button size="sm" variant="ghost" className="px-1 text-label-sm" onClick={() => resetPin(r)}>
													<KeyRound className="size-4" /> PIN
												</Button>
												{!r.assigned.length && (
													<Button size="sm" variant="ghost" className="col-span-3 text-label-sm text-muted-foreground" onClick={() => removeRun(r)}>
														<Trash2 className="size-4" /> Xoá xe
													</Button>
												)}
											</div>
										}
									>
										{r.assigned.map((c) => (
											<OrderCard key={c.orderLegId} card={c} runs={b.runs} onMove={(x) => move(c.orderLegId, x)} />
										))}
									</Column>
								);
							})}
						</div>
					</DndContext>
				</>
			)}

			<Dialog open={Boolean(adding)} onOpenChange={(o) => !o && setAdding(null)} title="Thêm xe thuê">
				{adding && (
					<div className="grid gap-3 sm:grid-cols-2">
						<Field label="Nhà xe">
							<Input value={adding.operatorName} onChange={(e) => setAdding({ ...adding, operatorName: e.target.value })} />
						</Field>
						<Field label="Loại xe">
							<Select
								aria-label="Loại xe"
								value={adding.seatType}
								onValueChange={(v) => setAdding({ ...adding, seatType: Number(v) })}
								options={[16, 29, 45].map((n) => ({ value: String(n), label: `${n} chỗ` }))}
							/>
						</Field>
						<Field label="Biển số">
							<Input value={adding.plate} onChange={(e) => setAdding({ ...adding, plate: e.target.value.toUpperCase() })} placeholder="29B-123.45" />
						</Field>
						<Field label="Giá thuê (đ)">
							<Input type="number" value={adding.rentalPrice ?? ""} onChange={(e) => setAdding({ ...adding, rentalPrice: e.target.value ? Number(e.target.value) : null })} />
						</Field>
						<Field label="Tên tài xế">
							<Input value={adding.driverName ?? ""} onChange={(e) => setAdding({ ...adding, driverName: e.target.value || null })} />
						</Field>
						<Field label="SĐT tài xế / phụ xe">
							<Input type="tel" value={adding.driverPhone ?? ""} onChange={(e) => setAdding({ ...adding, driverPhone: e.target.value || null })} />
						</Field>
						<Button className="sm:col-span-2" onClick={addVehicle} disabled={saving || !adding.plate || !adding.operatorName}>
							{saving ? <Spinner /> : "Lưu xe"}
						</Button>
					</div>
				)}
			</Dialog>

			<Dialog open={Boolean(pinInfo)} onOpenChange={(o) => !o && setPinInfo(null)} title={`PIN phụ xe · ${pinInfo?.plate ?? ""}`}>
				{pinInfo && (
					<div className="flex flex-col items-center gap-3 text-center">
						<p className="text-display-lg tracking-[0.3em] text-primary">{pinInfo.pin}</p>
						<p className="text-body-md text-muted-foreground">
							PIN chỉ hiện một lần. Gửi cho phụ xe cùng link màn hình phụ xe:
							<br />
							<span className="text-label-lg text-foreground">
								{origin}/phu-xe/{pinInfo.code}
							</span>
						</p>
						<Button
							variant="outline"
							onClick={() => navigator.clipboard?.writeText(`Xe ${pinInfo.plate}\nMàn hình phụ xe: ${origin}/phu-xe/${pinInfo.code}\nPIN: ${pinInfo.pin}`).then(() => toast.success("Đã sao chép"))}
						>
							Sao chép để gửi
						</Button>
					</div>
				)}
			</Dialog>

			<Dialog open={Boolean(qrRun)} onOpenChange={(o) => !o && setQrRun(null)} title={`QR điểm danh · ${qrRun?.plate ?? ""}`}>
				{qrRun && b && (
					<div className="flex flex-col items-center gap-3 text-center">
						<QRCodeCanvas id="checkin-qr" value={`${origin}/dd/${qrRun.code}`} size={260} marginSize={2} />
						<p className="text-label-lg">
							{origin.replace(/^https?:\/\//, "")}/dd/{qrRun.code}
						</p>
						<p className="text-body-sm text-muted-foreground">
							{legLabel(b.tripLeg)} · mở điểm danh từ {formatTime(new Date(new Date(b.tripLeg.departAt).getTime() - 2 * 3600_000).toISOString())}
						</p>
						<Button
							variant="outline"
							onClick={() => {
								const c = document.getElementById("checkin-qr") as HTMLCanvasElement | null;
								if (!c) return;
								const a = document.createElement("a");
								a.href = c.toDataURL("image/png");
								a.download = `qr-diem-danh-${qrRun.plate}.png`;
								a.click();
							}}
						>
							Tải QR để in
						</Button>
					</div>
				)}
			</Dialog>
		</>
	);
}
