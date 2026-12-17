import { useState } from "react";
import { Check, Copy, Download, MessageCircle, Plus } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { toast } from "sonner";
import { formatDate, formatVnd } from "@shared/format";
import { formatPhone } from "@shared/phone";
import type { ReferralData } from "@shared/types";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useApi } from "@/hooks/use-api";
import { api, errorMessage } from "@/lib/api";
import { cn, copyText, zaloLink } from "@/lib/utils";
import { PageHeader, useMe } from "./shared";

function CopyButton({ text, label = "Sao chép" }: { text: string; label?: string }) {
	const [done, setDone] = useState(false);
	return (
		<Button
			variant="outline"
			size="sm"
			onClick={async () => {
				if (await copyText(text)) {
					setDone(true);
					toast.success("Đã sao chép");
					setTimeout(() => setDone(false), 1500);
				}
			}}
		>
			{done ? <Check className="size-4" /> : <Copy className="size-4" />}
			{done ? "Đã chép" : label}
		</Button>
	);
}

/** Admin chưa có mã: đặt ngay tại đây thay vì phải sang Cài đặt. */
function SetOwnCode({ suggest, onDone }: { suggest: string; onDone: () => void }) {
	const [code, setCode] = useState(suggest);
	const [saving, setSaving] = useState(false);
	const valid = /^[a-z0-9]{2,20}$/.test(code);
	return (
		<form
			className="mx-auto flex max-w-md flex-col gap-3 rounded-lg border border-border bg-background p-5"
			onSubmit={async (e) => {
				e.preventDefault();
				setSaving(true);
				try {
					await api("/admin/referral/code", { method: "PUT", body: { referralCode: code } });
					toast.success("Đã tạo link giới thiệu");
					onDone();
				} catch (err) {
					toast.error(errorMessage(err));
				} finally {
					setSaving(false);
				}
			}}
		>
			<h2 className="text-headline-sm">Tạo link giới thiệu của bạn</h2>
			<p className="text-body-sm text-muted-foreground">
				Tài khoản của bạn chưa có mã giới thiệu nên chưa có link. Đặt một mã ngắn (chữ thường không dấu và số), link sẽ có dạng{" "}
				<span className="text-foreground">{window.location.host}/?ref={code || "ma"}</span>.
			</p>
			<Input
				aria-label="Mã giới thiệu"
				value={code}
				maxLength={20}
				onChange={(e) => setCode(e.target.value.toLowerCase().replace(/[^a-z0-9]/g, ""))}
				placeholder="vd: admin"
			/>
			<Button type="submit" disabled={!valid || saving}>
				{saving ? "Đang lưu…" : "Tạo link"}
			</Button>
		</form>
	);
}

