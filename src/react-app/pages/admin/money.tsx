import { useState } from "react";
import { Link } from "react-router";
import { ArrowUpRight, CheckCircle2, Link2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { formatDateTime, formatVnd } from "@shared/format";
import { formatPhone } from "@shared/phone";
import { MONEY_ISSUE_LABEL, type MoneyIssue, type MoneyIssueKind } from "@shared/types";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState, Skeleton, Spinner } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { useApi } from "@/hooks/use-api";
import { api, errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { PageHeader } from "./shared";

/** Gợi ý việc cần làm cho từng loại. */
const ADVICE: Record<MoneyIssueKind, string> = {
	unmatched: "Tiền về mà không có mã đơn. Tìm đơn theo số tiền, giờ chuyển, tên người chuyển rồi gắn vào; không phải tiền đặt xe thì chuyển trả và đánh dấu đã xử lý.",
	late_no_seat:
		"Khách trả đủ nhưng tiền về sau giờ giữ chỗ, lúc đó chặng đã hết ghế. Thêm xe hoặc tăng số ghế rồi bấm \"Thử xác nhận lại\"; không xếp được thì gọi khách đổi chuyến hoặc hoàn tiền.",
	underpaid: "Khách chuyển thiếu. Nhắn khách chuyển nốt phần còn lại (đơn tự xác nhận khi đủ), hoặc hoàn lại số đã nhận.",
	overpaid: "Khách chuyển dư (thường là chuyển hai lần). Hoàn lại phần dư cho khách rồi đánh dấu đã xử lý.",
	paid_closed: "Đơn đã huỷ nhưng vẫn có tiền về. Hoàn tiền cho khách rồi đánh dấu đã xử lý.",
};

const TONE: Record<MoneyIssueKind, "primary" | "warning" | "muted"> = {
	unmatched: "muted",
	late_no_seat: "primary",
	underpaid: "warning",
	overpaid: "warning",
	paid_closed: "primary",
};

function ResolveDialog({ target, onClose, onDone }: { target: { path: string; title: string } | null; onClose: () => void; onDone: () => void }) {
	const [note, setNote] = useState("");
	const [saving, setSaving] = useState(false);
	if (!target) return null;
	return (
		<Dialog open onOpenChange={(o) => !o && onClose()} title={target.title}>
			<form
				className="flex flex-col gap-4"
				onSubmit={async (e) => {
					e.preventDefault();
					setSaving(true);
					try {
						await api(target.path, { body: { note } });
						toast.success("Đã đánh dấu xử lý xong");
						onDone();
					} catch (err) {
						toast.error(errorMessage(err));
					} finally {
						setSaving(false);
					}
				}}
			>
				<Field label="Đã xử lý thế nào" hint="Ví dụ: đã hoàn 100.000đ qua MB lúc 14:20, mã GD 1234" required>
					<Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} autoFocus />
				</Field>
				<Button type="submit" disabled={saving || note.trim().length < 3}>
					{saving ? <Spinner /> : <CheckCircle2 />} Đánh dấu đã xử lý
				</Button>
			</form>
		</Dialog>
	);
}

function AssignDialog({ paymentId, onClose, onDone }: { paymentId: number | null; onClose: () => void; onDone: () => void }) {
	const [code, setCode] = useState("");
	const [saving, setSaving] = useState(false);
	if (paymentId === null) return null;
	return (
		<Dialog open onOpenChange={(o) => !o && onClose()} title="Gắn khoản tiền vào đơn">
			<form
				className="flex flex-col gap-4"
				onSubmit={async (e) => {
					e.preventDefault();
					setSaving(true);
					try {
						const r = await api<{ result: string }>(`/admin/money/payments/${paymentId}/assign`, { body: { code } });
						toast.success(r.result === "paid" ? "Đã gắn và xác nhận đơn thanh toán" : "Đã gắn vào đơn");
						onDone();
					} catch (err) {
						toast.error(errorMessage(err));
					} finally {
						setSaving(false);
					}
				}}
			>
				<Field label="Mã đơn" hint="Đơn đủ tiền sẽ tự chuyển sang đã thanh toán" required>
					<Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="VAT8K2M9" autoFocus />
				</Field>
				<Button type="submit" disabled={saving || code.trim().length < 4}>
					{saving ? <Spinner /> : <Link2 />} Gắn vào đơn
				</Button>
			</form>
		</Dialog>
	);
}

