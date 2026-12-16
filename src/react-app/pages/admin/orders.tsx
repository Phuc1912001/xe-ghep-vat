import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { Download, Search } from "lucide-react";
import { toast } from "sonner";
import { formatDateTime, formatVnd } from "@shared/format";
import {
	CHANGE_KIND_LABEL,
	ORDER_STATUS_LABEL,
	OWNER_SOURCE_LABEL,
	type AdminConcert,
	type AdminOrderDetail,
	type AdminOrderRow,
	type OwnerSource,
	type PickupPointDto,
} from "@shared/types";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { askConfirm, type ConfirmOptions } from "@/components/ui/confirm";
import { Skeleton, Spinner } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { MultiSelect, Select } from "@/components/ui/select";
import { splitList } from "@/lib/utils";
import { useApi } from "@/hooks/use-api";
import { api, errorMessage } from "@/lib/api";
import { OrdersTable } from "./dashboard";
import { downloadUrl, legLabel, PageHeader, SidePanel, useMe } from "./shared";

const ACTION_LABEL: Record<string, string> = {
	mark_paid: "Xác nhận đã nhận tiền",
	cancel: "Huỷ đơn",
	refund: "Hoàn tiền",
	change_owner: "Đổi người phụ trách",
	change_ticket: "Đổi vé",
	assign_vehicle: "Xếp xe",
	resolve_change_request: "Xử lý yêu cầu đổi vé",
};

function ChangeTicketDialog({
	order,
	leg,
	onClose,
	onDone,
}: {
	order: AdminOrderDetail;
	leg: AdminOrderDetail["legs"][number] | null;
	onClose: () => void;
	onDone: () => void;
}) {
	const points = useApi<PickupPointDto[]>("/pickup-points");
	const concerts = useApi<AdminConcert[]>("/admin/concerts");
	const [pointId, setPointId] = useState<number | null>(null);
	const [tripLegId, setTripLegId] = useState<number | null>(null);
	const [saving, setSaving] = useState(false);
	if (!leg) return null;
	const concert = concerts.data?.find((c) => c.legs.some((l) => l.id === leg.tripLegId));
	const siblings = concert?.legs.filter((l) => l.direction === leg.direction && l.dayNumber === leg.dayNumber) ?? [];
	const usable = (points.data ?? []).filter((p) => (leg.direction === "outbound" ? p.allowPickup : p.allowDropoff));
	return (
		<Dialog open onOpenChange={(o) => !o && onClose()} title="Đổi vé">
			<div className="flex flex-col gap-4">
				<p className="text-body-sm text-muted-foreground">{legLabel(leg)}</p>
				<label className="flex flex-col gap-1">
					<span className="text-label-md">Ca xe</span>
					<Select
						aria-label="Ca xe"
						value={tripLegId ?? leg.tripLegId}
						onValueChange={(v) => setTripLegId(Number(v))}
						options={siblings.map((l) => ({ value: String(l.id), label: legLabel(l), hint: `Còn ${l.remaining} chỗ` }))}
					/>
				</label>
				<label className="flex flex-col gap-1">
					<span className="text-label-md">{leg.direction === "outbound" ? "Điểm đón" : "Điểm trả"}</span>
					<Select
						aria-label={leg.direction === "outbound" ? "Điểm đón" : "Điểm trả"}
						value={pointId ?? leg.pickupPointId}
						onValueChange={(v) => setPointId(Number(v))}
						options={usable.map((p) => ({ value: String(p.id), label: p.name, group: p.district }))}
					/>
				</label>
				<p className="text-body-sm text-muted-foreground">Đổi vé sẽ gỡ khách khỏi xe đã xếp (nếu có) để xếp lại.</p>
				<Button
					disabled={saving}
					onClick={async () => {
						setSaving(true);
						try {
							await api(`/admin/orders/${order.id}/legs/${leg.orderLegId}`, {
								body: { pickupPointId: pointId ?? undefined, tripLegId: tripLegId ?? undefined },
							});
							toast.success("Đã đổi vé");
							onDone();
						} catch (err) {
							toast.error(errorMessage(err));
						} finally {
							setSaving(false);
						}
					}}
				>
					{saving ? <Spinner /> : "Lưu"}
				</Button>
			</div>
		</Dialog>
	);
}

