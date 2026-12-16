import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import * as m from "motion/react-m";
import { Check, Copy, Download, Search, TimerOff } from "lucide-react";
import { toast } from "sonner";
import { formatVnd } from "@shared/format";
import type { OrderView } from "@shared/types";
import { Stepper } from "@/components/stepper";
import { saveTicketImage, TicketCard } from "@/components/ticket-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, Skeleton, Spinner } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { useNow } from "@/hooks/use-now";
import { api, errorMessage } from "@/lib/api";
import { orderPhone, rememberOrderPhone } from "@/lib/booking";
import { cn, copyText, haptic, prefersReducedMotion } from "@/lib/utils";

function CopyRow({ label, value, display }: { label: string; value: string; display?: string }) {
	const [done, setDone] = useState(false);
	return (
		<div className="flex items-center justify-between gap-3 py-2">
			<span className="text-body-sm text-muted-foreground">{label}</span>
			<button
				type="button"
				onClick={async () => {
					if (await copyText(value)) {
						setDone(true);
						haptic(10);
						setTimeout(() => setDone(false), 1500);
					}
				}}
				className="flex items-center gap-2 rounded-md px-2 py-1 text-label-lg tabular-nums hover:bg-muted"
			>
				{display ?? value}
				{done ? <Check className="size-4 text-success" /> : <Copy className="size-4 text-muted-foreground" />}
			</button>
		</div>
	);
}

/** Vòng đếm ngược thời gian giữ chỗ. */
function CountdownRing({ msLeft, totalMs }: { msLeft: number; totalMs: number }) {
	const r = 20;
	const c = 2 * Math.PI * r;
	const pct = Math.max(0, Math.min(1, msLeft / totalMs));
	const mm = Math.floor(msLeft / 60000);
	const ss = Math.floor((msLeft % 60000) / 1000);
	const urgent = msLeft < 120_000;
	return (
		<div className="flex items-center gap-2">
			<svg width="48" height="48" viewBox="0 0 48 48" className="-rotate-90">
				<circle cx="24" cy="24" r={r} fill="none" strokeWidth="4" className="stroke-primary-light" />
				<circle
					cx="24"
					cy="24"
					r={r}
					fill="none"
					strokeWidth="4"
					strokeLinecap="round"
					strokeDasharray={c}
					strokeDashoffset={c * (1 - pct)}
					className={cn("transition-[stroke-dashoffset] duration-1000 ease-linear", urgent ? "stroke-warning" : "stroke-primary")}
				/>
			</svg>
			<div>
				<p className="text-label-sm text-muted-foreground">Giữ chỗ</p>
				<p className={cn("text-headline-md tabular-nums", urgent ? "text-warning-dark" : "text-foreground")}>
					{String(mm).padStart(2, "0")}:{String(ss).padStart(2, "0")}
				</p>
			</div>
		</div>
	);
}

async function celebrate() {
	haptic([30, 50, 30]);
	if (prefersReducedMotion()) return;
	const confetti = (await import("canvas-confetti")).default;
	const colors = ["#be123c", "#fecdd3", "#fff1f2", "#16a34a"];
	confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 }, colors, disableForReducedMotion: true });
	setTimeout(() => confetti({ particleCount: 60, spread: 100, origin: { y: 0.5 }, colors, disableForReducedMotion: true }), 250);
}

function PhoneGate({ code, onPhone }: { code: string; onPhone: (p: string) => void }) {
	const [phone, setPhone] = useState("");
	return (
		<Card className="mx-auto mt-8 flex max-w-md flex-col gap-4 p-6">
			<h1 className="text-headline-md">Đơn #{code}</h1>
			<p className="text-body-md text-muted-foreground">Nhập số điện thoại đặt vé để xem đơn.</p>
			<form
				className="flex flex-col gap-3"
				onSubmit={(e) => {
					e.preventDefault();
					onPhone(phone);
				}}
			>
				<Field label="Số điện thoại">
					<Input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="09xx xxx xxx" />
				</Field>
				<Button type="submit">Xem đơn</Button>
			</form>
		</Card>
	);
}

