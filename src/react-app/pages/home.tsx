import { lazy, Suspense, useMemo, useState } from "react";
import { Link } from "react-router";
import { ArrowLeftRight, Bus, ChevronDown, Map as MapIcon, MapPin, QrCode, Smartphone, UserCheck } from "lucide-react";
import { formatDuration, formatVnd } from "@shared/format";
import { PRICE_PER_LEG } from "@shared/pricing";
import type { ConcertSummary, PickupPointDto } from "@shared/types";
import { ConcertCard } from "@/components/concert-card";
import { Reveal } from "@/components/reveal";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { useApi } from "@/hooks/use-api";
import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";

const PickupMap = lazy(() => import("@/components/pickup-map"));

const FAQ = [
	{
		q: "Đặt cho nhiều người được không?",
		a: "Được. Bạn có thể đặt tối đa 20 khách trong một đơn và chỉ cần nhập thông tin của người đặt.",
	},
	{
		q: "Đổi vé thế nào?",
		a: "Vào mục Tra cứu vé hoặc bấm nút Hỗ trợ để gửi yêu cầu đổi ca xe hoặc điểm đón trước hạn đổi vé.",
	},
	{
		q: "Xe đón ở đâu?",
		a: "Xe đón tại các điểm cố định ở các quận Hà Nội. Biển số xe và tài xế được cập nhật trong mục Tra cứu vé trước ngày đi 1 ngày.",
	},
	{
		q: "Thanh toán xong bao lâu nhận vé?",
		a: "Chuyển khoản đúng nội dung, hệ thống tự xác nhận trong vài giây và hiện vé ngay. Bạn xem lại vé bất cứ lúc nào ở mục Tra cứu vé.",
	},
	{
		q: "Lên xe thế nào?",
		a: "Tới điểm đón, quét mã QR trên xe rồi nhập số điện thoại đặt vé để điểm danh. Đơn nhiều khách chỉ cần điểm danh một lần.",
	},
];

/** Đồng hồ đếm ngược tới concert gần nhất đang mở bán. */
function NextConcertCountdown({ concert }: { concert: ConcertSummary }) {
	const now = useNow(1000);
	const start = new Date(`${concert.startDate}T00:00:00+07:00`).getTime();
	const ms = Math.max(0, start - now);
	const d = Math.floor(ms / 86_400_000);
	const h = Math.floor((ms % 86_400_000) / 3_600_000);
	const m = Math.floor((ms % 3_600_000) / 60_000);
	const s = Math.floor((ms % 60_000) / 1000);
	return (
		<div className="flex flex-col gap-2 rounded-lg border border-primary-light bg-background p-4">
			<p className="text-label-md text-muted-foreground">
				Còn bao lâu tới <span className="text-foreground">{concert.name}</span>
			</p>
			<div className="grid grid-cols-4 gap-2 text-center">
				{[
					[d, "ngày"],
					[h, "giờ"],
					[m, "phút"],
					[s, "giây"],
				].map(([v, l]) => (
					<div key={l} className="rounded-md bg-primary-soft py-2">
						<p className="text-headline-lg text-primary tabular-nums">{String(v).padStart(2, "0")}</p>
						<p className="text-label-sm text-muted-foreground">{l}</p>
					</div>
				))}
			</div>
			<p className="text-label-sm text-muted-foreground tabular-nums">
				Hạn đặt xe còn {formatDuration(new Date(concert.bookingClosesAt).getTime() - now)}
			</p>
		</div>
	);
}

/** Chấm đỏ mận: điểm có cả đón chiều đi và trả chiều về; chấm xám: chỉ một chiều. */
function PointDot({ p }: { p: PickupPointDto }) {
	const both = p.allowPickup && p.allowDropoff;
	return (
		<span
			className={cn("size-2 shrink-0 rounded-full", both ? "bg-primary" : "bg-border")}
			title={both ? "Đón chiều đi và trả chiều về" : p.allowPickup ? "Chỉ đón chiều đi" : "Chỉ trả chiều về"}
		/>
	);
}

