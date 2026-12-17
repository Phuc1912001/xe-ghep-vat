/** Phần dùng chung của trang quản trị: phiên đăng nhập, bố cục, bảng, panel chi tiết. */
import { createContext, lazy, Suspense, useContext, useEffect, useState } from "react";
import { NavLink } from "react-router";
import { Dialog as D } from "radix-ui";
import {
	Banknote,
	BookOpen,
	Bus,
	LayoutDashboard,
	Layers,
	Link2,
	LogOut,
	Music,
	Settings,
	Tag,
	Ticket,
	UserCheck,
	Users,
	X,
	type LucideIcon,
} from "lucide-react";
import type { AdminConcert, Me, StaffRole } from "@shared/types";
import { DIRECTION_LABEL, SHIFT_LABEL } from "@shared/types";
import { formatDayMonth, formatTime } from "@shared/format";
import { LogoLockup, LogoMark } from "@/components/brand";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

export const MeContext = createContext<{ me: Me; logout: () => void } | null>(null);
export function useMe() {
	const ctx = useContext(MeContext);
	if (!ctx) throw new Error("useMe outside admin");
	return ctx;
}

export interface NavItem {
	to: string;
	label: string;
	icon: LucideIcon;
	roles: StaffRole[];
	mobile?: boolean;
	/** Nhãn ngắn cho thanh điều hướng dưới đáy trên điện thoại */
	short?: string;
	/** Phím tắt: bấm g rồi phím này */
	key: string;
	/** Hiện chấm đỏ đếm số việc */
	badge?: "money";
}

export const NAV: NavItem[] = [
	{ to: "/admin", key: "t", label: "Tổng quan", icon: LayoutDashboard, roles: ["admin", "sale"], mobile: true },
	{ to: "/admin/concert", key: "c", label: "Concert", icon: Music, roles: ["admin"] },
	{ to: "/admin/don-hang", key: "d", label: "Đơn hàng", icon: Ticket, roles: ["admin", "sale"], mobile: true },
	{ to: "/admin/theo-concert", key: "o", label: "Theo concert", short: "Theo concert", icon: Layers, roles: ["admin"], mobile: true },
	{ to: "/admin/xep-xe", key: "x", label: "Xếp xe", icon: Bus, roles: ["admin"], mobile: true },
	{ to: "/admin/xu-ly-tien", key: "n", label: "Cần xử lý tiền", short: "Xử lý tiền", icon: Banknote, roles: ["admin"], badge: "money" },
	{ to: "/admin/diem-danh", key: "i", label: "Điểm danh", icon: UserCheck, roles: ["admin", "sale"] },
	{ to: "/admin/khach-hang", key: "k", label: "Khách hàng", short: "Khách", icon: Users, roles: ["admin", "sale"], mobile: true },
	{ to: "/admin/gioi-thieu", key: "l", label: "Link giới thiệu", short: "Giới thiệu", icon: Link2, roles: ["admin", "sale"], mobile: true },
	{ to: "/admin/ma-giam-gia", key: "m", label: "Mã giảm giá", icon: Tag, roles: ["admin"] },
	{ to: "/admin/cai-dat", key: "s", label: "Cài đặt", icon: Settings, roles: ["admin"] },
	{ to: "/admin/huong-dan", key: "h", label: "Hướng dẫn", icon: BookOpen, roles: ["admin", "sale"] },
];

const Shortcuts = lazy(() => import("./shortcuts"));

const ROLE_LABEL: Record<StaffRole, string> = { admin: "Quản trị viên", sale: "Nhân viên", driver: "Phụ xe" };

/** Số khoản tiền cần xử lý: hỏi 2 phút một lần khi tab đang mở, khi quay lại tab, và ngay khi trang "Cần xử lý tiền" báo vừa xử lý xong. */
function useMoneyCount(enabled: boolean) {
	const [count, setCount] = useState(0);
	useEffect(() => {
		if (!enabled) return;
		let stop = false;
		const load = () =>
			api<{ count: number }>("/admin/money/count")
				.then((r) => !stop && setCount(r.count))
				.catch(() => undefined);
		load();
		// Tab ẩn thì không hỏi (mỗi lần hỏi là một lượt Worker); quay lại tab thì hỏi ngay
		const timer = setInterval(() => document.visibilityState === "visible" && load(), 120_000);
		const onVisible = () => document.visibilityState === "visible" && load();
		window.addEventListener("xgv:money-changed", load);
		document.addEventListener("visibilitychange", onVisible);
		return () => {
			stop = true;
			clearInterval(timer);
			window.removeEventListener("xgv:money-changed", load);
			document.removeEventListener("visibilitychange", onVisible);
		};
	}, [enabled]);
	return count;
}

