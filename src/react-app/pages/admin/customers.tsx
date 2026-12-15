import { useState } from "react";
import { MessageCircle, Phone, Search } from "lucide-react";
import { toast } from "sonner";
import { formatDate, formatDateTime, formatVnd } from "@shared/format";
import { formatPhone } from "@shared/phone";
import type { CustomerDetail, CustomerRow } from "@shared/types";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState, Skeleton, Spinner } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { useApi } from "@/hooks/use-api";
import { api, errorMessage } from "@/lib/api";
import { zaloLink } from "@/lib/utils";
import { PageHeader, SidePanel, Table, Td, Th, useMe } from "./shared";

function CustomerPanel({ id, onClose, onChanged }: { id: number | null; onClose: () => void; onChanged: () => void }) {
	const { me } = useMe();
	const detail = useApi<CustomerDetail>(id ? `/admin/customers/${id}` : null);
	const owners = useApi<{ id: number; name: string }[]>(me.role === "admin" ? "/admin/owners" : null);
	const [saving, setSaving] = useState(false);
	const d = detail.data;
	return (
		<SidePanel open={id !== null} onClose={onClose} title={d?.name ?? "Khách hàng"}>
			{!d ? (
				<div className="flex justify-center py-10">
					<Spinner />
				</div>
			) : (
				<div className="flex flex-col gap-6">
					<div className="flex flex-col gap-1 text-body-md">
						<p className="tabular-nums">{formatPhone(d.phone)}</p>
						<p className="text-muted-foreground">{d.email}</p>
						{d.facebook && (
							<a href={d.facebook} target="_blank" rel="noreferrer" className="truncate text-primary">
								{d.facebook}
							</a>
						)}
					</div>
					<div className="flex gap-2">
						<a href={`tel:${d.phone}`} className="flex h-11 flex-1 items-center justify-center gap-2 rounded-md border border-border text-label-lg hover:bg-muted">
							<Phone className="size-4" /> Gọi
						</a>
						<a
							href={zaloLink(d.phone, d.zalo)}
							target="_blank"
							rel="noreferrer"
							className="flex h-11 flex-1 items-center justify-center gap-2 rounded-md bg-primary text-label-lg text-primary-foreground hover:bg-primary-dark"
						>
							<MessageCircle className="size-4" /> Nhắn Zalo
						</a>
					</div>
					<div className="grid grid-cols-2 gap-3">
						<div className="rounded-lg bg-muted p-3">
							<p className="text-label-sm text-muted-foreground">Đơn đã trả</p>
							<p className="text-headline-sm">{d.orderCount}</p>
						</div>
						<div className="rounded-lg bg-muted p-3">
							<p className="text-label-sm text-muted-foreground">Tổng chi</p>
							<p className="text-headline-sm">{formatVnd(d.totalSpent)}</p>
						</div>
					</div>
					<label className="flex flex-col gap-1">
						<span className="text-label-md">Nhân viên phụ trách</span>
						{me.role === "admin" && owners.data ? (
							<Select
								disabled={saving}
								value={d.ownerStaffId ?? ""}
								onChange={async (e) => {
									const ownerStaffId = e.target.value ? Number(e.target.value) : null;
									setSaving(true);
									try {
										await api(`/admin/customers/${d.id}/owner`, { body: { ownerStaffId } });
										toast.success("Đã đổi người phụ trách");
										detail.reload();
										onChanged();
									} catch (err) {
										toast.error(errorMessage(err));
									} finally {
										setSaving(false);
									}
								}}
							>
								<option value="">Chung (chưa ai giữ)</option>
								{owners.data.map((s) => (
									<option key={s.id} value={s.id}>
										{s.name}
									</option>
								))}
							</Select>
						) : (
							<span className="text-body-md">{d.ownerName ?? "Chung"}</span>
						)}
					</label>
					<div className="flex flex-col gap-2">
						<h3 className="text-label-lg">Lịch sử đặt xe</h3>
						{d.orders.length ? (
							d.orders.map((o) => (
								<div key={o.code} className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
									<div className="min-w-0">
										<p className="text-label-lg">{o.code}</p>
										<p className="truncate text-body-sm text-muted-foreground">
											{o.concertName} · {formatDateTime(o.createdAt)}
										</p>
									</div>
									<div className="flex flex-col items-end gap-1">
										<span className="text-label-md tabular-nums">{formatVnd(o.totalAmount)}</span>
										<StatusBadge status={o.status} />
									</div>
								</div>
							))
						) : (
							<p className="text-body-sm text-muted-foreground">Chưa có đơn nào.</p>
						)}
					</div>
				</div>
			)}
		</SidePanel>
	);
}