export default function PayPage() {
	const { code = "" } = useParams();
	const [phone, setPhone] = useState<string | null>(() => orderPhone(code));
	const [order, setOrder] = useState<OrderView | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);
	const prevStatus = useRef<string | null>(null);
	const ticketRef = useRef<HTMLDivElement>(null);
	const now = useNow(1000);

	// Biết đã nhận tiền càng sớm càng tốt khi còn chờ thanh toán:
	// - WebSocket: máy chủ báo ngay lúc webhook payOS/ngân hàng tới;
	// - quay lại tab (vừa chuyển khoản xong trong app ngân hàng): hỏi lại ngay;
	// - dự phòng: vẫn hỏi định kỳ (3 giây khi WebSocket không chạy, 10 giây khi đang chạy).
	useEffect(() => {
		if (!phone) return;
		let stop = false;
		let timer: ReturnType<typeof setTimeout>;
		let inFlight = false;
		let again = false;
		let pending = true;
		let ws: WebSocket | null = null;
		let wsTimer: ReturnType<typeof setTimeout>;
		let ping: ReturnType<typeof setInterval>;
		let wsRetry = 0;

		const closeWs = () => {
			clearTimeout(wsTimer);
			clearInterval(ping);
			const w = ws;
			ws = null;
			w?.close();
		};
		const connectWs = () => {
			if (stop || !pending || ws || !("WebSocket" in window)) return;
			const proto = location.protocol === "https:" ? "wss" : "ws";
			const w = new WebSocket(`${proto}://${location.host}/api/orders/${encodeURIComponent(code.toUpperCase())}/ws`);
			ws = w;
			w.onopen = () => {
				wsRetry = 0;
				ping = setInterval(() => w.readyState === 1 && w.send("ping"), 25_000);
				tick(); // có thể đã trả tiền trong lúc đang nối
			};
			w.onmessage = (e) => {
				if (e.data !== "pong") tick();
			};
			w.onclose = () => {
				clearInterval(ping);
				if (ws !== w) return;
				ws = null;
				if (!stop && pending) wsTimer = setTimeout(connectWs, Math.min(15_000, 1000 * 2 ** wsRetry++));
			};
		};

		const tick = async () => {
			if (stop) return;
			if (inFlight) {
				again = true;
				return;
			}
			inFlight = true;
			clearTimeout(timer);
			try {
				const o = await api<OrderView>("/orders/lookup", { body: { phone, code }, retry: true });
				if (stop) return;
				setOrder(o);
				setError(null);
				if (prevStatus.current && prevStatus.current !== "paid" && o.status === "paid") celebrate();
				prevStatus.current = o.status;
				// Hết hạn chưa lâu vẫn theo dõi tiếp: tiền chuyển sát giờ có thể về muộn vài phút
				const lateWindow = o.status === "expired" && Date.now() - new Date(o.holdExpiresAt).getTime() < 2 * 3600_000;
				pending = o.status === "pending" || lateWindow;
				if (pending) {
					connectWs();
					const live = ws?.readyState === 1;
					// Kênh WebSocket báo ngay khi tiền về, nên hỏi lại thưa (30 giây) chỉ để dự phòng; chưa nối được thì 5 giây.
					// Mỗi lần hỏi là một lượt Worker, giữ thưa để ở trong gói miễn phí.
					timer = setTimeout(tick, document.visibilityState !== "visible" || lateWindow || live ? 30_000 : 5000);
				} else closeWs();
			} catch (err) {
				if (stop) return;
				setError(errorMessage(err));
				timer = setTimeout(tick, 5000);
			} finally {
				inFlight = false;
				if (again && !stop) {
					again = false;
					if (pending) tick();
				}
			}
		};

		const onVisible = () => {
			if (document.visibilityState === "visible" && pending) tick();
		};
		document.addEventListener("visibilitychange", onVisible);
		window.addEventListener("focus", onVisible);
		tick();
		return () => {
			stop = true;
			clearTimeout(timer);
			closeWs();
			document.removeEventListener("visibilitychange", onVisible);
			window.removeEventListener("focus", onVisible);
		};
	}, [phone, code]);

	if (!phone)
		return (
			<PhoneGate
				code={code}
				onPhone={(p) => {
					rememberOrderPhone(code, p);
					setPhone(p);
				}}
			/>
		);

	if (!order)
		return (
			<div className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-6">
				{error ? (
					<Card className="p-6 text-center">
						<p className="text-body-md text-primary">{error}</p>
						<Button variant="outline" className="mt-4" onClick={() => setPhone(null)}>
							Nhập lại số điện thoại
						</Button>
					</Card>
				) : (
					<>
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-96 w-full" />
					</>
				)}
			</div>
		);

	const msLeft = Math.max(0, new Date(order.holdExpiresAt).getTime() - now);
	const status = order.status === "pending" && msLeft === 0 ? "expired" : order.status;

	return (
		<div className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-6">
			<Stepper current={3} />

			{status === "pending" && (
				<Card className="flex flex-col gap-4 p-4 md:p-6">
					<div className="flex items-center justify-between">
						<div>
							<p className="text-label-sm text-muted-foreground">Đơn #{order.code}</p>
							<p className="flex items-center gap-2 text-label-lg">
								<Spinner className="size-4 text-primary" /> Đang chờ thanh toán…
							</p>
						</div>
						<CountdownRing msLeft={msLeft} totalMs={10 * 60_000} />
					</div>

					{order.payment.preparing ? (
						<div className="mx-auto flex aspect-square w-full max-w-72 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-muted/50 p-6 text-center">
							<Spinner className="size-8 text-primary" />
							<p className="text-label-lg">Đang tạo mã QR…</p>
							<p className="text-body-sm text-muted-foreground">Mạng hơi chậm, trang tự thử lại. Bạn chờ vài giây nhé.</p>
						</div>
					) : order.payment.qrUrl ? (
						<m.div
							initial={{ opacity: 0, scale: 0.96 }}
							animate={{ opacity: 1, scale: 1 }}
							transition={{ duration: 0.25, ease: [0.2, 0, 0, 1] }}
							className="mx-auto w-full max-w-72 overflow-hidden rounded-lg border border-border bg-white p-2"
						>
							<img src={order.payment.qrUrl} alt={`Mã VietQR thanh toán đơn ${order.code}`} className="w-full" />
						</m.div>
					) : (
						<div className="rounded-md bg-warning-soft p-4 text-body-md text-warning-dark">
							Chưa cấu hình tài khoản nhận tiền nên chưa có mã QR. Vui lòng liên hệ hỗ trợ và gửi mã đơn{" "}
							<b>{order.code}</b> để được hướng dẫn thanh toán.
						</div>
					)}

					{!order.payment.preparing && (
					<div className="divide-y divide-hairline rounded-md border border-border px-3">
						{order.payment.accountNo && (
							<>
								<div className="flex items-center justify-between py-2">
									<span className="text-body-sm text-muted-foreground">Ngân hàng</span>
									<span className="text-label-lg">{order.payment.bankName}</span>
								</div>
								<CopyRow label="Số tài khoản" value={order.payment.accountNo} />
								<div className="flex items-center justify-between py-2">
									<span className="text-body-sm text-muted-foreground">Chủ tài khoản</span>
									<span className="text-label-lg">{order.payment.accountName}</span>
								</div>
							</>
						)}
						<CopyRow label="Số tiền" value={String(order.totalAmount)} display={formatVnd(order.totalAmount)} />
						<CopyRow label="Nội dung CK" value={order.payment.content} />
					</div>
					)}
					{!order.payment.preparing && (
						<p className="text-center text-body-sm text-muted-foreground">
							Giữ đúng nội dung <b className="text-foreground">{order.payment.content}</b> để hệ thống tự xác nhận
						</p>
					)}
					<p className="rounded-md bg-muted px-3 py-2 text-body-sm text-muted-foreground">
						Đã chuyển khoản mà mạng chập chờn? <b className="text-foreground">Đừng chuyển lại.</b> Ghi nhớ mã đơn{" "}
						<b className="text-foreground">{order.code}</b>, trang tự cập nhật khi có mạng, hoặc mở mục Tra cứu vé bằng mã đơn và số điện thoại.
					</p>
					{order.payment.qrUrl && (
						<a href={order.payment.qrUrl} download={`vietqr-${order.code}.png`} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline" })}>
							<Download /> Tải mã QR
						</a>
					)}
				</Card>
			)}

			{status === "paid" && (
				<div className="flex flex-col gap-4">
					<m.div
						initial={{ opacity: 0, y: 8 }}
						animate={{ opacity: 1, y: 0 }}
						className="flex flex-col items-center gap-2 text-center"
					>
						<m.span
							initial={{ scale: 0.4, opacity: 0 }}
							animate={{ scale: 1, opacity: 1 }}
							transition={{ type: "spring", stiffness: 300, damping: 18 }}
							className="flex size-16 items-center justify-center rounded-full bg-success-soft text-success"
						>
							<Check className="size-9" strokeWidth={3} />
						</m.span>
						<h1 className="text-headline-lg">Thanh toán thành công!</h1>
						<p className="text-body-md text-muted-foreground">Lưu ảnh vé hoặc tra cứu lại bằng số điện thoại bất cứ lúc nào.</p>
					</m.div>
					<m.div
						initial={{ rotateY: 90, opacity: 0 }}
						animate={{ rotateY: 0, opacity: 1 }}
						transition={{ duration: 0.5, delay: 0.15, ease: [0.2, 0, 0, 1] }}
						style={{ transformPerspective: 1000 }}
					>
						<TicketCard ref={ticketRef} order={order} />
					</m.div>
					<div className="grid gap-2 sm:grid-cols-2">
						<Button
							disabled={saving}
							onClick={async () => {
								if (!ticketRef.current) return;
								setSaving(true);
								try {
									await saveTicketImage(ticketRef.current, order.code);
								} catch {
									toast.error("Chưa lưu được ảnh, bạn chụp màn hình giúp nhé");
								} finally {
									setSaving(false);
								}
							}}
						>
							{saving ? <Spinner /> : <Download />} Lưu ảnh vé
						</Button>
						<Link to={`/tra-cuu?code=${order.code}`} className={buttonVariants({ variant: "outline" })}>
							<Search /> Tra cứu vé
						</Link>
					</div>
					<Link to="/" className="text-center text-label-md text-muted-foreground hover:text-primary">
						Về trang chủ
					</Link>
				</div>
			)}

			{(status === "expired" || status === "cancelled" || status === "refunded") && (
				<Card className="flex flex-col items-center gap-3 p-8 text-center">
					<span className="flex size-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
						<TimerOff className="size-7" />
					</span>
					<h1 className="text-headline-md">
						{status === "expired" ? "Hết thời gian giữ chỗ" : status === "cancelled" ? "Đơn đã huỷ" : "Đơn đã hoàn tiền"}
					</h1>
					<p className="text-body-md text-muted-foreground">
						{status === "expired"
							? `Mã QR đã hết hiệu lực. Nếu bạn đã chuyển khoản trước khi hết giờ, đừng chuyển lại: trang này tự cập nhật khi tiền về (thường vài phút). Quá 30 phút chưa thấy, liên hệ hỗ trợ kèm mã đơn ${order.code}.`
							: `Mã đơn ${order.code}. Liên hệ hỗ trợ nếu cần.`}
					</p>
					<Link to={`/book/${order.concertCode}`} className={cn(buttonVariants(), "w-full")}>
						Đặt lại
					</Link>
				</Card>
			)}
		</div>
	);
}