function CountDot({ count, className }: { count: number; className?: string }) {
	return (
		<span className={cn("flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-label-sm leading-none text-primary-foreground", className)}>
			{count > 99 ? "99+" : count}
		</span>
	);
}

export function AdminShell({ children }: { children: React.ReactNode }) {
	const { me, logout } = useMe();
	const items = NAV.filter((n) => n.roles.includes(me.role));
	const mobileItems = items.filter((n) => n.mobile).slice(0, 5);
	// Mục không vừa thanh dưới đáy thì lên thanh trên cùng (điện thoại)
	const topItems = items.filter((n) => !mobileItems.includes(n));
	const moneyCount = useMoneyCount(me.role === "admin");
	const badgeOf = (n: NavItem) => (n.badge === "money" ? moneyCount : 0);
	return (
		<div className="min-h-dvh bg-muted/40 md:grid md:grid-cols-[240px_1fr]">
			<Suspense fallback={null}>
				<Shortcuts items={items} />
			</Suspense>
			<aside className="sticky top-0 hidden h-dvh flex-col border-r border-border bg-background md:flex">
				<div className="flex h-16 items-center gap-2 px-5">
					<LogoLockup />
				</div>
				<nav className="flex flex-1 flex-col gap-1 px-3">
					{items.map((n) => (
						<NavLink
							key={n.to}
							to={n.to}
							end={n.to === "/admin"}
							className={({ isActive }) =>
								cn(
									"flex h-11 items-center gap-3 rounded-md px-3 text-label-lg transition-colors",
									isActive ? "bg-primary-soft text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
								)
							}
						>
							<n.icon className="size-5" /> <span className="flex-1">{n.label}</span>
							{badgeOf(n) > 0 && <CountDot count={badgeOf(n)} />}
						</NavLink>
					))}
				</nav>
				<p className="px-5 pb-3 text-label-sm text-muted-foreground">
					Bấm <kbd className="rounded-sm border border-border bg-muted px-1 font-sans">?</kbd> để xem phím tắt
				</p>
				<div className="flex items-center gap-3 border-t border-border p-4">
					<span className="flex size-10 items-center justify-center rounded-full bg-primary-soft text-label-lg text-primary">
						{me.name.slice(0, 1)}
					</span>
					<div className="min-w-0 flex-1">
						<p className="truncate text-label-lg">{me.name}</p>
						<p className="text-label-sm text-muted-foreground">{ROLE_LABEL[me.role]}</p>
					</div>
					<button type="button" onClick={logout} aria-label="Đăng xuất" className="flex size-10 items-center justify-center rounded-md hover:bg-muted">
						<LogOut className="size-5 text-muted-foreground" />
					</button>
				</div>
			</aside>

			<div className="min-w-0 pb-20 md:pb-0">
				<header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-background px-4 md:hidden">
					<span className="flex items-center"><LogoMark className="size-9" /><span className="sr-only">Xe Ghép VAT</span></span>
					<div className="flex items-center gap-0.5">
						{topItems.map((n) => (
							<NavLink key={n.to} to={n.to} aria-label={n.label} className={({ isActive }) => cn("relative flex size-9 items-center justify-center rounded-md", isActive ? "bg-primary-soft text-primary" : "text-muted-foreground")}>
								<n.icon className="size-5" />
								{badgeOf(n) > 0 && <CountDot count={badgeOf(n)} className="absolute -top-0.5 -right-0.5" />}
							</NavLink>
						))}
						<button type="button" onClick={logout} aria-label="Đăng xuất" className="flex size-9 items-center justify-center rounded-md text-muted-foreground">
							<LogOut className="size-5" />
						</button>
					</div>
				</header>
				<main className="mx-auto max-w-[1400px] p-4 md:p-8">{children}</main>
			</div>

			<nav className="fixed inset-x-0 bottom-0 z-30 grid border-t border-border bg-background md:hidden" style={{ gridTemplateColumns: `repeat(${mobileItems.length}, minmax(0, 1fr))` }}>
				{mobileItems.map((n) => (
					<NavLink
						key={n.to}
						to={n.to}
						end={n.to === "/admin"}
						className={({ isActive }) => cn("flex h-16 min-w-0 flex-col items-center justify-center gap-0.5 text-label-sm tracking-tight", isActive ? "text-primary" : "text-muted-foreground")}
					>
						<n.icon className="size-5" />
						<span className="w-full truncate text-center">{n.short ?? n.label}</span>
					</NavLink>
				))}
			</nav>
		</div>
	);
}