function PickupSection({ points }: { points: PickupPointDto[] | null }) {
	const districts = useMemo(() => [...new Set((points ?? []).map((p) => p.district))], [points]);
	const [active, setActive] = useState<string | null>(null);
	// null = đóng; "all" = mọi điểm (máy tính); tên quận = chỉ quận đó (điện thoại)
	const [mapFor, setMapFor] = useState<string | null>(null);
	const current = active ?? districts[0] ?? null;
	const inDistrict = (points ?? []).filter((p) => p.district === current);
	const byDistrict = (d: string) => (points ?? []).filter((p) => p.district === d);

	return (
		<section id="pickup" className="flex scroll-mt-20 flex-col gap-4 md:gap-6">
			<div className="flex items-end justify-between gap-4">
				<div className="flex flex-col gap-1">
					<h2 className="text-headline-md md:text-headline-lg">Điểm đón tại các quận</h2>
					<p className="flex items-center gap-1.5 text-body-sm text-muted-foreground">
						<span className="size-2 shrink-0 rounded-full bg-primary md:size-2.5" />
						<span className="md:hidden">Chấm đỏ mận có cả đón chiều đi &amp; trả chiều về</span>
						<span className="hidden md:inline">Điểm có chấm đỏ mận hỗ trợ cả đón chiều đi và trả chiều về</span>
					</p>
				</div>
				<Button variant="outline" className="hidden md:inline-flex" onClick={() => setMapFor("all")}>
					<MapIcon className="text-primary" /> Xem trên bản đồ
				</Button>
			</div>

			{!points ? (
				<Skeleton className="h-40 w-full" />
			) : (
				<>
					{/* Điện thoại: chọn quận bằng chip vuốt ngang, một thẻ cho quận đang chọn */}
					<div className="flex flex-col gap-3 md:hidden">
						<div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
							{districts.map((d) => (
								<button
									key={d}
									type="button"
									onClick={() => setActive(d)}
									className={cn(
										"h-10 shrink-0 rounded-full border px-4 text-label-md transition-colors duration-150",
										d === current
											? "border-primary-light bg-primary-soft text-primary"
											: "border-border bg-background text-foreground",
									)}
								>
									{d}
								</button>
							))}
						</div>
						<div className="flex flex-col gap-2 rounded-lg border border-border p-4">
							<div className="flex items-center justify-between">
								<span className="text-label-lg">{current}</span>
								<span className="text-label-sm text-muted-foreground">{inDistrict.length} điểm đón</span>
							</div>
							<ul className="flex flex-col gap-2 text-body-md">
								{inDistrict.map((p) => (
									<li key={p.id} className="flex items-center gap-2">
										<PointDot p={p} />
										<span>{p.name}</span>
									</li>
								))}
							</ul>
						</div>
						<Button variant="outline" className="w-full" onClick={() => setMapFor(current)}>
							<MapIcon className="text-primary" /> Xem trên bản đồ
						</Button>
					</div>

					{/* iPad / máy tính: lưới thẻ theo quận */}
					<div className="hidden gap-4 md:grid md:grid-cols-3 lg:grid-cols-4">
						{districts.map((d) => (
							<div key={d} className="flex flex-col gap-2 rounded-lg border border-border p-4">
								<h3 className="text-headline-sm">{d}</h3>
								<ul className="flex flex-col gap-1 text-body-sm text-muted-foreground">
									{byDistrict(d).map((p) => (
										<li key={p.id} className="flex items-center gap-1.5" title={p.address}>
											<PointDot p={p} />
											<span>{p.name}</span>
										</li>
									))}
								</ul>
							</div>
						))}
					</div>
				</>
			)}

			<Dialog
				open={mapFor !== null}
				onOpenChange={(o) => !o && setMapFor(null)}
				title={mapFor === "all" ? "Bản đồ điểm đón" : `Điểm đón · ${mapFor ?? ""}`}
				className="md:max-w-3xl"
			>
				<Suspense fallback={<Skeleton className="h-80 w-full md:h-[60vh]" />}>
					{points && mapFor && (
						<PickupMap
							points={points}
							highlightIds={(mapFor === "all" ? points : byDistrict(mapFor)).map((p) => p.id)}
							className="h-80 w-full overflow-hidden rounded-lg md:h-[60vh]"
						/>
					)}
				</Suspense>
			</Dialog>
		</section>
	);
}

