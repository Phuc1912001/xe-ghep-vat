import { useState } from "react";
import { Plus, Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { formatDateRange, formatNumber, formatVnd } from "@shared/format";
import { PRICE_PER_LEG } from "@shared/pricing";
import type { AdminConcert, ConcertInput, Direction, PickupPointDto, PickupPointInput, Shift } from "@shared/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Skeleton, Spinner } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useApi } from "@/hooks/use-api";
import { api, errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { fromLocalInput, PageHeader, Table, Td, Th, toLocalInput } from "./shared";

type LegRow = { id?: number; dayNumber: number; direction: Direction; shift: Shift; departAt: string; capacity: number };
type Form = Omit<ConcertInput, "legs"> & { legs: LegRow[] };

const EMPTY: Form = {
	code: "",
	name: "",
	venue: "",
	startDate: "",
	endDate: "",
	bookingOpensAt: "",
	bookingClosesAt: "",
	changeDeadline: "",
	holdMinutes: 10,
	imageUrl: null,
	published: false,
	legs: [],
};

function toForm(c: AdminConcert): Form {
	return {
		code: c.code,
		name: c.name,
		venue: c.venue,
		startDate: c.startDate,
		endDate: c.endDate,
		bookingOpensAt: toLocalInput(c.bookingOpensAt),
		bookingClosesAt: toLocalInput(c.bookingClosesAt),
		changeDeadline: toLocalInput(c.changeDeadline),
		holdMinutes: c.holdMinutes,
		imageUrl: c.imageUrl,
		published: c.published,
		legs: c.legs.map((l) => ({ id: l.id, dayNumber: l.dayNumber, direction: l.direction, shift: l.shift, departAt: toLocalInput(l.departAt), capacity: l.capacity })),
	};
}

function daysBetween(start: string, end: string): string[] {
	const out: string[] = [];
	const d = new Date(`${start}T00:00:00Z`);
	const e = new Date(`${end}T00:00:00Z`);
	while (d <= e && out.length < 10) {
		out.push(d.toISOString().slice(0, 10));
		d.setUTCDate(d.getUTCDate() + 1);
	}
	return out;
}

function saleState(c: AdminConcert) {
	const now = Date.now();
	if (!c.published) return <Badge tone="muted">Nháp</Badge>;
	if (now < new Date(c.bookingOpensAt).getTime()) return <Badge tone="muted">Chưa mở bán</Badge>;
	if (now > new Date(c.bookingClosesAt).getTime()) return <Badge tone="muted">Đã đóng</Badge>;
	if (c.capacity && (c.capacity - c.booked) / c.capacity < 0.15) return <Badge tone="warning">Sắp hết chỗ</Badge>;
	return <Badge>Đang mở bán</Badge>;
}

function ConcertForm({ initial, id, onSaved, onCancel }: { initial: Form; id: number | null; onSaved: (c: AdminConcert) => void; onCancel: () => void }) {
	const [f, setF] = useState<Form>(initial);
	const [saving, setSaving] = useState(false);
	const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
	const setLeg = (i: number, patch: Partial<LegRow>) => setF((x) => ({ ...x, legs: x.legs.map((l, j) => (j === i ? { ...l, ...patch } : l)) }));

	function generateLegs() {
		if (!f.startDate || !f.endDate) return toast.error("Nhập ngày bắt đầu và kết thúc trước");
		const cap = f.legs[0]?.capacity ?? 200;
		set(
			"legs",
			daysBetween(f.startDate, f.endDate).flatMap((day, i) => [
				{ dayNumber: i + 1, direction: "outbound" as const, shift: "morning" as const, departAt: `${day}T09:00`, capacity: cap },
				{ dayNumber: i + 1, direction: "outbound" as const, shift: "afternoon" as const, departAt: `${day}T13:00`, capacity: cap },
				{ dayNumber: i + 1, direction: "return" as const, shift: "evening" as const, departAt: `${day}T22:30`, capacity: cap },
			]),
		);
	}

	async function save() {
		setSaving(true);
		try {
			const body: ConcertInput = {
				...f,
				imageUrl: f.imageUrl?.trim() || null,
				bookingOpensAt: fromLocalInput(f.bookingOpensAt),
				bookingClosesAt: fromLocalInput(f.bookingClosesAt),
				changeDeadline: fromLocalInput(f.changeDeadline || f.bookingClosesAt),
				legs: f.legs.map((l) => ({ ...l, departAt: fromLocalInput(l.departAt) })),
			};
			const saved = await api<AdminConcert>(id ? `/admin/concerts/${id}` : "/admin/concerts", { method: id ? "PUT" : "POST", body });
			toast.success("Đã lưu concert");
			onSaved(saved);
		} catch (err) {
			toast.error(errorMessage(err));
		} finally {
			setSaving(false);
		}
	}

	return (
		<Card className="flex flex-col gap-4 p-5">
			<div className="flex items-center justify-between">
				<h2 className="text-headline-sm">{id ? "Chi tiết concert" : "Tạo concert"}</h2>
				<span className="text-label-sm text-muted-foreground">Giá cố định {formatVnd(PRICE_PER_LEG)}/chiều</span>
			</div>
			<div className="grid gap-4 sm:grid-cols-2">
				<Field label="Tên concert" className="sm:col-span-2">
					<Input value={f.name} onChange={(e) => set("name", e.target.value)} />
				</Field>
				<Field label="Mã concert" hint="Dùng trong link đặt xe, ví dụ ABC27">
					<Input value={f.code} onChange={(e) => set("code", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} />
				</Field>
				<Field label="Địa điểm">
					<Input value={f.venue} onChange={(e) => set("venue", e.target.value)} />
				</Field>
				<Field label="Ngày bắt đầu">
					<Input type="date" value={f.startDate} onChange={(e) => set("startDate", e.target.value)} />
				</Field>
				<Field label="Ngày kết thúc">
					<Input type="date" value={f.endDate} onChange={(e) => set("endDate", e.target.value)} />
				</Field>
				<Field label="Giờ mở bán">
					<Input type="datetime-local" value={f.bookingOpensAt} onChange={(e) => set("bookingOpensAt", e.target.value)} />
				</Field>
				<Field label="Hạn đặt xe">
					<Input type="datetime-local" value={f.bookingClosesAt} onChange={(e) => set("bookingClosesAt", e.target.value)} />
				</Field>
				<Field label="Hạn đổi vé">
					<Input type="datetime-local" value={f.changeDeadline} onChange={(e) => set("changeDeadline", e.target.value)} />
				</Field>
				<Field label="Giữ chỗ (phút)">
					<Input type="number" min={5} max={60} value={f.holdMinutes} onChange={(e) => set("holdMinutes", Number(e.target.value))} />
				</Field>
				<Field label="Link ảnh (không bắt buộc)" className="sm:col-span-2">
					<Input value={f.imageUrl ?? ""} onChange={(e) => set("imageUrl", e.target.value)} placeholder="https://..." />
				</Field>
				<label className="flex items-center gap-2 text-label-lg sm:col-span-2">
					<input type="checkbox" className="size-5 accent-primary" checked={f.published} onChange={(e) => set("published", e.target.checked)} />
					Hiện trên web (mở bán theo giờ mở bán)
				</label>
			</div>

			<div className="flex flex-col gap-2">
				<div className="flex items-center justify-between">
					<h3 className="text-label-lg">Ca xe &amp; số chỗ</h3>
					<div className="flex gap-2">
						<Button size="sm" variant="ghost" onClick={generateLegs}>
							<Wand2 /> Tạo ca mặc định
						</Button>
						<Button
							size="sm"
							variant="outline"
							onClick={() =>
								set("legs", [...f.legs, { dayNumber: 1, direction: "outbound", shift: "morning", departAt: f.startDate ? `${f.startDate}T09:00` : "", capacity: 200 }])
							}
						>
							<Plus /> Thêm ca
						</Button>
					</div>
				</div>
				{f.legs.map((l, i) => (
					<div key={l.id ?? `new-${i}`} className="grid grid-cols-[60px_1fr_1fr] gap-2 rounded-md border border-border p-2 sm:grid-cols-[60px_110px_110px_1fr_90px_40px]">
						<Input type="number" min={1} aria-label="Ngày thứ" value={l.dayNumber} onChange={(e) => setLeg(i, { dayNumber: Number(e.target.value) })} className="h-10 px-2" />
						<Select
							aria-label="Chiều"
							value={l.direction}
							onValueChange={(v) => setLeg(i, { direction: v as Direction })}
							className="h-10 px-2"
							options={[
								{ value: "outbound", label: "Chiều đi" },
								{ value: "return", label: "Chiều về" },
							]}
						/>
						<Select
							aria-label="Ca"
							value={l.shift}
							onValueChange={(v) => setLeg(i, { shift: v as Shift })}
							className="h-10 px-2"
							options={[
								{ value: "morning", label: "Ca sáng" },
								{ value: "afternoon", label: "Ca chiều" },
								{ value: "evening", label: "Ca tối" },
							]}
						/>
						<Input type="datetime-local" aria-label="Giờ chạy" value={l.departAt} onChange={(e) => setLeg(i, { departAt: e.target.value })} className="col-span-2 h-10 px-2 sm:col-span-1" />
						<Input type="number" min={1} aria-label="Số chỗ" value={l.capacity} onChange={(e) => setLeg(i, { capacity: Number(e.target.value) })} className="h-10 px-2" />
						<button type="button" aria-label="Xoá ca" onClick={() => set("legs", f.legs.filter((_, j) => j !== i))} className="flex size-10 items-center justify-center rounded-md text-muted-foreground hover:bg-muted">
							<Trash2 className="size-4" />
						</button>
					</div>
				))}
				{!f.legs.length && <p className="text-body-sm text-muted-foreground">Chưa có ca xe. Bấm "Tạo ca mặc định" để tạo 2 ca đi + 1 ca về mỗi ngày.</p>}
			</div>

			<div className="flex justify-end gap-2">
				<Button variant="ghost" onClick={onCancel}>
					Huỷ
				</Button>
				<Button onClick={save} disabled={saving}>
					{saving ? <Spinner /> : "Lưu thay đổi"}
				</Button>
			</div>
		</Card>
	);
}

const EMPTY_POINT: PickupPointInput = { name: "", district: "", address: "", lat: 21.0278, lng: 105.8342, mapsUrl: null, sortOrder: 0, allowPickup: true, allowDropoff: true };

function PickupPoints() {
	const points = useApi<(PickupPointDto & { sortOrder: number })[]>("/admin/pickup-points");
	const [editing, setEditing] = useState<{ id: number | null; f: PickupPointInput } | null>(null);
	const [saving, setSaving] = useState(false);
	async function save() {
		if (!editing) return;
		setSaving(true);
		try {
			const f = { ...editing.f, mapsUrl: editing.f.mapsUrl?.trim() || `https://www.google.com/maps/search/?api=1&query=${editing.f.lat},${editing.f.lng}` };
			await api(editing.id ? `/admin/pickup-points/${editing.id}` : "/admin/pickup-points", { method: editing.id ? "PUT" : "POST", body: f });
			toast.success("Đã lưu điểm đón");
			setEditing(null);
			points.reload();
		} catch (err) {
			toast.error(errorMessage(err));
		} finally {
			setSaving(false);
		}
	}
	const f = editing?.f;
	const setP = (patch: Partial<PickupPointInput>) => setEditing((e) => (e ? { ...e, f: { ...e.f, ...patch } } : e));
	return (
		<section className="mt-10">
			<div className="mb-3 flex items-center justify-between">
				<h2 className="text-headline-md">Điểm đón ({points.data?.length ?? 0})</h2>
				<Button size="sm" variant="outline" onClick={() => setEditing({ id: null, f: { ...EMPTY_POINT, sortOrder: points.data?.length ?? 0 } })}>
					<Plus /> Thêm điểm đón
				</Button>
			</div>
			<Table>
				<thead>
					<tr>
						<Th>Quận</Th>
						<Th>Tên</Th>
						<Th>Địa chỉ</Th>
						<Th>Toạ độ</Th>
						<Th>Đón / trả</Th>
					</tr>
				</thead>
				<tbody>
					{points.data?.map((p) => (
						<tr key={p.id} className="cursor-pointer hover:bg-primary-soft/40" onClick={() => setEditing({ id: p.id, f: { ...p } })}>
							<Td>{p.district}</Td>
							<Td className="text-label-md">{p.name}</Td>
							<Td className="text-muted-foreground">{p.address}</Td>
							<Td className="tabular-nums text-muted-foreground">
								{p.lat.toFixed(4)}, {p.lng.toFixed(4)}
							</Td>
							<Td>{[p.allowPickup && "Đón", p.allowDropoff && "Trả"].filter(Boolean).join(" · ")}</Td>
						</tr>
					))}
				</tbody>
			</Table>
			<Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)} title={editing?.id ? "Sửa điểm đón" : "Thêm điểm đón"}>
				{f && (
					<div className="grid gap-3 sm:grid-cols-2">
						<Field label="Tên điểm">
							<Input value={f.name} onChange={(e) => setP({ name: e.target.value })} />
						</Field>
						<Field label="Quận">
							<Input value={f.district} onChange={(e) => setP({ district: e.target.value })} />
						</Field>
						<Field label="Địa chỉ" className="sm:col-span-2">
							<Input value={f.address} onChange={(e) => setP({ address: e.target.value })} />
						</Field>
						<Field label="Vĩ độ (lat)">
							<Input type="number" step="0.0001" value={f.lat} onChange={(e) => setP({ lat: Number(e.target.value) })} />
						</Field>
						<Field label="Kinh độ (lng)">
							<Input type="number" step="0.0001" value={f.lng} onChange={(e) => setP({ lng: Number(e.target.value) })} />
						</Field>
						<Field label="Link Google Maps" hint="Để trống sẽ tự tạo từ toạ độ" className="sm:col-span-2">
							<Input value={f.mapsUrl ?? ""} onChange={(e) => setP({ mapsUrl: e.target.value })} />
						</Field>
						<Field label="Thứ tự">
							<Input type="number" value={f.sortOrder} onChange={(e) => setP({ sortOrder: Number(e.target.value) })} />
						</Field>
						<div className="flex flex-col justify-end gap-2 pb-2">
							<label className="flex items-center gap-2 text-body-md">
								<input type="checkbox" className="size-5 accent-primary" checked={f.allowPickup} onChange={(e) => setP({ allowPickup: e.target.checked })} /> Cho đón (chiều đi)
							</label>
							<label className="flex items-center gap-2 text-body-md">
								<input type="checkbox" className="size-5 accent-primary" checked={f.allowDropoff} onChange={(e) => setP({ allowDropoff: e.target.checked })} /> Cho trả (chiều về)
							</label>
						</div>
						<Button className="sm:col-span-2" onClick={save} disabled={saving}>
							{saving ? <Spinner /> : "Lưu điểm đón"}
						</Button>
					</div>
				)}
			</Dialog>
		</section>
	);
}

export default function Concerts() {
	const list = useApi<AdminConcert[]>("/admin/concerts");
	const [selected, setSelected] = useState<number | "new" | null>(null);
	const current = typeof selected === "number" ? list.data?.find((c) => c.id === selected) : undefined;

	return (
		<>
			<PageHeader title="Quản lý Concert">
				<Button onClick={() => setSelected("new")}>
					<Plus /> Tạo concert
				</Button>
			</PageHeader>
			<div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
				<div className="flex flex-col gap-3">
					{list.loading && <Skeleton className="h-28 w-full" />}
					{list.data?.map((c) => (
						<button
							key={c.id}
							type="button"
							onClick={() => setSelected(c.id)}
							className={cn(
								"flex flex-col gap-2 rounded-lg border bg-background p-4 text-left transition-colors",
								selected === c.id ? "border-primary ring-4 ring-primary-light" : "border-border hover:border-primary-light",
							)}
						>
							<div className="flex items-start justify-between gap-2">
								<h2 className="text-headline-sm">{c.name}</h2>
								{saleState(c)}
							</div>
							<p className="text-body-sm text-muted-foreground">
								{formatDateRange(c.startDate, c.endDate)} · {c.venue} · mã {c.code}
							</p>
							<div className="flex items-center gap-3">
								<div className="h-2 flex-1 overflow-hidden rounded-full bg-primary-light">
									<div className="h-full rounded-full bg-primary" style={{ width: `${c.capacity ? (c.booked / c.capacity) * 100 : 0}%` }} />
								</div>
								<span className="text-label-sm tabular-nums text-muted-foreground">
									Đã bán {formatNumber(c.booked)} / {formatNumber(c.capacity)} chỗ
								</span>
							</div>
						</button>
					))}
				</div>
				<div>
					{selected === "new" ? (
						<ConcertForm
							key="new"
							initial={EMPTY}
							id={null}
							onCancel={() => setSelected(null)}
							onSaved={(c) => {
								list.reload();
								setSelected(c.id);
							}}
						/>
					) : current ? (
						<ConcertForm key={current.id} initial={toForm(current)} id={current.id} onCancel={() => setSelected(null)} onSaved={() => list.reload()} />
					) : (
						<div className="hidden h-full min-h-60 items-center justify-center rounded-lg border border-dashed border-border text-body-md text-muted-foreground lg:flex">
							Chọn một concert để sửa
						</div>
					)}
				</div>
			</div>
			<PickupPoints />
		</>
	);
}
