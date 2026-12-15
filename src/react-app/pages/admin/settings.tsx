import { useState } from "react";
import { KeyRound, Plus } from "lucide-react";
import { toast } from "sonner";
import { formatPhone } from "@shared/phone";
import type { StaffDto, StaffRole } from "@shared/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useApi } from "@/hooks/use-api";
import { api, errorMessage } from "@/lib/api";
import { PageHeader, Table, Td, Th, useMe } from "./shared";

const ROLE_LABEL: Record<StaffRole, string> = { admin: "Quản trị viên", sale: "Nhân viên bán", driver: "Phụ xe" };

interface Form {
	name: string;
	email: string;
	role: StaffRole;
	referralCode: string;
	phone: string;
	active: boolean;
	password: string;
}

/** Mật khẩu ngẫu nhiên 12 ký tự, bỏ các ký tự dễ nhầm. */
function randomPassword() {
	const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
	const buf = crypto.getRandomValues(new Uint32Array(12));
	return Array.from(buf, (n) => chars[n % chars.length]).join("");
}

function StaffDialog({ editing, onClose, onSaved }: { editing: StaffDto | "new"; onClose: () => void; onSaved: () => void }) {
	const isNew = editing === "new";
	const [f, setF] = useState<Form>(
		isNew
			? { name: "", email: "", role: "sale", referralCode: "", phone: "", active: true, password: randomPassword() }
			: {
					name: editing.name,
					email: editing.email ?? "",
					role: editing.role,
					referralCode: editing.referralCode ?? "",
					phone: editing.phone ?? "",
					active: editing.active,
					password: "",
				},
	);
	const [saving, setSaving] = useState(false);
	const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((s) => ({ ...s, [k]: v }));
	const canLogin = f.role !== "driver";

	return (
		<Dialog open onOpenChange={(o) => !o && onClose()} title={isNew ? "Thêm nhân sự" : `Sửa ${editing.name}`}>
			<form
				className="flex flex-col gap-4"
				onSubmit={async (e) => {
					e.preventDefault();
					setSaving(true);
					try {
						const body = {
							name: f.name,
							email: f.email.trim() || null,
							role: f.role,
							referralCode: f.referralCode.trim() || null,
							phone: f.phone.trim() || null,
							active: f.active,
						};
						if (isNew) {
							await api("/admin/staff", { body: { ...body, password: canLogin ? f.password : null } });
							toast.success(canLogin ? "Đã thêm. Nhớ gửi mật khẩu cho nhân viên." : "Đã thêm phụ xe");
						} else {
							await api(`/admin/staff/${editing.id}`, { method: "PUT", body });
							toast.success("Đã lưu");
						}
						onSaved();
					} catch (err) {
						toast.error(errorMessage(err));
					} finally {
						setSaving(false);
					}
				}}
			>
				<Field label="Họ tên" required>
					<Input value={f.name} onChange={(e) => set("name", e.target.value)} required minLength={2} />
				</Field>
				<div className="grid grid-cols-2 gap-3">
					<Field label="Vai trò">
						<Select
							aria-label="Vai trò"
							value={f.role}
							onValueChange={(v) => set("role", v as StaffRole)}
							options={(Object.keys(ROLE_LABEL) as StaffRole[]).map((r) => ({ value: r, label: ROLE_LABEL[r] }))}
						/>
					</Field>
					<Field label="Số điện thoại">
						<Input type="tel" inputMode="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} />
					</Field>
				</div>
				<Field label="Email đăng nhập" required={canLogin}>
					<Input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} required={canLogin} />
				</Field>
				{f.role !== "driver" && (
					<Field label="Mã giới thiệu" hint="Chữ thường và số, dùng trong link ?ref=">
						<Input value={f.referralCode} onChange={(e) => set("referralCode", e.target.value.toLowerCase())} pattern="[a-z0-9]{2,20}" />
					</Field>
				)}
				{isNew && canLogin && (
					<Field label="Mật khẩu" hint="Tối thiểu 8 ký tự. Sao chép lại trước khi lưu.">
						<Input value={f.password} onChange={(e) => set("password", e.target.value)} minLength={8} required />
					</Field>
				)}
				{!isNew && (
					<label className="flex items-center gap-2 text-body-md">
						<input type="checkbox" checked={f.active} onChange={(e) => set("active", e.target.checked)} className="size-4 accent-primary" />
						Đang hoạt động
					</label>
				)}
				<Button type="submit" disabled={saving}>
					{saving ? "Đang lưu…" : "Lưu"}
				</Button>
			</form>
		</Dialog>
	);
}

