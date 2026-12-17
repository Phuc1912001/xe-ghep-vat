import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { CheckCircle2, Phone, QrCode, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { formatTime } from "@shared/format";
import { DIRECTION_LABEL, type DriverRunView, type LiveMessage } from "@shared/types";
import { useTicker } from "@/components/number-ticker";
import { Button } from "@/components/ui/button";
import { Card, Skeleton, Spinner } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api, errorMessage, RequestError } from "@/lib/api";
import { cn, haptic } from "@/lib/utils";

function ProgressRing({ done, total }: { done: number; total: number }) {
	const shown = useTicker(done);
	const r = 52;
	const c = 2 * Math.PI * r;
	const pct = total ? done / total : 0;
	const full = total > 0 && done >= total;
	return (
		<div className="relative flex size-36 items-center justify-center">
			<svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90">
				<circle cx="60" cy="60" r={r} fill="none" strokeWidth="10" className={full ? "stroke-success-soft" : "stroke-primary-light"} />
				<circle
					cx="60"
					cy="60"
					r={r}
					fill="none"
					strokeWidth="10"
					strokeLinecap="round"
					strokeDasharray={c}
					strokeDashoffset={c * (1 - pct)}
					className={cn("transition-[stroke-dashoffset,stroke] duration-500 ease-out", full ? "stroke-success" : "stroke-primary")}
				/>
			</svg>
			<div className="text-center">
				<p className={cn("text-display-sm tabular-nums", full ? "text-success" : "text-foreground")}>
					{shown}/{total}
				</p>
				<p className="text-label-sm text-muted-foreground">{Math.round(pct * 100)}%</p>
			</div>
		</div>
	);
}

function PinGate({ code, onDone }: { code: string; onDone: () => void }) {
	const [pin, setPin] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [sending, setSending] = useState(false);
	return (
		<div className="flex min-h-dvh items-center justify-center bg-primary-soft/50 p-4">
			<Card className="flex w-full max-w-sm flex-col gap-4 p-6">
				<h1 className="text-headline-md">Nhập mã PIN phụ xe</h1>
				<p className="text-body-sm text-muted-foreground">Xe {code}. Mã PIN do admin gửi.</p>
				<form
					className="flex flex-col gap-3"
					onSubmit={async (e) => {
						e.preventDefault();
						setSending(true);
						setError(null);
						try {
							await api("/driver/login", { body: { code, pin } });
							onDone();
						} catch (err) {
							setError(errorMessage(err));
						} finally {
							setSending(false);
						}
					}}
				>
					<Input
						type="password"
						inputMode="numeric"
						autoComplete="one-time-code"
						maxLength={8}
						value={pin}
						onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
						className="h-14 text-center text-headline-lg tracking-[0.5em]"
						autoFocus
					/>
					{error && <p className="text-body-sm text-primary">{error}</p>}
					<Button type="submit" disabled={sending || pin.length < 4}>
						{sending ? <Spinner /> : "Xác nhận"}
					</Button>
				</form>
			</Card>
		</div>
	);
}

/** Kết nối WebSocket tới VehicleLive; tự nối lại khi mất mạng. */
function useLive(enabled: boolean, onMessage: (msg: LiveMessage) => void) {
	useEffect(() => {
		if (!enabled) return;
		let ws: WebSocket | null = null;
		let retry = 0;
		let closed = false;
		let timer: ReturnType<typeof setTimeout>;
		let ping: ReturnType<typeof setInterval>;
		const connect = () => {
			const proto = location.protocol === "https:" ? "wss" : "ws";
			ws = new WebSocket(`${proto}://${location.host}/api/driver/ws`);
			ws.onopen = () => {
				retry = 0;
				ping = setInterval(() => ws?.readyState === 1 && ws.send("ping"), 25_000);
			};
			ws.onmessage = (e) => {
				if (e.data === "pong") return;
				try {
					onMessage(JSON.parse(e.data) as LiveMessage);
				} catch {
					// bỏ qua
				}
			};
			ws.onclose = () => {
				clearInterval(ping);
				if (closed) return;
				timer = setTimeout(connect, Math.min(15_000, 1000 * 2 ** retry++));
			};
		};
		connect();
		return () => {
			closed = true;
			clearTimeout(timer);
			clearInterval(ping);
			ws?.close();
		};
	}, [enabled, onMessage]);
}