function OrderDetail({ id, onChanged }: { id: number; onChanged: () => void }) {
	const { me } = useMe();
	const detail = useApi<AdminOrderDetail>(`/admin/orders/${id}`);
	const owners = useApi<{ id: number; name: string; role: string }[]>(me.role === "admin" ? "/admin/owners" : null);
	const [busy, setBusy] = useState<string | null>(null);
	const [changing, setChanging] = useState<AdminOrderDetail["legs"][number] | null>(null);
	const o = detail.data;
	if (!o)
		return (
			<div className="flex flex-col gap-3">
				<Skeleton className="h-8 w-40" />
				<Skeleton className="h-40 w-full" />
			</div>
		);

	async function act(path: string, label: string, ask?: ConfirmOptions, body: unknown = {}) {
		if (ask && !(await askConfirm(ask))) return;
		setBusy(path);
		try {
			await api(`/admin/orders/${id}/${path}`, { body });
			toast.success(label);
			detail.reload();
			onChanged();
		} catch (err) {
			toast.error(errorMessage(err));
		} finally {
			setBusy(null);
		}
	}

	const canChange = me.role === "admin" || o.ownerStaffId === me.id;
	const openRequests = o.changeRequests.filter((r) => !r.resolvedAt);
	return (
		<div className="flex flex-col gap-5">
			{openRequests.map((r) => (
				<section key={r.id} className="rounded-md border border-warning bg-warning-soft p-3 text-body-sm">
					<p className="text-label-md text-warning-dark">
						Khách yêu cầu: {CHANGE_KIND_LABEL[r.kind]} · {formatDateTime(r.createdAt)}
					</p>
					<p className="mt-1 whitespace-pre-wrap">{r.message}</p>
					{canChange && (
						<Button
							size="sm"
							variant="outline"
							className="mt-2"
							disabled={Boolean(busy)}
							onClick={() => act(`requests/${r.id}/resolve`, "Đã đánh dấu xử lý xong")}
						>
							{busy === `requests/${r.id}/resolve` ? <Spinner /> : "Đã xử lý"}
						</Button>
					)}
				</section>
			))}
			<div className="flex items-center justify-between">
				<StatusBadge status={o.status} />
				<span className="text-body-sm text-muted-foreground">{formatDateTime(o.createdAt)}</span>
			</div>
			<section>
				<p className="text-headline-sm">{o.customerName}</p>
				<p className="text-body-sm text-muted-foreground">
					<a href={`tel:${o.customerPhone}`} className="text-primary">
						{o.customerPhone}
					</a>{" "}
					· {o.customerEmail}
				</p>
				{(o.customerZalo || o.customerFacebook) && (
					<p className="text-body-sm text-muted-foreground">
						{o.customerZalo && <>Zalo: {o.customerZalo} </>}
						{o.customerFacebook && (
							<a href={o.customerFacebook} target="_blank" rel="noreferrer" className="text-primary">
								Facebook
							</a>
						)}
					</p>
				)}
			</section>
			<section className="rounded-md border border-border p-3">
				<p className="mb-2 text-label-md">
					{o.concertName} · {o.passengerCount} khách
				</p>
				<ul className="flex flex-col gap-2">
					{o.legs.map((l) => (
						<li key={l.orderLegId} className="flex items-center justify-between gap-2 text-body-sm">
							<span>
								{legLabel(l)} · <span className="text-muted-foreground">{l.pickupName}</span>
							</span>
							{canChange && ["pending", "paid"].includes(o.status) && (
								<button type="button" onClick={() => setChanging(l)} className="shrink-0 text-label-md text-primary">
									Đổi vé
								</button>
							)}
						</li>
					))}
				</ul>
				<div className="mt-3 flex flex-col gap-1 border-t border-hairline pt-2 text-body-sm tabular-nums">
					<div className="flex justify-between">
						<span>Tạm tính</span>
						<span>{formatVnd(o.subtotal)}</span>
					</div>
					{o.discountAmount > 0 && (
						<div className="flex justify-between text-primary">
							<span>Giảm ({o.voucherCode})</span>
							<span>−{formatVnd(o.discountAmount)}</span>
						</div>
					)}
					<div className="flex justify-between text-label-lg">
						<span>Tổng</span>
						<span>{formatVnd(o.totalAmount)}</span>
					</div>
				</div>
			</section>
			<section>
				<p className="mb-1 text-label-md">Lịch sử thanh toán</p>
				{o.payments.length ? (
					o.payments.map((p) => (
						<p key={p.id} className="text-body-sm">
							{p.provider === "sepay" ? "Chuyển khoản" : p.provider} · {formatVnd(p.amount)} · {formatDateTime(p.paidAt)} · GD {p.bankTxnId}
						</p>
					))
				) : (
					<p className="text-body-sm text-muted-foreground">{o.paidAt ? `Admin xác nhận lúc ${formatDateTime(o.paidAt)}` : "Chưa có giao dịch"}</p>
				)}
			</section>
			<section className="flex flex-col gap-2">
				<p className="text-label-md">
					Phụ trách: {o.ownerName ?? "Chung"} <span className="text-muted-foreground">({OWNER_SOURCE_LABEL[o.ownerSource]})</span>
				</p>
				{me.role === "admin" && owners.data && (
					<Select
						value={o.ownerStaffId ?? ""}
						disabled={busy === "owner"}
						aria-label="Người phụ trách"
						onValueChange={(v) => act("owner", "Đã đổi người phụ trách", { title: "Đổi người phụ trách đơn này?", confirmLabel: "Đổi" }, { ownerStaffId: v ? Number(v) : null })}
						options={[{ value: "", label: "Chung" }, ...owners.data.map((s) => ({ value: String(s.id), label: s.name }))]}
					/>
				)}
			</section>
			{me.role === "admin" && (
				<section className="grid grid-cols-2 gap-2">
					{(o.status === "pending" || o.status === "expired") && (
						<Button className="col-span-2" disabled={Boolean(busy)} onClick={() => act("mark-paid", "Đã xác nhận thanh toán", { title: `Xác nhận đã nhận ${formatVnd(o.totalAmount)}?`, message: `Đơn ${o.code} sẽ chuyển sang đã thanh toán và giữ ghế cho khách.`, confirmLabel: "Đã nhận tiền" })}>
							{busy === "mark-paid" ? <Spinner /> : "Đã nhận tiền"}
						</Button>
					)}
					{["pending", "paid", "expired"].includes(o.status) && (
						<Button variant="outline" disabled={Boolean(busy)} onClick={() => act("cancel", "Đã huỷ đơn", { title: `Huỷ đơn ${o.code}?`, message: "Ghế sẽ được trả lại và khách bị gỡ khỏi xe. Không hoàn tác được.", confirmLabel: "Huỷ đơn", cancelLabel: "Giữ đơn", danger: true })}>
							Huỷ đơn
						</Button>
					)}
					{o.status === "paid" && (
						<Button variant="outline" disabled={Boolean(busy)} onClick={() => act("refund", "Đã chuyển sang hoàn tiền", { title: `Đánh dấu đã hoàn ${formatVnd(o.totalAmount)}?`, message: "Chỉ bấm khi đã chuyển trả tiền cho khách. Ghế sẽ được trả lại.", confirmLabel: "Đã hoàn tiền", danger: true })}>
							Hoàn tiền
						</Button>
					)}
				</section>
			)}
			{o.logs.length > 0 && (
				<section>
					<p className="mb-1 text-label-md">Nhật ký</p>
					<ul className="flex flex-col gap-1 text-body-sm text-muted-foreground">
						{o.logs.map((l) => (
							<li key={l.id}>
								{formatDateTime(l.createdAt)} · {ACTION_LABEL[l.action] ?? l.action} · {l.actorName ?? "Hệ thống"}
							</li>
						))}
					</ul>
				</section>
			)}
			{o.changeRequests.some((r) => r.resolvedAt) && (
				<section>
					<p className="mb-1 text-label-md">Yêu cầu đổi vé đã xử lý</p>
					<ul className="flex flex-col gap-1 text-body-sm text-muted-foreground">
						{o.changeRequests
							.filter((r) => r.resolvedAt)
							.map((r) => (
								<li key={r.id}>
									{CHANGE_KIND_LABEL[r.kind]}: “{r.message}” · {r.resolvedByName ?? "?"} xử lý {formatDateTime(r.resolvedAt!)}
								</li>
							))}
					</ul>
				</section>
			)}
			<ChangeTicketDialog
				order={o}
				leg={changing}
				onClose={() => setChanging(null)}
				onDone={() => {
					setChanging(null);
					detail.reload();
					onChanged();
				}}
			/>
		</div>
	);
}

