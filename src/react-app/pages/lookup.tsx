import { useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { AlertCircle, Clock, Download, MessageCircle, Phone } from "lucide-react";
import { toast } from "sonner";
import { formatDateTime } from "@shared/format";
import { TITLES } from "@shared/seo";
import { CHANGE_KIND_LABEL, type ChangeKind, type ChangeRequestInput, type OrderView } from "@shared/types";
import { useSiteConfig } from "@/components/site-layout";
import { saveTicketImage, TicketCard } from "@/components/ticket-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { Card, Spinner } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { useNow } from "@/hooks/use-now";
import { usePageTitle } from "@/hooks/use-page-title";
import { api, errorMessage, RequestError } from "@/lib/api";
import { orderPhone, rememberOrderPhone, savedTickets, saveTicket, type SavedTicket } from "@/lib/booking";
import { cn } from "@/lib/utils";

const KIND_HINT: Record<ChangeKind, string> = {
	pickup: "Ví dụ: chiều đi đổi sang điểm đón Cầu Giấy",
	shift: "Ví dụ: chiều đi đổi sang ca chiều cùng ngày",
	cancel: "Ví dụ: mình bận không đi được, nhờ hoàn tiền vào tài khoản…",
	other: "Ghi rõ bạn cần hỗ trợ gì",
};

function ChangeRequestDialog({
	open,
	onOpenChange,
	order,
	phone,
	onSent,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	order: OrderView;
	phone: string;
	onSent: (o: OrderView) => void;
}) {
	const [kind, setKind] = useState<ChangeKind>(order.changeRequest?.kind ?? "pickup");
	const [message, setMessage] = useState(order.changeRequest?.message ?? "");
	const [error, setError] = useState<string | null>(null);
	const [sending, setSending] = useState(false);

	async function submit(e: React.FormEvent) {
		e.preventDefault();
		if (message.trim().length < 5) return setError("Ghi rõ bạn muốn đổi thế nào");
		setSending(true);
		setError(null);
		try {
			const body: ChangeRequestInput = { code: order.code, phone, kind, message: message.trim() };
			onSent(await api<OrderView>("/orders/change-request", { body }));
			toast.success("Đã gửi yêu cầu. Bên mình sẽ liên hệ lại sớm.");
			onOpenChange(false);
		} catch (err) {
			setError(errorMessage(err));
		} finally {
			setSending(false);
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange} title="Yêu cầu đổi vé">
			<form onSubmit={submit} className="flex flex-col gap-4">
				<p className="text-body-sm text-muted-foreground">
					Đổi được đến {formatDateTime(order.changeDeadline)}. Người phụ trách sẽ gọi hoặc nhắn Zalo cho bạn theo số {order.customerPhone}.
				</p>
				<fieldset className="grid grid-cols-2 gap-2">
					<legend className="mb-2 text-label-md">Bạn muốn</legend>
					{(Object.keys(CHANGE_KIND_LABEL) as ChangeKind[]).map((k) => (
						<label
							key={k}
							className={cn(
								"flex min-h-12 cursor-pointer items-center rounded-md border px-3 text-label-md transition-colors has-focus-visible:ring-2 has-focus-visible:ring-primary",
								kind === k ? "border-primary-light bg-primary-soft text-primary" : "border-border",
							)}
						>
							<input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
							{CHANGE_KIND_LABEL[k]}
						</label>
					))}
				</fieldset>
				<Field label="Chi tiết" error={error}>
					<Textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder={KIND_HINT[kind]} maxLength={500} />
				</Field>
				<Button type="submit" disabled={sending}>
					{sending ? <Spinner /> : order.changeRequest ? "Cập nhật yêu cầu" : "Gửi yêu cầu"}
				</Button>
			</form>
		</Dialog>
	);
}

export default function LookupPage() {
	usePageTitle(TITLES.lookup);
	const [params] = useSearchParams();
	const initialCode = params.get("code")?.toUpperCase() ?? "";
	const [code, setCode] = useState(initialCode);
	const [phone, setPhone] = useState(() => (initialCode ? (orderPhone(initialCode) ?? "") : ""));
	const [order, setOrder] = useState<OrderView | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [loading, setLoading] = useState(false);
	const ticketRef = useRef<HTMLDivElement>(null);
	const cfg = useSiteConfig();
	const [requestOpen, setRequestOpen] = useState(false);
	const [orderPhoneUsed, setOrderPhoneUsed] = useState("");
	const now = useNow(60_000);
	const [saved, setSaved] = useState<SavedTicket[]>(savedTickets);
	/** Thời điểm lưu, khi đang hiển thị bản lưu trên máy thay vì dữ liệu mới */
	const [offlineCopy, setOfflineCopy] = useState<string | null>(null);

	function showOrder(o: OrderView, usedPhone: string) {
		setOrder(o);
		setOrderPhoneUsed(usedPhone);
		setOfflineCopy(null);
		rememberOrderPhone(o.code, usedPhone);
		saveTicket(o, usedPhone);
		setSaved(savedTickets());
	}

	function showSaved(t: SavedTicket) {
		setOrder(t.order);
		setOrderPhoneUsed(t.phone);
		setOfflineCopy(t.savedAt);
		setError(null);
	}

	async function lookup(e?: React.FormEvent, input = { phone, code }) {
		e?.preventDefault();
		if (!input.phone.trim() || !input.code.trim()) return setError("Nhập số điện thoại và mã đơn");
		setLoading(true);
		setError(null);
		try {
			showOrder(await api<OrderView>("/orders/lookup", { body: input, retry: true }), input.phone);
		} catch (err) {
			// Mất mạng: dùng vé đã lưu trên máy nếu có
			const copy =
				err instanceof RequestError && err.status === 0
					? saved.find((t) => t.order.code === input.code.trim().toUpperCase() && t.phone.replace(/\D/g, "") === input.phone.replace(/\D/g, ""))
					: undefined;
			if (copy) return showSaved(copy);
			setOrder(null);
			setError(errorMessage(err).startsWith("Không tìm thấy") ? "Không tìm thấy đơn. Kiểm tra lại số điện thoại hoặc mã đơn." : errorMessage(err));
		} finally {
			setLoading(false);
		}
	}

	const supportHref = cfg.zaloUrl ?? (cfg.supportPhone ? `tel:${cfg.supportPhone}` : null);
	const changeable = order !== null && ["pending", "paid"].includes(order.status);
	const pastDeadline = order !== null && now > new Date(order.changeDeadline).getTime();
	const canRequest = changeable && !pastDeadline && !offlineCopy;

	return (
		<div className="mx-auto grid max-w-[1200px] gap-6 px-4 py-6 md:grid-cols-[400px_1fr] md:px-6 md:py-10">
			<div className="flex flex-col gap-4">
				<h1 className="text-headline-lg">Tra cứu vé</h1>
				<Card className="p-4 md:p-6">
					<form onSubmit={lookup} className="flex flex-col gap-4">
						<Field label="Số điện thoại">
							<Input type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="09xx xxx xxx" />
						</Field>
						<Field label="Mã đơn hoặc mã thanh toán">
							<Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="VATxxxxx" autoCapitalize="characters" />
						</Field>
						<Button type="submit" disabled={loading}>
							{loading ? <Spinner /> : "Tra cứu"}
						</Button>
					</form>
				</Card>
				{saved.length > 0 && (
					<section className="flex flex-col gap-2">
						<h2 className="text-label-md text-muted-foreground">Vé đã lưu trên máy này</h2>
						{saved.map((t) => (
							<button
								key={t.order.code}
								type="button"
								onClick={() => {
									setPhone(t.phone);
									setCode(t.order.code);
									showSaved(t);
									if (navigator.onLine) void lookup(undefined, { phone: t.phone, code: t.order.code });
								}}
								className={cn(
									"flex items-center justify-between gap-3 rounded-md border bg-background p-3 text-left transition-colors hover:border-primary-light",
									order?.code === t.order.code ? "border-primary-light bg-primary-soft" : "border-border",
								)}
							>
								<span className="min-w-0">
									<span className="block truncate text-label-lg">{t.order.concertName}</span>
									<span className="text-body-sm text-muted-foreground">
										{t.order.code} · {t.order.passengerCount} khách
									</span>
								</span>
								<StatusBadge status={t.order.status} />
							</button>
						))}
					</section>
				)}
				{error && (
					<div className="flex items-start gap-2 rounded-md bg-primary-soft p-4 text-body-md text-primary-dark animate-in fade-in-0" role="alert">
						<AlertCircle className="mt-0.5 size-5 shrink-0" /> {error}
					</div>
				)}
			</div>

			<div>
				{order ? (
					<div className="flex flex-col gap-4 animate-in fade-in-0 slide-in-from-bottom-2">
						{offlineCopy && (
							<p className="rounded-md bg-muted p-3 text-body-sm text-muted-foreground" role="status">
								{loading ? "Đang cập nhật… " : "Đang xem bản lưu trên máy "}(lưu lúc {formatDateTime(offlineCopy)}).
							</p>
						)}
						<TicketCard ref={ticketRef} order={order} />
						{order.status === "pending" && (
							<Link to={`/thanh-toan/${order.code}`} className={buttonVariants()}>
								Thanh toán ngay
							</Link>
						)}
						{order.paidAt && <p className="text-body-sm text-muted-foreground">Đã thanh toán lúc {formatDateTime(order.paidAt)}</p>}
						{order.changeRequest && (
							<div className="flex items-start gap-2 rounded-md bg-warning-soft p-4 text-body-md text-warning-dark" role="status">
								<Clock className="mt-0.5 size-5 shrink-0" />
								<span>
									Đang chờ xử lý yêu cầu: <b>{CHANGE_KIND_LABEL[order.changeRequest.kind]}</b> ({formatDateTime(order.changeRequest.createdAt)}). Bên mình sẽ liên hệ lại sớm.
								</span>
							</div>
						)}
						<div className="grid gap-2 sm:grid-cols-3">
							{order.status === "paid" && (
								<Button
									variant="outline"
									onClick={() => ticketRef.current && saveTicketImage(ticketRef.current, order.code).catch(() => toast.error("Chưa lưu được ảnh"))}
								>
									<Download /> Lưu ảnh vé
								</Button>
							)}
							{canRequest ? (
								<Button variant="outline" onClick={() => setRequestOpen(true)}>
									<MessageCircle /> {order.changeRequest ? "Sửa yêu cầu đổi vé" : "Yêu cầu đổi vé"}
								</Button>
							) : (
								supportHref && (
									<a href={supportHref} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline" })}>
										<MessageCircle /> Nhắn hỗ trợ
									</a>
								)
							)}
							{cfg.supportPhone && (
								<a href={`tel:${cfg.supportPhone}`} className={buttonVariants({ variant: "outline" })}>
									<Phone /> Liên hệ hỗ trợ
								</a>
							)}
						</div>
						{changeable && pastDeadline && (
							<p className="text-body-sm text-muted-foreground">Đã quá hạn đổi vé ({formatDateTime(order.changeDeadline)}). Cần hỗ trợ, vui lòng nhắn cho bên mình.</p>
						)}
						{requestOpen && (
							<ChangeRequestDialog open={requestOpen} onOpenChange={setRequestOpen} order={order} phone={orderPhoneUsed} onSent={(o) => showOrder(o, orderPhoneUsed)} />
						)}
					</div>
				) : (
					<div className="hidden h-full min-h-60 items-center justify-center rounded-lg border border-dashed border-border text-body-md text-muted-foreground md:flex">
						Kết quả tra cứu hiện ở đây
					</div>
				)}
			</div>
		</div>
	);
}
