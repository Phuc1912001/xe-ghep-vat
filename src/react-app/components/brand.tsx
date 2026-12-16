/**
 * Logo Xe Ghép VAT, phương án 03 "Vé xe concert": tấm vé (răng cưa là lúc xé vé lên xe),
 * chiếc xe buýt là chuyến xe ghép, nốt nhạc ở cuống vé là buổi diễn.
 * Màu lấy từ biến Tailwind: mặc định vé đỏ (primary), chi tiết trắng; inverse = vé trắng trên nền đỏ.
 */
import { cn } from "@/lib/utils";

const TICKET = "M10 14H40A4 4 0 0 0 48 14H54A6 6 0 0 1 60 20V44A6 6 0 0 1 54 50H48A4 4 0 0 0 40 50H10A6 6 0 0 1 4 44V20A6 6 0 0 1 10 14Z";

export function LogoMark({ className, inverse = false }: { className?: string; inverse?: boolean }) {
	const main = inverse ? "fill-primary-foreground" : "fill-primary";
	const detail = inverse ? "fill-primary" : "fill-primary-foreground";
	const mainStroke = inverse ? "stroke-primary-foreground" : "stroke-primary";
	const detailStroke = inverse ? "stroke-primary" : "stroke-primary-foreground";
	return (
		<svg viewBox="0 0 64 64" aria-hidden className={cn("shrink-0", className)}>
			<path d={TICKET} className={main} />
			<line x1="44" y1="20" x2="44" y2="44" strokeWidth="1.4" strokeDasharray="2.2 2.2" strokeLinecap="round" className={detailStroke} />
			<rect x="9" y="22" width="30" height="15" rx="4" className={detail} />
			<rect x="12" y="25" width="5" height="5" rx="1.2" className={main} />
			<rect x="19" y="25" width="5" height="5" rx="1.2" className={main} />
			<rect x="26" y="25" width="5" height="5" rx="1.2" className={main} />
			<rect x="33" y="25" width="3.6" height="7.5" rx="1.2" className={main} />
			<circle cx="16" cy="37.5" r="3.6" strokeWidth="1.6" className={cn(detail, mainStroke)} />
			<circle cx="16" cy="37.5" r="1.2" className={main} />
			<circle cx="32" cy="37.5" r="3.6" strokeWidth="1.6" className={cn(detail, mainStroke)} />
			<circle cx="32" cy="37.5" r="1.2" className={main} />
			<ellipse cx="50.6" cy="37.2" rx="3" ry="2.3" transform="rotate(-20 50.6 37.2)" className={detail} />
			<rect x="52.6" y="24" width="1.7" height="13" className={detail} />
			<path d="M54.3 24.2c2.4 1 3.4 2.9 2.4 5.4" strokeWidth="1.6" fill="none" strokeLinecap="round" className={detailStroke} />
		</svg>
	);
}

/** Logo ngang: vé + chữ "Xe Ghép VAT" (+ dòng phụ "Xe ghép đi concert" nếu tagline). */
export function LogoLockup({ tagline = false, className }: { tagline?: boolean; className?: string }) {
	return (
		<span className={cn("flex items-center gap-2.5", className)}>
			<LogoMark className="size-10" />
			<span className="flex flex-col">
				<span className="text-[22px] leading-none font-extrabold tracking-[-0.035em] text-foreground">
					Xe Ghép <span className="text-primary">VAT</span>
				</span>
				{tagline && (
					<span className="mt-1 text-[9px] leading-none font-semibold tracking-[0.24em] text-muted-foreground">
						XE GHÉP ĐI CONCERT
					</span>
				)}
			</span>
		</span>
	);
}