export default function Orders() {
	const [params, setParams] = useSearchParams();
	const [q, setQ] = useState(params.get("q") ?? "");
	const concerts = useApi<AdminConcert[]>("/admin/concerts");
	const owners = useApi<{ id: number; name: string }[]>("/admin/owners");
	const [openId, setOpenId] = useState<number | null>(null);

	useEffect(() => {
		const t = setTimeout(() => {
			if ((params.get("q") ?? "") !== q) {
				const p = new URLSearchParams(params);
				if (q) p.set("q", q);
				else p.delete("q");
				p.delete("page");
				setParams(p, { replace: true });
			}
		}, 350);
		return () => clearTimeout(t);
	}, [q, params, setParams]);

	const query = params.toString();
	const list = useApi<{ rows: AdminOrderRow[]; total: number; page: number; pageSize: number }>(`/admin/orders?${query}`, { pollMs: 60_000 });
	const setFilter = (k: string, v: string) => {
		const p = new URLSearchParams(params);
		if (v) p.set(k, v);
		else p.delete(k);
		if (k !== "page") p.delete("page");
		setParams(p, { replace: true });
	};
	const page = list.data?.page ?? 1;
	const pages = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.pageSize)) : 1;

	return (
		<>
			<PageHeader title="Đơn hàng">
				<Button variant="outline" onClick={() => downloadUrl(`/api/admin/orders/export.csv?${query}`)}>
					<Download /> Xuất Excel
				</Button>
			</PageHeader>
			<div className="mb-4 grid gap-2 md:grid-cols-3 2xl:grid-cols-[1.5fr_repeat(5,1fr)]">
				<div className="relative">
					<Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
					<Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tên, SĐT, mã…" className="pl-10" type="search" />
				</div>
				<MultiSelect
					placeholder="Concert"
					values={splitList(params.get("concertId"))}
					onValuesChange={(v) => setFilter("concertId", v.join(","))}
					options={(concerts.data ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
				/>
				<MultiSelect
					placeholder="Trạng thái"
					values={splitList(params.get("status"))}
					onValuesChange={(v) => setFilter("status", v.join(","))}
					options={(["paid", "pending", "expired", "cancelled", "refunded"] as const).map((s) => ({ value: s, label: ORDER_STATUS_LABEL[s] }))}
				/>
				<MultiSelect
					placeholder="Phụ trách"
					values={splitList(params.get("ownerId"))}
					onValuesChange={(v) => setFilter("ownerId", v.join(","))}
					options={[...(owners.data ?? []).map((s) => ({ value: String(s.id), label: s.name })), { value: "none", label: "Chung" }]}
				/>
				<Select
					aria-label="Lọc yêu cầu đổi vé"
					value={params.get("request") ?? ""}
					onValueChange={(v) => setFilter("request", v)}
					options={[
						{ value: "", label: "Đổi vé: Tất cả" },
						{ value: "open", label: "Đổi vé: Đang chờ xử lý" },
					]}
				/>
				<MultiSelect
					placeholder="Nguồn"
					values={splitList(params.get("source"))}
					onValuesChange={(v) => setFilter("source", v.join(","))}
					options={(Object.keys(OWNER_SOURCE_LABEL) as OwnerSource[]).map((s) => ({ value: s, label: OWNER_SOURCE_LABEL[s] }))}
				/>
			</div>
			{list.loading ? <Skeleton className="h-80 w-full" /> : <OrdersTable rows={list.data?.rows ?? []} onOpen={setOpenId} />}
			<div className="mt-4 flex items-center justify-between text-body-sm text-muted-foreground">
				<span>
					{list.data?.total ?? 0} đơn · trang {page}/{pages}
				</span>
				<div className="flex gap-2">
					<Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setFilter("page", String(page - 1))}>
						Trước
					</Button>
					<Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setFilter("page", String(page + 1))}>
						Sau
					</Button>
				</div>
			</div>
			<SidePanel open={openId !== null} onClose={() => setOpenId(null)} title={`Đơn #${list.data?.rows.find((r) => r.id === openId)?.code ?? ""}`}>
				{openId !== null && <OrderDetail id={openId} onChanged={list.reload} />}
			</SidePanel>
		</>
	);
}