export default function Referral() {
	const { me } = useMe();
	const r = useApi<ReferralData>("/admin/referral");
	const origin = window.location.origin;
	const d = r.data;
	const ref = d?.referralCode;
	const mainLink = ref ? `${origin}/?ref=${ref}` : "";
	const maxRevenue = Math.max(1, ...(d?.teamThisMonth.map((t) => t.revenue) ?? [1]));

	return (
		<>
			<PageHeader title="Link giới thiệu" />
			{!d ? (
				<Skeleton className="h-64 w-full" />
			) : !ref ? (
				me.role === "admin" ? (
					<SetOwnCode
						suggest={me.name
							.normalize("NFD")
							.replace(/[\u0300-\u036f]/g, "")
							.replace(/đ/gi, "d")
							.toLowerCase()
							.replace(/[^a-z0-9]/g, "")
							.slice(0, 20)}
						onDone={r.reload}
					/>
				) : (
					<EmptyState title="Bạn chưa có mã giới thiệu">Nhờ quản trị viên đặt mã giới thiệu cho tài khoản của bạn trong mục Cài đặt.</EmptyState>
				)
			) : (
				<div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
					<div className="flex min-w-0 flex-col gap-6">
						<section className="flex flex-col gap-4 rounded-lg border border-border bg-background p-5 sm:flex-row sm:items-center">
							<QRCodeCanvas id="ref-qr" value={mainLink} size={160} marginSize={2} className="mx-auto shrink-0 rounded-md" />
							<div className="flex min-w-0 flex-1 flex-col gap-3">
								<div>
									<p className="text-label-md text-muted-foreground">Link của bạn</p>
									<p className="truncate text-headline-sm text-primary">{mainLink.replace(/^https?:\/\//, "")}</p>
								</div>
								<p className="text-body-sm text-muted-foreground">
									Khách bấm link này rồi đặt xe trong 30 ngày sẽ được tính cho bạn. Link bấm sau cùng sẽ được tính.
								</p>
								<div className="flex flex-wrap gap-2">
									<CopyButton text={mainLink} label="Sao chép link" />
									<Button
										variant="outline"
										size="sm"
										onClick={() => {
											const canvas = document.getElementById("ref-qr") as HTMLCanvasElement | null;
											if (!canvas) return;
											const a = document.createElement("a");
											a.href = canvas.toDataURL("image/png");
											a.download = `qr-${ref}.png`;
											a.click();
										}}
									>
										<Download className="size-4" /> Tải mã QR
									</Button>
								</div>
							</div>
						</section>

						{d.concerts.length > 0 && (
							<section className="flex flex-col gap-3">
								<h2 className="text-headline-sm">Link theo concert</h2>
								{d.concerts.map((c) => {
									const link = `${origin}/book/${c.code}?ref=${ref}`;
									return (
										<div key={c.code} className="flex flex-col gap-3 rounded-lg border border-border bg-background p-4 sm:flex-row sm:items-center">
											<div className="min-w-0 flex-1">
												<p className="text-label-lg">{c.name}</p>
												<p className="truncate text-body-sm text-muted-foreground">{link.replace(/^https?:\/\//, "")}</p>
											</div>
											<div className="flex gap-2">
												<CopyButton text={link} />
												<a
													href={link}
													target="_blank"
													rel="noreferrer"
													className="inline-flex h-9 items-center gap-1 rounded-md bg-primary px-3 text-label-md text-primary-foreground hover:bg-primary-dark"
												>
													<Plus className="size-4" /> Tạo đơn hộ khách
												</a>
											</div>
										</div>
									);
								})}
							</section>
						)}

						{d.vouchers.length > 0 && (
							<section className="flex flex-col gap-3">
								<h2 className="text-headline-sm">Mã giảm giá của bạn</h2>
								<p className="text-body-sm text-muted-foreground">Khách nhập mã này khi đặt xe cũng được tính cho bạn (nếu khách chưa có người phụ trách).</p>
								<div className="flex flex-wrap gap-3">
									{d.vouchers.map((v) => (
										<div key={v.code} className="flex items-center gap-3 rounded-lg border border-dashed border-primary bg-primary-soft px-4 py-3">
											<div>
												<p className="text-label-lg tracking-wider text-primary">{v.code}</p>
												<p className="text-label-sm text-muted-foreground">
													Giảm {v.discountType === "percent" ? `${v.discountValue}%` : formatVnd(v.discountValue)}
												</p>
											</div>
											<CopyButton text={v.code} label="Chép" />
										</div>
									))}
								</div>
							</section>
						)}

						<section className="flex flex-col gap-3">
							<h2 className="text-headline-sm">Khách của tôi ({d.myCustomers.length})</h2>
							{d.myCustomers.length ? (
								<div className="flex flex-col divide-y divide-border rounded-lg border border-border bg-background">
									{d.myCustomers.map((c) => (
										<div key={c.phone} className="flex items-center justify-between gap-3 p-3">
											<div className="min-w-0">
												<p className="truncate text-label-lg">{c.name}</p>
												<p className="text-body-sm text-muted-foreground tabular-nums">
													{formatPhone(c.phone)}
													{c.lastOrderAt && ` · đặt ${formatDate(c.lastOrderAt)}`}
												</p>
											</div>
											<a
												href={zaloLink(c.phone, c.zalo)}
												target="_blank"
												rel="noreferrer"
												className="inline-flex h-9 shrink-0 items-center gap-1 rounded-md border border-border px-3 text-label-md hover:bg-muted"
											>
												<MessageCircle className="size-4" /> Zalo
											</a>
										</div>
									))}
								</div>
							) : (
								<p className="text-body-sm text-muted-foreground">Chưa có khách nào. Gửi link cho khách để bắt đầu nhé.</p>
							)}
						</section>
					</div>

					<aside className="flex flex-col gap-3 self-start rounded-lg border border-border bg-background p-5">
						<h2 className="text-headline-sm">Doanh thu tháng này</h2>
						{d.teamThisMonth.length ? (
							d.teamThisMonth.map((t, i) => {
								const mine = t.ownerName === me.name;
								return (
									<div key={t.ownerName} className="flex flex-col gap-1">
										<div className="flex justify-between text-label-md">
											<span className={cn(mine && "text-primary")}>
												{i + 1}. {t.ownerName}
												{mine && " (bạn)"}
											</span>
											<span className="tabular-nums">{formatVnd(t.revenue)}</span>
										</div>
										<div className="h-2 overflow-hidden rounded-full bg-muted">
											<div className={cn("h-full rounded-full", mine ? "bg-primary" : "bg-primary-light")} style={{ width: `${(t.revenue / maxRevenue) * 100}%` }} />
										</div>
									</div>
								);
							})
						) : (
							<p className="text-body-sm text-muted-foreground">Tháng này chưa có đơn đã thanh toán.</p>
						)}
					</aside>
				</div>
			)}
		</>
	);
}
