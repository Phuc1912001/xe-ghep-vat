import { useState } from "react";
import { useParams } from "react-router";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { BadgeCheck, Bus, Clock, Phone, SearchX } from "lucide-react";
import { formatPhone } from "@shared/phone";
import { formatTime, formatWeekdayDate } from "@shared/format";
import { DIRECTION_LABEL, SHIFT_LABEL, type CheckInResult, type CheckInRunInfo } from "@shared/types";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, Skeleton, Spinner } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useApi } from "@/hooks/use-api";
import { api, errorMessage } from "@/lib/api";
import { haptic } from "@/lib/utils";

const PHONE_KEY = "xgv_checkin_phone";

/** Dấu tích vẽ dần (chỉ dùng transform/opacity + stroke). */
function AnimatedCheck() {
	return (
		<m.svg width="72" height="72" viewBox="0 0 72 72" initial="hidden" animate="show">
			<m.circle
				cx="36"
				cy="36"
				r="32"
				className="fill-success"
				variants={{ hidden: { scale: 0.5, opacity: 0 }, show: { scale: 1, opacity: 1 } }}
				transition={{ type: "spring", stiffness: 260, damping: 18 }}
				style={{ originX: "50%", originY: "50%" }}
			/>
			<m.path
				d="M22 37 L32 47 L51 27"
				fill="none"
				stroke="white"
				strokeWidth="6"
				strokeLinecap="round"
				strokeLinejoin="round"
				variants={{ hidden: { pathLength: 0 }, show: { pathLength: 1 } }}
				transition={{ duration: 0.35, delay: 0.15, ease: "easeOut" }}
			/>
		</m.svg>
	);
}

function ResultCard({ result, info, onRetry }: { result: CheckInResult; info: CheckInRunInfo; onRetry: () => void }) {
	switch (result.result) {
		case "success":
			return (
				<div className="flex flex-col items-center gap-2 rounded-lg bg-success-soft p-6 text-center">
					<AnimatedCheck />
					<p className="text-headline-md text-success-dark">Điểm danh thành công!</p>
					<p className="text-body-md">
						{result.maskedName} · {result.passengerCount} khách · {formatTime(result.checkedInAt)}
					</p>
				</div>
			);
		case "already":
			return (
				<div className="flex flex-col items-center gap-2 rounded-lg bg-success-soft p-6 text-center">
					<BadgeCheck className="size-12 text-success" />
					<p className="text-headline-sm text-success-dark">Bạn đã điểm danh lúc {formatTime(result.checkedInAt)}</p>
					<p className="text-body-md text-muted-foreground">
						{result.maskedName} · {result.passengerCount} khách. Chúc bạn có một buổi concert thật vui!
					</p>
				</div>
			);
		case "wrong_vehicle":
			return (
				<div className="flex flex-col items-center gap-3 rounded-lg border-2 border-primary bg-primary-soft p-6 text-center">
					<Bus className="size-10 text-primary" />
					<p className="text-body-md">Bạn thuộc xe</p>
					<p className="text-display-sm tracking-wide text-primary-dark">{result.plate}</p>
					{result.pickupName && <p className="text-body-md text-muted-foreground">Điểm đón: {result.pickupName}</p>}
					{info.staffPhone && (
						<a href={`tel:${info.staffPhone}`} className="text-label-lg text-primary">
							Gọi phụ xe
						</a>
					)}
				</div>
			);
		case "not_found":
			return (
				<div className="flex flex-col items-center gap-3 rounded-lg bg-muted p-6 text-center">
					<SearchX className="size-10 text-muted-foreground" />
					<p className="text-headline-sm">Không tìm thấy vé với số này trên chuyến này</p>
					<p className="text-body-sm text-muted-foreground">Nhập số điện thoại của người đặt vé. Đơn chưa thanh toán không điểm danh được.</p>
					<div className="flex gap-2">
						<Button variant="outline" onClick={onRetry}>
							Thử lại
						</Button>
						{info.staffPhone && (
							<a href={`tel:${info.staffPhone}`} className="inline-flex h-12 items-center gap-2 rounded-md bg-primary px-6 text-label-lg text-primary-foreground">
								<Phone className="size-5" /> Gọi phụ xe
							</a>
						)}
					</div>
				</div>
			);
		case "closed":
			return (
				<div className="flex flex-col items-center gap-2 rounded-lg bg-warning-soft p-6 text-center text-warning-dark">
					<Clock className="size-10" />
					<p className="text-headline-sm">Điểm danh mở từ {formatTime(result.opensAt)}</p>
				</div>
			);
		case "rate_limited":
			return (
				<div className="rounded-lg bg-warning-soft p-6 text-center text-body-md text-warning-dark">
					Bạn thử quá nhiều lần. Đợi 1 phút rồi thử lại, hoặc nhờ phụ xe điểm danh hộ.
				</div>
			);
	}
}

