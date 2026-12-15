import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { formatDate, formatVnd } from "@shared/format";
import type { VoucherDto } from "@shared/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useApi } from "@/hooks/use-api";
import { useNow } from "@/hooks/use-now";
import { api, errorMessage } from "@/lib/api";
import { fromLocalInput, PageHeader, Table, Td, Th, toLocalInput } from "./shared";

interface Form {
	code: string;
	discountType: "percent" | "amount";
	discountValue: string;
	ownerStaffId: string;
	maxUses: string;
	expiresAt: string;
}

const EMPTY: Form = { code: "", discountType: "amount", discountValue: "10000", ownerStaffId: "", maxUses: "", expiresAt: "" };

function toForm(v: VoucherDto): Form {
	return {
		code: v.code,
		discountType: v.discountType,
		discountValue: String(v.discountValue),
		ownerStaffId: v.ownerStaffId ? String(v.ownerStaffId) : "",
		maxUses: v.maxUses ? String(v.maxUses) : "",
		expiresAt: v.expiresAt ? toLocalInput(v.expiresAt) : "",
	};
}

function VoucherDialog({ editing, onClose, onSaved }: { editing: VoucherDto | "new"; onClose: () => void; onSaved: () => void }) {
	const owners = useApi<{ id: number; name: string }[]>("/admin/owners");
	const [f, setF] = useState<Form>(editing === "new" ? EMPTY : toForm(editing));
	const [saving, setSaving] = useState(false);
	const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((s) => ({ ...s, [k]: v }));

	return (
		<Dialog open onOpenChange={(o) => !o && onClose()} title={editing === "new" ? "Thêm mã giảm giá" : `Sửa mã ${editing.code}`}>
			<form
				className="flex flex-col gap-4"
				onSubmit={async (e) => {
					e.preventDefault();
					setSaving(true);
					try {
						const body = {
							code: f.code,
							discountType: f.discountType,
							discountValue: Number(f.discountValue),
							ownerStaffId: f.ownerStaffId ? Number(f.ownerStaffId) : null,
							maxUses: f.maxUses ? Number(f.maxUses) : null,
							expiresAt: f.expiresAt ? fromLocalInput(f.expiresAt) : null,
						};
						if (editing === "new") await api("/admin/vouchers", { body });
						else await api(`/admin/vouchers/${editing.id}`, { method: "PUT", body });
						toast.success("Đã lưu mã giảm giá");
						onSaved();
					} catch (err) {
						toast.error(errorMessage(err));
					} finally {
						setSaving(false);
					}
				}}
			>
				<Field label="Mã" required hint="Chỉ gồm chữ và số, ví dụ THAM10">
					<Input value={f.code} onChange={(e) => set("code", e.target.value.toUpperCase())} required minLength={3} maxLength={32} />
				</Field>
				<div className="grid grid-cols-2 gap-3">
					<Field label="Kiểu giảm">
						<Select
							aria-label="Kiểu giảm"
							value={f.discountType}
							onValueChange={(v) => set("discountType", v as Form["discountType"])}
							options={[
								{ value: "amount", label: "Số tiền" },
								{ value: "percent", label: "Phần trăm" },
							]}
						/>
					</Field>
					<Field label={f.discountType === "percent" ? "Giảm (%)" : "Giảm (đồng)"} required>
						<Input
							type="number"
							inputMode="numeric"
							min={1}
							max={f.discountType === "percent" ? 100 : undefined}
							value={f.discountValue}
							onChange={(e) => set("discountValue", e.target.value)}
							required
						/>
					</Field>
				</div>
				<Field label="Nhân viên giữ mã" hint="Khách dùng mã sẽ được tính cho nhân viên này nếu chưa có người phụ trách">
					<Select
						aria-label="Nhân viên giữ mã"
						value={f.ownerStaffId}
						onValueChange={(v) => set("ownerStaffId", v)}
						options={[{ value: "", label: "Không ai (mã chung)" }, ...(owners.data ?? []).map((s) => ({ value: String(s.id), label: s.name }))]}
					/>
				</Field>
				<div className="grid grid-cols-2 gap-3">
					<Field label="Số lượt tối đa" hint="Để trống = không giới hạn">
						<Input type="number" inputMode="numeric" min={1} value={f.maxUses} onChange={(e) => set("maxUses", e.target.value)} />
					</Field>
					<Field label="Hết hạn" hint="Để trống = không hết hạn">
						<Input type="datetime-local" value={f.expiresAt} onChange={(e) => set("expiresAt", e.target.value)} />
					</Field>
				</div>
				<Button type="submit" disabled={saving}>
					{saving ? "Đang lưu…" : "Lưu"}
				</Button>
			</form>
		</Dialog>
	);
}

export default function Vouchers() {
	const list = useApi<VoucherDto[]>("/admin/vouchers");
	const [editing, setEditing] = useState<VoucherDto | "new" | null>(null);
	const now = useNow(60_000);

	return (
		<>
			<PageHeader title="Mã giảm giá">
				<Button onClick={() => setEditing("new")}>
					<Plus /> Thêm mã
				</Button>
			</PageHeader>
			{!list.data ? (
				<Skeleton className="h-64 w-full" />
			) : !list.data.length ? (
				<EmptyState title="Chưa có mã giảm giá" />
			) : (
				<Table>
					<thead>
						<tr>
							<Th>Mã</Th>
							<Th>Giảm</Th>
							<Th>Nhân viên</Th>
							<Th className="text-right">Đã dùng</Th>
							<Th>Hết hạn</Th>
							<Th>Trạng thái</Th>
						</tr>
					</thead>
					<tbody>
						{list.data.map((v) => {
							const expired = v.expiresAt !== null && new Date(v.expiresAt).getTime() < now;
							const usedUp = v.maxUses !== null && v.usedCount >= v.maxUses;
							return (
								<tr key={v.id} onClick={() => setEditing(v)} className="cursor-pointer hover:bg-muted/60">
									<Td className="font-medium tracking-wider">{v.code}</Td>
									<Td className="tabular-nums">{v.discountType === "percent" ? `${v.discountValue}%` : formatVnd(v.discountValue)}</Td>
									<Td>{v.ownerName ?? "Chung"}</Td>
									<Td className="text-right tabular-nums">
										{v.usedCount}
										{v.maxUses !== null && ` / ${v.maxUses}`}
									</Td>
									<Td>{v.expiresAt ? formatDate(v.expiresAt) : "Không"}</Td>
									<Td>
										{expired ? <Badge tone="muted">Hết hạn</Badge> : usedUp ? <Badge tone="muted">Hết lượt</Badge> : <Badge tone="success">Đang dùng</Badge>}
									</Td>
								</tr>
							);
						})}
					</tbody>
				</Table>
			)}
			{editing && (
				<VoucherDialog
					key={editing === "new" ? "new" : editing.id}
					editing={editing}
					onClose={() => setEditing(null)}
					onSaved={() => {
						setEditing(null);
						list.reload();
					}}
				/>
			)}
		</>
	);
}
