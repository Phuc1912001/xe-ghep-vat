import { useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router";
import { Menu, MessageCircle, Phone, RefreshCcw, Search, X } from "lucide-react";
import { LogoLockup } from "@/components/brand";
import { useApi } from "@/hooks/use-api";
import { useScrollHeader } from "@/hooks/use-scroll-header";
import { captureReferral } from "@/lib/referral";
import { cn } from "@/lib/utils";

interface SiteConfig {
	supportPhone: string | null;
	zaloUrl: string | null;
	googleMapsKey: string | null;
}

export function useSiteConfig() {
	const { data, error } = useApi<SiteConfig>("/config");
	return { supportPhone: null, zaloUrl: null, googleMapsKey: null, ...data, loaded: Boolean(data || error) };
}

export function Logo() {
	return (
		<Link to="/" aria-label="Xe Ghép VAT, về trang chủ">
			<LogoLockup tagline />
		</Link>
	);
}

function SiteHeader() {
	const loc = useLocation();
	// Menu tự đóng khi chuyển trang: chỉ mở cho đúng đường dẫn lúc bấm
	const here = loc.pathname + loc.hash;
	const [openAt, setOpenAt] = useState<string | null>(null);
	const open = openAt === here;
	const setOpen = (fn: (o: boolean) => boolean) => setOpenAt(fn(open) ? here : null);
	// Ẩn khi cuộn xuống chỉ ở trang chủ (trang đặt xe có khung tóm tắt dính ngay dưới header).
	const isHome = loc.pathname === "/";
	const { hidden, scrolled } = useScrollHeader(isHome && !open);
	const glass = !isHome || scrolled || open;
	const links = [
		{ to: "/#concerts", label: "Concert" },
		{ to: "/#pickup", label: "Điểm đón" },
		{ to: "/huong-dan", label: "Hướng dẫn" },
	];
	return (
		<header
			className={cn(
				"sticky top-0 z-30 border-b transition-[translate,border-color] duration-300 ease-enter motion-reduce:transition-none",
				hidden && "-translate-y-full",
				glass ? "border-hairline" : "border-transparent",
			)}
		>
			{/* Hai lớp nền: đặc ở đầu trang, kính mờ khi đã cuộn. Chỉ đổi opacity để mượt. */}
			<span aria-hidden className={cn("absolute inset-0 -z-10 bg-background transition-opacity duration-300", glass && "opacity-0")} />
			<span
				aria-hidden
				className={cn("absolute inset-0 -z-10 bg-background/75 backdrop-blur-md transition-opacity duration-300", !glass && "opacity-0")}
			/>
			<div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-4 md:px-6">
				<Logo />
				<nav className="hidden items-center gap-6 md:flex">
					{links.map((l) => (
						<Link key={l.to} to={l.to} className="text-label-lg text-foreground hover:text-primary">
							{l.label}
						</Link>
					))}
					<Link
						to="/tra-cuu"
						className="inline-flex h-10 items-center rounded-md border border-primary px-4 text-label-lg text-primary hover:bg-primary-soft"
					>
						Tra cứu vé
					</Link>
				</nav>
				<button
					type="button"
					aria-label={open ? "Đóng menu" : "Mở menu"}
					onClick={() => setOpen((o) => !o)}
					className="-mr-2 flex size-12 items-center justify-center rounded-md hover:bg-muted md:hidden"
				>
					{open ? <X className="size-6" /> : <Menu className="size-6" />}
				</button>
			</div>
			<div
				className={cn(
					"grid overflow-hidden border-hairline transition-[grid-template-rows] duration-200 ease-out md:hidden",
					open ? "grid-rows-[1fr] border-b" : "grid-rows-[0fr]",
				)}
			>
				<div className="min-h-0">
					<div className="flex flex-col gap-2 px-4 py-4">
						{links.map((l) => (
							<Link key={l.to} to={l.to} className="py-2 text-label-lg">
								{l.label}
							</Link>
						))}
						<Link
							to="/tra-cuu"
							className="flex min-h-12 items-center justify-center rounded-md border border-primary text-label-lg text-primary"
						>
							Tra cứu vé
						</Link>
					</div>
				</div>
			</div>
		</header>
	);
}

function SiteFooter() {
	const cfg = useSiteConfig();
	return (
		<footer className="mt-12 border-t border-hairline bg-primary-soft/60">
			<div className="mx-auto grid max-w-[1200px] gap-6 px-4 py-10 md:grid-cols-3 md:px-6">
				<div className="flex flex-col gap-2">
					<Logo />
					<p className="text-body-sm text-muted-foreground">
						Dịch vụ xe ghép đưa đón fan đi concert tại Hà Nội an toàn, đúng giờ.
					</p>
				</div>
				<div className="flex flex-col gap-1 text-body-sm">
					<p className="text-label-md">Liên hệ</p>
					{cfg.supportPhone && (
						<a href={`tel:${cfg.supportPhone}`} className="text-muted-foreground hover:text-primary">
							Hotline: {cfg.supportPhone}
						</a>
					)}
					{cfg.zaloUrl && (
						<a href={cfg.zaloUrl} target="_blank" rel="noreferrer" className="text-muted-foreground hover:text-primary">
							Zalo
						</a>
					)}
				</div>
				<div className="flex flex-col gap-1 text-body-sm">
					<p className="text-label-md">Khách hàng</p>
					<Link to="/huong-dan" className="text-muted-foreground hover:text-primary">
						Hướng dẫn đặt xe
					</Link>
					<Link to="/tra-cuu" className="text-muted-foreground hover:text-primary">
						Tra cứu vé
					</Link>
					<Link to="/#pickup" className="text-muted-foreground hover:text-primary">
						Điểm đón
					</Link>
				</div>
			</div>
			<p className="pb-24 text-center text-label-sm text-muted-foreground md:pb-8">© {new Date().getFullYear()} Xe Ghép VAT</p>
		</footer>
	);
}

/** Nút "Hỗ trợ" nổi: đổi vé, liên hệ admin, Zalo, gọi. */
export function SupportFab({ className }: { className?: string }) {
	const cfg = useSiteConfig();
	const [open, setOpen] = useState(false);
	const items = [
		{ href: "/tra-cuu", label: "Yêu cầu đổi vé", icon: RefreshCcw, internal: true },
		cfg.zaloUrl && { href: cfg.zaloUrl, label: "Nhắn Zalo", icon: MessageCircle },
		cfg.supportPhone && { href: `tel:${cfg.supportPhone}`, label: `Gọi ${cfg.supportPhone}`, icon: Phone },
		{ href: "/tra-cuu", label: "Tra cứu vé", icon: Search, internal: true },
	].filter(Boolean) as { href: string; label: string; icon: typeof Phone; internal?: boolean }[];
	return (
		<div className={cn("fixed right-4 bottom-4 z-40 flex flex-col items-end gap-2", className)}>
			{open && (
				<div className="flex flex-col overflow-hidden rounded-lg border border-border bg-background shadow-card animate-in fade-in-0 slide-in-from-bottom-2">
					{items.map((it) =>
						it.internal ? (
							<Link key={it.label} to={it.href} onClick={() => setOpen(false)} className="flex items-center gap-3 px-4 py-3 text-label-lg hover:bg-muted">
								<it.icon className="size-5 text-primary" /> {it.label}
							</Link>
						) : (
							<a key={it.label} href={it.href} target="_blank" rel="noreferrer" className="flex items-center gap-3 px-4 py-3 text-label-lg hover:bg-muted">
								<it.icon className="size-5 text-primary" /> {it.label}
							</a>
						),
					)}
				</div>
			)}
			<button
				type="button"
				onClick={() => setOpen((o) => !o)}
				className="flex h-12 items-center gap-2 rounded-full bg-primary px-5 text-label-lg text-primary-foreground shadow-card transition-colors hover:bg-primary-dark"
			>
				{open ? <X className="size-5" /> : <MessageCircle className="size-5" />} Hỗ trợ
			</button>
		</div>
	);
}

/** Bố cục chung cho trang khách. */
export function PublicLayout() {
	const loc = useLocation();
	useEffect(() => captureReferral(loc.search), [loc.search]);
	useEffect(() => {
		if (loc.hash) {
			document.getElementById(loc.hash.slice(1))?.scrollIntoView({ behavior: "smooth" });
		} else window.scrollTo(0, 0);
	}, [loc.pathname, loc.hash]);
	const showFab = loc.pathname === "/" || loc.pathname.startsWith("/tra-cuu");
	return (
		<div className="flex min-h-dvh flex-col">
			<SiteHeader />
			{/* Cao ít nhất một màn hình: chân trang luôn nằm dưới mép màn hình, dữ liệu tải xong không đẩy nó nhảy */}
			<main className="min-h-dvh flex-1">
				<Outlet />
			</main>
			<SiteFooter />
			{showFab && <SupportFab />}
		</div>
	);
}