export default function Customers() {
	const { me } = useMe();
	const [q, setQ] = useState("");
	const [search, setSearch] = useState("");
	const [ownerId, setOwnerId] = useState("");
	const [openId, setOpenId] = useState<number | null>(null);
	const owners = useApi<{ id: number; name: string }[]>(me.role === "admin" ? "/admin/owners" : null);
	const params = new URLSearchParams();
	if (search) params.set("q", search);
	if (ownerId) params.set("ownerId", ownerId);
	const list = useApi<CustomerRow[]>(`/admin/customers?${params}`);

	return (
		<>
			<PageHeader title={me.role === "admin" ? "Khách hàng" : "Khách của tôi"} />
			<div className="mb-4 flex flex-col gap-3 md:flex-row">
				<form
					className="relative flex-1"
					onSubmit={(e) => {
						e.preventDefault();
						setSearch(q.trim());
					}}
				>
					<Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
					<Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tên hoặc số điện thoại" className="pl-9" type="search" />
				</form>
				{me.role === "admin" && (
					<Select value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className="md:w-56">
						<option value="">Tất cả nhân viên</option>
						<option value="none">Chung (chưa ai giữ)</option>
						{owners.data?.map((s) => (
							<option key={s.id} value={s.id}>
								{s.name}
							</option>
						))}
					</Select>
				)}
			</div>
			{!list.data ? (
				<Skeleton className="h-64 w-full" />
			) : !list.data.length ? (
				<EmptyState title="Chưa có khách hàng">Khách đặt xe qua link giới thiệu sẽ hiện ở đây.</EmptyState>
			) : (
				<>
					<div className="flex flex-col gap-2 md:hidden">
						{list.data.map((c) => (
							<button
								key={c.id}
								onClick={() => setOpenId(c.id)}
								className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background p-4 text-left"
							>
								<div className="min-w-0">
									<p className="truncate text-label-lg">{c.name}</p>
									<p className="text-body-sm text-muted-foreground tabular-nums">{formatPhone(c.phone)}</p>
								</div>
								<div className="text-right">
									<p className="text-label-md tabular-nums">{formatVnd(c.totalSpent)}</p>
									<p className="text-label-sm text-muted-foreground">{c.ownerName ?? "Chung"}</p>
								</div>
							</button>
						))}
					</div>
					<Table className="hidden md:block">
						<thead>
							<tr>
								<Th>Khách</Th>
								<Th>Số điện thoại</Th>
								<Th>Phụ trách</Th>
								<Th className="text-right">Đơn đã trả</Th>
								<Th className="text-right">Tổng chi</Th>
								<Th>Đặt gần nhất</Th>
							</tr>
						</thead>
						<tbody>
							{list.data.map((c) => (
								<tr key={c.id} onClick={() => setOpenId(c.id)} className="cursor-pointer hover:bg-muted/60">
									<Td className="font-medium">{c.name}</Td>
									<Td className="tabular-nums">{formatPhone(c.phone)}</Td>
									<Td>{c.ownerName ?? "Chung"}</Td>
									<Td className="text-right tabular-nums">{c.orderCount}</Td>
									<Td className="text-right tabular-nums">{formatVnd(c.totalSpent)}</Td>
									<Td>{c.lastOrderAt ? formatDate(c.lastOrderAt) : "—"}</Td>
								</tr>
							))}
						</tbody>
					</Table>
				</>
			)}
			<CustomerPanel id={openId} onClose={() => setOpenId(null)} onChanged={list.reload} />
		</>
	);
}