export function PageHeader({ title, children }: { title: string; children?: React.ReactNode }) {
	return (
		<div className="mb-6 flex flex-wrap items-center justify-between gap-3">
			<h1 className="text-headline-lg">{title}</h1>
			{children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
		</div>
	);
}

export function Kpi({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: string; tone?: "primary" | "success" }) {
	return (
		<div className="rounded-lg border border-border bg-background p-4">
			<p className="text-label-md text-muted-foreground">{label}</p>
			<p className={cn("mt-1 text-headline-lg tabular-nums", tone === "primary" && "text-primary", tone === "success" && "text-success")}>{value}</p>
			{hint && <p className="text-label-sm text-muted-foreground">{hint}</p>}
		</div>
	);
}

/** Panel chi tiết trượt từ phải (máy tính) / toàn màn hình (điện thoại). */
export function SidePanel({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
	return (
		<D.Root open={open} onOpenChange={(o) => !o && onClose()}>
			<D.Portal>
				<D.Overlay className="fixed inset-0 z-40 bg-black/30 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
				<D.Content className="fixed inset-y-0 right-0 z-50 flex w-full flex-col bg-background shadow-card outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-right-8 md:max-w-lg">
					<div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-5">
						<D.Title className="text-headline-sm">{title}</D.Title>
						<D.Close aria-label="Đóng" className="flex size-10 items-center justify-center rounded-md hover:bg-muted">
							<X className="size-5" />
						</D.Close>
					</div>
					<D.Description className="sr-only">{title}</D.Description>
					<div className="flex-1 overflow-y-auto p-5">{children}</div>
				</D.Content>
			</D.Portal>
		</D.Root>
	);
}

export function Table({ children, className }: { children: React.ReactNode; className?: string }) {
	return (
		<div className={cn("overflow-x-auto rounded-lg border border-border bg-background", className)}>
			<table className="w-full min-w-[640px] text-left text-body-sm">{children}</table>
		</div>
	);
}
export const Th = ({ children, className }: { children?: React.ReactNode; className?: string }) => (
	<th className={cn("border-b border-border bg-muted/50 px-4 py-3 text-label-md text-muted-foreground", className)}>{children}</th>
);
export const Td = ({ children, className }: { children?: React.ReactNode; className?: string }) => (
	<td className={cn("border-b border-hairline px-4 py-3", className)}>{children}</td>
);

/** Nhãn ngắn cho một chặng: "09/01 · Chiều đi · Ca sáng 09:00" */
export function legLabel(l: { departAt: string; direction: "outbound" | "return"; shift: "morning" | "afternoon" | "evening" }) {
	return `${formatDayMonth(l.departAt)} · ${DIRECTION_LABEL[l.direction]} · ${SHIFT_LABEL[l.shift]} ${formatTime(l.departAt)}`;
}

/** Danh sách chặng để chọn (xếp xe, điểm danh trực tiếp), concert gần nhất trước. */
export function legOptions(concerts: AdminConcert[]) {
	return concerts.flatMap((c) => c.legs.map((l) => ({ id: l.id, label: `${c.name} · ${legLabel(l)}`, departAt: l.departAt })));
}

/** Chặng nên mở mặc định: chặng sắp chạy gần nhất. */
export function defaultLegId(concerts: AdminConcert[]): number | null {
	const now = Date.now() - 3 * 3600_000;
	const all = legOptions(concerts).sort((a, b) => a.departAt.localeCompare(b.departAt));
	return (all.find((l) => new Date(l.departAt).getTime() >= now) ?? all[all.length - 1])?.id ?? null;
}

/** Đổi ISO sang giá trị cho input datetime-local theo giờ Việt Nam. */
export function toLocalInput(iso: string): string {
	const d = new Date(new Date(iso).getTime() + 7 * 3600_000);
	return d.toISOString().slice(0, 16);
}
export function fromLocalInput(v: string): string {
	return new Date(`${v}:00+07:00`).toISOString();
}

export function downloadUrl(url: string) {
	const a = document.createElement("a");
	a.href = url;
	a.click();
}