export default function CheckInPage() {
	const { code = "" } = useParams();
	const info = useApi<CheckInRunInfo>(`/checkin/${code}`);
	const [phone, setPhone] = useState(() => localStorage.getItem(PHONE_KEY) ?? "");
	const [result, setResult] = useState<CheckInResult | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [sending, setSending] = useState(false);

	async function submit(e: React.FormEvent) {
		e.preventDefault();
		if (phone.replace(/\D/g, "").length < 9) return setError("Nhập số điện thoại đặt vé");
		setSending(true);
		setError(null);
		try {
			const r = await api<CheckInResult>(`/checkin/${code}`, { body: { phone } });
			setResult(r);
			if (r.result === "success" || r.result === "already") {
				haptic(r.result === "success" ? [40, 60, 40] : 20);
				try {
					localStorage.setItem(PHONE_KEY, phone);
				} catch {
					// bỏ qua
				}
			} else if (r.result === "wrong_vehicle" || r.result === "not_found") haptic([80, 40, 80]);
		} catch (err) {
			setError(errorMessage(err));
		} finally {
			setSending(false);
		}
	}

	const i = info.data;
	return (
		<div className="flex min-h-dvh flex-col bg-primary-soft/50">
			<header className="flex h-14 items-center justify-between border-b border-hairline bg-background px-4">
				<span className="flex items-center gap-2 text-label-lg text-primary">
					<Bus className="size-5" /> Xe Ghép VAT · Điểm danh
				</span>
				{i && <span className="text-label-sm text-muted-foreground">Mở từ {formatTime(i.opensAt)}</span>}
			</header>
			<main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-4">
				{info.loading ? (
					<>
						<Skeleton className="h-28 w-full" />
						<Skeleton className="h-40 w-full" />
					</>
				) : !i ? (
					<EmptyState title="Không tìm thấy xe">Kiểm tra lại mã QR trên xe.</EmptyState>
				) : (
					<>
						<Card className="flex flex-col gap-1 p-4">
							<p className="text-headline-md">
								Xe {i.plate} · {i.seatType} chỗ
							</p>
							<p className="text-body-sm text-muted-foreground">
								{DIRECTION_LABEL[i.direction]} · {formatWeekdayDate(i.departAt)} · {SHIFT_LABEL[i.shift]} {formatTime(i.departAt)}
							</p>
							{i.pickupNames.length > 0 && (
								<p className="text-body-sm text-muted-foreground">
									{i.direction === "outbound" ? "Điểm đón" : "Điểm trả"}: {i.pickupNames.join(", ")}
								</p>
							)}
						</Card>

						{i.state === "upcoming" ? (
							<ResultCard result={{ result: "closed", opensAt: i.opensAt }} info={i} onRetry={() => setResult(null)} />
						) : i.state === "closed" ? (
							<div className="rounded-lg bg-muted p-6 text-center text-body-md text-muted-foreground">Xe đã chạy, điểm danh đã đóng.</div>
						) : (
							<Card className="p-4">
								<form onSubmit={submit} className="flex flex-col gap-3">
									<label className="text-label-md" htmlFor="phone">
										Nhập số điện thoại đặt vé
									</label>
									<Input
										id="phone"
										type="tel"
										inputMode="tel"
										autoComplete="tel"
										value={formatPhone(phone)}
										onChange={(e) => {
											setPhone(e.target.value.replace(/[^\d+]/g, ""));
											setResult(null);
										}}
										placeholder="09xx xxx xxx"
										className="h-14 text-center text-headline-md tracking-wider"
									/>
									<Button type="submit" size="lg" disabled={sending} className="text-headline-sm">
										{sending ? <Spinner /> : "Điểm danh"}
									</Button>
									{error && <p className="text-center text-body-sm text-primary">{error}</p>}
									<p className="text-center text-body-sm text-muted-foreground">Đơn nhiều khách: người đặt điểm danh một lần cho cả nhóm.</p>
								</form>
							</Card>
						)}

						<AnimatePresence mode="wait">
							{result && (
								<m.div
									key={result.result + ("checkedInAt" in result ? result.checkedInAt : "")}
									initial={{ opacity: 0, y: 12 }}
									animate={{ opacity: 1, y: 0 }}
									exit={{ opacity: 0, y: -8 }}
									transition={{ duration: 0.22 }}
								>
									<ResultCard result={result} info={i} onRetry={() => setResult(null)} />
								</m.div>
							)}
						</AnimatePresence>
					</>
				)}
			</main>
		</div>
	);
}