function PasswordDialog({ staff, onClose }: { staff: StaffDto; onClose: () => void }) {
	const [password, setPassword] = useState(randomPassword);
	const [saving, setSaving] = useState(false);
	return (
		<Dialog open onOpenChange={(o) => !o && onClose()} title={`Đặt lại mật khẩu: ${staff.name}`}>
			<form
				className="flex flex-col gap-4"
				onSubmit={async (e) => {
					e.preventDefault();
					setSaving(true);
					try {
						await api(`/admin/staff/${staff.id}/password`, { body: { password } });
						toast.success("Đã đổi mật khẩu");
						onClose();
					} catch (err) {
						toast.error(errorMessage(err));
					} finally {
						setSaving(false);
					}
				}}
			>
				<Field label="Mật khẩu mới" hint="Tối thiểu 8 ký tự. Gửi mật khẩu này cho nhân viên.">
					<Input value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required />
				</Field>
				<Button type="submit" disabled={saving}>
					{saving ? "Đang lưu…" : "Đổi mật khẩu"}
				</Button>
			</form>
		</Dialog>
	);
}

export default function SettingsPage() {
	const { me } = useMe();
	const list = useApi<StaffDto[]>("/admin/staff");
	const [editing, setEditing] = useState<StaffDto | "new" | null>(null);
	const [pwFor, setPwFor] = useState<StaffDto | null>(null);

	return (
		<>
			<PageHeader title="Cài đặt nhân sự">
				<Button onClick={() => setEditing("new")}>
					<Plus /> Thêm nhân sự
				</Button>
			</PageHeader>
			{!list.data ? (
				<Skeleton className="h-64 w-full" />
			) : (
				<Table>
					<thead>
						<tr>
							<Th>Họ tên</Th>
							<Th>Vai trò</Th>
							<Th>Email</Th>
							<Th>Điện thoại</Th>
							<Th>Mã giới thiệu</Th>
							<Th>Trạng thái</Th>
							<Th />
						</tr>
					</thead>
					<tbody>
						{list.data.map((s) => (
							<tr key={s.id} onClick={() => setEditing(s)} className="cursor-pointer hover:bg-muted/60">
								<Td className="font-medium">
									{s.name}
									{s.id === me.id && <span className="text-muted-foreground"> (bạn)</span>}
								</Td>
								<Td>{ROLE_LABEL[s.role]}</Td>
								<Td>{s.email ?? "—"}</Td>
								<Td className="tabular-nums">{s.phone ? formatPhone(s.phone) : "—"}</Td>
								<Td>{s.referralCode ?? "—"}</Td>
								<Td>{s.active ? <Badge tone="success">Hoạt động</Badge> : <Badge tone="muted">Đã khoá</Badge>}</Td>
								<Td className="text-right">
									{s.role !== "driver" && (
										<Button
											variant="ghost"
											size="sm"
											onClick={(e) => {
												e.stopPropagation();
												setPwFor(s);
											}}
										>
											<KeyRound className="size-4" /> Mật khẩu
										</Button>
									)}
								</Td>
							</tr>
						))}
					</tbody>
				</Table>
			)}
			<p className="mt-4 text-body-sm text-muted-foreground">
				Phụ xe không cần tài khoản: mỗi xe có mã PIN riêng, tạo trong mục Xếp xe.
			</p>
			{editing && (
				<StaffDialog
					key={editing === "new" ? "new" : editing.id}
					editing={editing}
					onClose={() => setEditing(null)}
					onSaved={() => {
						setEditing(null);
						list.reload();
					}}
				/>
			)}
			{pwFor && <PasswordDialog staff={pwFor} onClose={() => setPwFor(null)} />}
		</>
	);
}