function IssueCard({
	issue,
	onResolve,
	onAssign,
	onChanged,
}: {
	issue: MoneyIssue;
	onResolve: (t: { path: string; title: string }) => void;
	onAssign: (paymentId: number) => void;
	onChanged: () => void;
}) {
	const [retrying, setRetrying] = useState(false);
	const o = issue.order;
	const p0 = issue.payments[0];
	return (
		<article className="flex flex-col gap-3 rounded-lg border border-border bg-background p-4 md:p-5">
			<div className="flex flex-wrap items-center gap-2">
				<Badge tone={TONE[issue.kind]}>{MONEY_ISSUE_LABEL[issue.kind]}</Badge>
				{o && <StatusBadge status={o.status} />}
				<span className="ml-auto text-body-sm text-muted-foreground">{p0 && formatDateTime(p0.paidAt)}</span>
			</div>

			{o ? (
				<div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
					<div className="min-w-0">
						<Link to={`/admin/don-hang?q=${o.code}`} className="inline-flex items-center gap-1 text-headline-sm text-primary hover:underline">
							{o.code} <ArrowUpRight className="size-4" />
						</Link>
						<p className="text-body-sm text-muted-foreground">
							{o.customerName} · {formatPhone(o.customerPhone)} · {o.concertName}
						</p>
					</div>
					<p className="text-body-md">
						Đã nhận <b className="text-foreground">{formatVnd(o.received)}</b> / {formatVnd(o.totalAmount)}
						{o.received !== o.totalAmount && (
							<span className={cn("ml-2 text-label-md", o.received > o.totalAmount ? "text-warning-dark" : "text-primary")}>
								({o.received > o.totalAmount ? "dư" : "thiếu"} {formatVnd(Math.abs(o.received - o.totalAmount))})
							</span>
						)}
					</p>
				</div>
			) : (
				<p className="text-headline-sm">{formatVnd(p0?.amount ?? 0)}</p>
			)}

			<ul className="divide-y divide-hairline rounded-md border border-border px-3 text-body-sm">
				{issue.payments.map((p) => (
					<li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 py-2">
						<span className="min-w-0 truncate text-muted-foreground">
							{p.provider === "payos" ? "payOS" : p.provider === "sepay" ? "SePay" : p.provider} · Mã GD {p.bankTxnId}
							{p.content ? ` · "${p.content}"` : ""}
						</span>
						<span className="text-label-md">{formatVnd(p.amount)}</span>
					</li>
				))}
			</ul>

			<p className="text-body-sm text-muted-foreground">{ADVICE[issue.kind]}</p>

			<div className="flex flex-wrap gap-2">
				{issue.kind === "unmatched" && p0 && (
					<Button size="sm" onClick={() => onAssign(p0.id)}>
						<Link2 className="size-4" /> Gắn vào đơn
					</Button>
				)}
				{issue.kind === "late_no_seat" && o && (
					<Button
						size="sm"
						disabled={retrying}
						onClick={async () => {
							setRetrying(true);
							try {
								const r = await api<{ result: string }>(`/admin/money/orders/${o.id}/settle`, { body: {} });
								if (r.result === "paid") toast.success("Đã xác nhận đơn thanh toán");
								else toast.error("Chặng vẫn chưa đủ ghế cho đơn này");
								onChanged();
							} catch (err) {
								toast.error(errorMessage(err));
							} finally {
								setRetrying(false);
							}
						}}
					>
						{retrying ? <Spinner /> : <RefreshCw className="size-4" />} Thử xác nhận lại
					</Button>
				)}
				<Button
					size="sm"
					variant="outline"
					onClick={() =>
						onResolve(
							o
								? { path: `/admin/money/orders/${o.id}/resolve`, title: `Đã xử lý tiền đơn ${o.code}` }
								: { path: `/admin/money/payments/${p0!.id}/resolve`, title: "Đã xử lý khoản tiền" },
						)
					}
				>
					<CheckCircle2 className="size-4" /> Đã xử lý
				</Button>
				{o && (
					<Link to={`/admin/don-hang?q=${o.code}`} className={buttonVariants({ size: "sm", variant: "ghost" })}>
						Mở đơn
					</Link>
				)}
			</div>
		</article>
	);
}

export default function MoneyIssues() {
	const list = useApi<MoneyIssue[]>("/admin/money", { pollMs: 120_000 });
	const [resolving, setResolving] = useState<{ path: string; title: string } | null>(null);
	const [assigning, setAssigning] = useState<number | null>(null);
	const done = () => {
		setResolving(null);
		setAssigning(null);
		list.reload();
		window.dispatchEvent(new Event("xgv:money-changed"));
	};

	return (
		<>
			<PageHeader title="Cần xử lý tiền" />
			<p className="-mt-2 mb-6 max-w-2xl text-body-md text-muted-foreground">
				Những khoản tiền về mà hệ thống không tự xác nhận đơn được: chuyển thiếu, chuyển dư, về muộn khi đã hết ghế, về đơn đã huỷ
				hoặc không ghi mã đơn. Xử lý xong thì bấm "Đã xử lý" kèm ghi chú.
			</p>
			{!list.data ? (
				<div className="flex flex-col gap-4">
					<Skeleton className="h-48 w-full" />
					<Skeleton className="h-48 w-full" />
				</div>
			) : !list.data.length ? (
				<EmptyState icon={<CheckCircle2 className="size-8 text-success" />} title="Không có khoản nào cần xử lý">
					Mọi khoản tiền về đều đã khớp đúng đơn.
				</EmptyState>
			) : (
				<div className="grid gap-4 xl:grid-cols-2">
					{list.data.map((issue) => (
						<IssueCard
							key={issue.order ? `o${issue.order.id}` : `p${issue.payments[0]?.id}`}
							issue={issue}
							onResolve={setResolving}
							onAssign={setAssigning}
							onChanged={done}
						/>
					))}
				</div>
			)}
			<ResolveDialog key={resolving?.path ?? "none"} target={resolving} onClose={() => setResolving(null)} onDone={done} />
			<AssignDialog key={assigning ?? "none"} paymentId={assigning} onClose={() => setAssigning(null)} onDone={done} />
		</>
	);
}