export default function DriverPage() {
	const { code = "" } = useParams();
	const [view, setView] = useState<DriverRunView | null>(null);
	const [needPin, setNeedPin] = useState(false);
	const [tab, setTab] = useState<"todo" | "done">("todo");
	const [qrOpen, setQrOpen] = useState(false);
	const [busy, setBusy] = useState<number | null>(null);

	const load = useCallback(async () => {
		try {
			const v = await api<DriverRunView>("/driver/run");
			if (v.code !== code.toUpperCase()) return setNeedPin(true);
			setView(v);
			setNeedPin(false);
		} catch (err) {
			if (err instanceof RequestError && err.status === 401) setNeedPin(true);
			else toast.error(errorMessage(err));
		}
	}, [code]);

	useEffect(() => {
		load();
		const t = setInterval(() => document.visibilityState === "visible" && load(), 60_000);
		return () => clearInterval(t);
	}, [load]);

	const onMessage = useCallback(
		(msg: LiveMessage) => {
			if (msg.type === "refresh") return void load();
			setView((v) => {
				if (!v) return v;
				const p = v.passengers.find((x) => x.orderId === msg.orderId);
				if (!p || p.checkedInAt) return v;
				haptic(20);
				toast.success(`${p.maskedName} vừa điểm danh (${p.passengerCount} khách)`);
				return { ...v, passengers: v.passengers.map((x) => (x.orderId === msg.orderId ? { ...x, checkedInAt: msg.checkedInAt } : x)) };
			});
		},
		[load],
	);
	useLive(Boolean(view), onMessage);

	if (needPin) return <PinGate code={code.toUpperCase()} onDone={load} />;
	if (!view)
		return (
			<div className="mx-auto flex max-w-md flex-col gap-4 p-4">
				<Skeleton className="h-16 w-full" />
				<Skeleton className="h-40 w-full" />
				<Skeleton className="h-64 w-full" />
			</div>
		);

	const total = view.passengers.reduce((s, p) => s + p.passengerCount, 0);
	const done = view.passengers.filter((p) => p.checkedInAt).reduce((s, p) => s + p.passengerCount, 0);
	const todo = view.passengers.filter((p) => !p.checkedInAt);
	const doneList = view.passengers
		.filter((p) => p.checkedInAt)
		.sort((a, b) => b.checkedInAt!.localeCompare(a.checkedInAt!));
	const checkinUrl = `${location.origin}/dd/${view.code}`;

	async function staffCheckIn(orderId: number) {
		setBusy(orderId);
		try {
			await api("/driver/checkin", { body: { orderId } });
			haptic(20);
			setView((v) =>
				v ? { ...v, passengers: v.passengers.map((x) => (x.orderId === orderId ? { ...x, checkedInAt: new Date().toISOString() } : x)) } : v,
			);
		} catch (err) {
			toast.error(errorMessage(err));
		} finally {
			setBusy(null);
		}
	}

	return (
		<div className="flex min-h-dvh flex-col bg-background pb-24">
			<header className={cn("px-4 py-3 text-primary-foreground transition-colors duration-500", done >= total && total > 0 ? "bg-success" : "bg-primary")}>
				<p className="text-headline-md">Xe {view.plate}</p>
				<p className="text-body-sm opacity-90">
					{DIRECTION_LABEL[view.direction]} {formatTime(view.departAt)} · {view.pickupNames.join(", ") || "chưa xếp khách"}
				</p>
			</header>
			<main className="mx-auto flex w-full max-w-md flex-col gap-4 p-4">
				<section className="flex items-center gap-4">
					<ProgressRing done={done} total={total} />
					<p className="text-body-md text-muted-foreground">
						<span className="text-headline-md text-foreground tabular-nums">
							{done}/{total}
						</span>
						<br />
						khách đã điểm danh lên xe
					</p>
				</section>

				<div className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1">
					{(
						[
							["todo", `Chưa điểm danh (${todo.length})`],
							["done", `Đã điểm danh (${doneList.length})`],
						] as const
					).map(([k, label]) => (
						<button
							key={k}
							type="button"
							onClick={() => setTab(k)}
							className={cn("h-10 rounded-sm text-label-md transition-colors", tab === k ? "bg-background shadow-card" : "text-muted-foreground")}
						>
							{label}
						</button>
					))}
				</div>

				<ul className="flex flex-col gap-2">
					<AnimatePresence initial={false}>
						{(tab === "todo" ? todo : doneList).map((p) => (
							<m.li
								key={p.orderId}
								layout
								initial={{ opacity: 0, x: 24 }}
								animate={{ opacity: 1, x: 0 }}
								exit={{ opacity: 0, x: -24 }}
								transition={{ duration: 0.2 }}
								className="flex items-center gap-3 rounded-md border border-border p-3"
							>
								<div className="min-w-0 flex-1">
									<p className="text-label-lg">
										{p.maskedName} · {p.passengerCount} khách
									</p>
									<p className="text-body-sm text-muted-foreground">
										{p.checkedInAt ? `Đã điểm danh lúc ${formatTime(p.checkedInAt)}` : p.pickupName}
									</p>
								</div>
								{p.checkedInAt ? (
									<CheckCircle2 className="size-6 text-success" />
								) : (
									<>
										<a
											href={`tel:${p.phone}`}
											aria-label="Gọi khách"
											className="flex size-11 items-center justify-center rounded-full bg-primary-soft text-primary"
										>
											<Phone className="size-5" />
										</a>
										<Button size="sm" variant="secondary" disabled={busy === p.orderId} onClick={() => staffCheckIn(p.orderId)}>
											{busy === p.orderId ? <Spinner /> : "Điểm danh hộ"}
										</Button>
									</>
								)}
							</m.li>
						))}
					</AnimatePresence>
					{tab === "todo" && !todo.length && total > 0 && (
						<li className="rounded-md bg-success-soft p-4 text-center text-label-lg text-success-dark">Đủ người rồi, xe chạy được!</li>
					)}
					{!total && <li className="p-4 text-center text-body-md text-muted-foreground">Admin chưa xếp khách vào xe này.</li>}
				</ul>
			</main>

			<div className="fixed inset-x-0 bottom-0 border-t border-hairline bg-background p-4">
				<Button className="mx-auto flex w-full max-w-md" size="lg" onClick={() => setQrOpen(true)}>
					<QrCode /> Hiện mã QR điểm danh
				</Button>
			</div>

			{qrOpen && (
				<div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-background p-6 animate-in fade-in-0">
					<button
						type="button"
						aria-label="Đóng"
						onClick={() => setQrOpen(false)}
						className="absolute top-4 right-4 flex size-12 items-center justify-center rounded-full bg-muted"
					>
						<X className="size-6" />
					</button>
					<p className="text-display-sm">{view.plate}</p>
					<p className="text-body-md text-muted-foreground">
						{DIRECTION_LABEL[view.direction]} {formatTime(view.departAt)}
					</p>
					<QRCodeSVG value={checkinUrl} size={Math.min(320, window.innerWidth - 64)} />
					<p className="max-w-full text-center text-label-lg tracking-wide break-all text-primary">{checkinUrl.replace(/^https?:\/\//, "")}</p>
					<p className="max-w-xs text-center text-body-md text-muted-foreground">Khách quét mã bằng camera điện thoại để tự điểm danh</p>
				</div>
			)}
		</div>
	);
}
