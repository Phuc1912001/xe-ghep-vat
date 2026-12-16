import { Music } from "lucide-react";
import type { ConcertSummary } from "@shared/types";
import { cn } from "@/lib/utils";

/** Ảnh concert, chưa có ảnh thì hiện nền hồng + nốt nhạc. Để file riêng: trang đặt xe dùng mà không kéo theo GSAP của thẻ concert. */
export function ConcertImage({ concert, className }: { concert: Pick<ConcertSummary, "imageUrl" | "name">; className?: string }) {
	return concert.imageUrl ? (
		<img src={concert.imageUrl} alt={concert.name} loading="lazy" className={cn("h-full w-full object-cover", className)} />
	) : (
		<div className={cn("flex h-full w-full items-center justify-center bg-gradient-to-br from-primary-soft to-primary-light", className)}>
			<Music className="size-10 text-primary" />
		</div>
	);
}