export default function HomePage() {
	const concerts = useApi<ConcertSummary[]>("/concerts");
	const points = useApi<PickupPointDto[]>("/pickup-points");
	const list = concerts.data ?? [];
	const next = list.find((c) => c.saleState === "open");

	return (
		<div className="mx-auto flex max-w-[1200px] flex-col gap-12 px-4 py-6 md:px-6 md:py-10">
			{/* Banner */}
			<section className="grid gap-6 rounded-lg bg-primary-soft p-6 md:grid-cols-[1.3fr_1fr] md:items-center md:p-10">
				<div className="flex flex-col gap-4">
					<h1 className="text-display-sm text-balance text-primary-dark md:text-display-lg">Đi concert không lo về muộn</h1>
					<p className="text-body-md text-pretty md:text-body-lg">
						Xe ghép đón tận quận, về tận nơi. <span className="text-label-lg text-primary">{formatVnd(PRICE_PER_LEG)}</span> một
						chiều, <span className="text-label-lg text-primary">{formatVnd(PRICE_PER_LEG * 2)}</span> hai chiều. Không phụ phí.
					</p>
					<div className="flex flex-col gap-2 sm:flex-row">
						<a href="#concerts" className={buttonVariants()}>
							Đặt xe ngay
						</a>
						<a href="#pickup" className={buttonVariants({ variant: "outline" })}>
							Xem điểm đón
						</a>
					</div>
					<div className="grid grid-cols-2 gap-2 pt-1 text-body-sm">
						{[
							[MapPin, `${points.data?.length ?? "Nhiều"} điểm đón`],
							[ArrowLeftRight, "Đón trả 2 chiều"],
							[Smartphone, "Điểm danh bằng SĐT"],
							[QrCode, "Thanh toán VietQR"],
						].map(([Icon, text]) => {
							const I = Icon as typeof MapPin;
							return (
								<span key={text as string} className="flex items-center gap-1.5">
									<I className="size-5 text-primary" /> {text as string}
								</span>
							);
						})}
					</div>
				</div>
				{next && <NextConcertCountdown concert={next} />}
			</section>

			{/* Concert */}
			<Reveal>
				<section id="concerts" className="flex scroll-mt-20 flex-col gap-4">
					<h2 className="text-headline-md">Concert đang mở đặt xe</h2>
					{concerts.loading ? (
						<div className="flex gap-4 overflow-hidden">
							{[0, 1, 2].map((i) => (
								<Skeleton key={i} className="h-[420px] w-[300px] shrink-0" />
							))}
						</div>
					) : list.length ? (
						<div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0">
							{list.map((c) => (
								<ConcertCard key={c.code} concert={c} />
							))}
						</div>
					) : (
						<EmptyState icon={<Bus />} title="Chưa có concert mở bán">
							Quay lại sau nhé, hoặc nhắn hỗ trợ để được báo khi mở bán.
						</EmptyState>
					)}
				</section>
			</Reveal>

			<Reveal>
				<PickupSection points={points.data} />
			</Reveal>

			{/* 3 bước */}
			<Reveal>
				<section className="flex flex-col gap-4">
					<h2 className="text-headline-md">Đặt xe trong 3 bước</h2>
					<div className="grid gap-4 md:grid-cols-3">
						{[
							[Bus, "1. Chọn chuyến", "Chọn ngày đi, ca xe và điểm đón gần bạn nhất."],
							[QrCode, "2. Thanh toán VietQR", "Quét mã bằng app ngân hàng, hệ thống tự xác nhận vé."],
							[UserCheck, "3. Điểm danh lên xe", "Quét QR trên xe và nhập SĐT để lên xe nhanh."],
						].map(([Icon, t, d]) => {
							const I = Icon as typeof Bus;
							return (
								<div key={t as string} className="flex gap-4 rounded-lg border border-border p-4">
									<span className="flex size-12 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
										<I className="size-6" />
									</span>
									<div>
										<h3 className="text-headline-sm">{t as string}</h3>
										<p className="text-body-sm text-muted-foreground">{d as string}</p>
									</div>
								</div>
							);
						})}
					</div>
				</section>
			</Reveal>

			{/* FAQ */}
			<Reveal>
				<section className="flex flex-col gap-4">
					<h2 className="text-headline-md">Câu hỏi thường gặp</h2>
					<div className="flex flex-col divide-y divide-hairline rounded-lg border border-border">
						{FAQ.map((f) => (
							<details key={f.q} className="group px-4">
								<summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 text-label-lg [&::-webkit-details-marker]:hidden">
									{f.q}
									<ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180" />
								</summary>
								<p className="pb-4 text-body-md text-muted-foreground">{f.a}</p>
							</details>
						))}
					</div>
					<p className="text-body-sm text-muted-foreground">
						Đã đặt vé? <Link to="/tra-cuu" className="text-primary underline-offset-4 hover:underline">Tra cứu vé tại đây</Link>
					</p>
				</section>
			</Reveal>
		</div>
	);
}
