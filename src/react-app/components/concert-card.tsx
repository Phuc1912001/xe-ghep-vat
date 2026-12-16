import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Music } from "lucide-react";
import { formatDateRange, formatDuration, formatNumber, formatVnd } from "@shared/format";
import { PRICE_PER_LEG } from "@shared/pricing";
import type { ConcertSummary } from "@shared/types";
import { RollText } from "@/components/home-motion";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";

export function ConcertImage({ concert, className }: { concert: Pick<ConcertSummary, "imageUrl" | "name">; className?: string }) {
	return concert.imageUrl ? (
		<img src={concert.imageUrl} alt={concert.name} loading="lazy" className={cn("h-full w-full object-cover", className)} />
	) : (
		<div className={cn("flex h-full w-full items-center justify-center bg-gradient-to-br from-primary-soft to-primary-light", className)}>
			<Music className="size-10 text-primary" />
		</div>
	);
}

export function ConcertCard({ concert }: { concert: ConcertSummary }) {
	const now = useNow(30_000);
	const remaining = Math.max(0, concert.capacity - concert.booked);
	const pct = concert.capacity ? Math.round((concert.booked / concert.capacity) * 100) : 0;
	const almostFull = concert.saleState === "open" && remaining > 0 && remaining / Math.max(1, concert.capacity) < 0.15;
	const closed = concert.saleState === "closed" || remaining === 0;
	const [bar, setBar] = useState(0);
	useEffect(() => {
		const t = requestAnimationFrame(() => setBar(pct));
		return () => cancelAnimationFrame(t);
	}, [pct]);

	const closesIn = new Date(concert.bookingClosesAt).getTime() - now;
	const opensIn = new Date(concert.bookingOpensAt).getTime() - now;

	// lift-card (index.css): hover nâng 6px, bóng đậm hơn, ảnh zoom nhẹ. Chỉ trên máy tính có chuột.
	return (
		<article className="lift-card group relative flex w-[300px] shrink-0 snap-start flex-col rounded-lg border border-border bg-card shadow-card md:w-auto">
			<div className="aspect-video w-full overflow-hidden rounded-t-lg bg-muted">
				<ConcertImage concert={concert} className={cn("lift-img", closed && "grayscale")} />
			</div>
			<div className="flex flex-1 flex-col gap-2 p-4">
				{closed ? (
					<Badge tone="muted" className="self-start">
						{remaining === 0 && concert.saleState === "open" ? "Hết chỗ" : "Đã đóng"}
					</Badge>
				) : concert.saleState === "upcoming" ? (
					<Badge tone="muted" className="self-start">
						Sắp mở bán
					</Badge>
				) : almostFull ? (
					<Badge tone="warning" className="self-start">
						Sắp hết chỗ
					</Badge>
				) : (
					<Badge className="self-start">Đang mở bán</Badge>
				)}
				<h3 className="text-headline-sm">{concert.name}</h3>
				<p className="text-body-sm text-muted-foreground">
					{formatDateRange(concert.startDate, concert.endDate)} · {concert.venue}
				</p>
				<p className={cn("text-label-lg tabular-nums", closed ? "text-muted-foreground" : "text-primary")}>
					{closed ? "" : "từ "}
					{formatVnd(PRICE_PER_LEG)} / chiều
				</p>
				{!closed && (
					<div className="flex flex-col gap-1">
						<div className={cn("flex justify-between text-label-sm tabular-nums", almostFull ? "text-warning-dark" : "text-muted-foreground")}>
							<span>Còn {formatNumber(remaining)} chỗ</span>
							<span>{pct}%</span>
						</div>
						<div className={cn("h-2 w-full overflow-hidden rounded-full", almostFull ? "bg-warning-soft" : "bg-primary-light")}>
							<div
								className={cn("h-full rounded-full transition-[width] duration-1000 ease-out", almostFull ? "bg-warning" : "bg-primary")}
								style={{ width: `${bar}%` }}
							/>
						</div>
						<p className="text-label-sm text-muted-foreground tabular-nums">
							{concert.saleState === "upcoming" ? `Mở bán sau ${formatDuration(opensIn)}` : `Hạn đặt còn ${formatDuration(closesIn)}`}
						</p>
					</div>
				)}
				<div className="mt-auto pt-2">
					{closed || concert.saleState === "upcoming" ? (
						<span className={cn(buttonVariants({ variant: "secondary" }), "w-full pointer-events-none opacity-60")}>
							{concert.saleState === "upcoming" ? "Chưa mở bán" : "Đã đóng"}
						</span>
					) : (
						<Link to={`/book/${concert.code}`} className={cn(buttonVariants(), "cta-motion w-full")}>
							<RollText>Chọn chuyến</RollText>
						</Link>
					)}
				</div>
			</div>
		</article>
	);
}
