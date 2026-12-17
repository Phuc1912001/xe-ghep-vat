import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router";
import { LogoMark } from "@/components/brand";
import type { Me } from "@shared/types";
import { Button } from "@/components/ui/button";
import { Card, Skeleton, Spinner } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { api, errorMessage } from "@/lib/api";
import { AdminShell, MeContext, NAV } from "./shared";

const Dashboard = lazy(() => import("./dashboard"));
const Concerts = lazy(() => import("./concerts"));
const Orders = lazy(() => import("./orders"));
const Vehicles = lazy(() => import("./vehicles"));
const ByConcert = lazy(() => import("./by-concert"));
const Live = lazy(() => import("./live"));
const Customers = lazy(() => import("./customers"));
const Referral = lazy(() => import("./referral"));
const Vouchers = lazy(() => import("./vouchers"));
const SettingsPage = lazy(() => import("./settings"));
const MoneyIssues = lazy(() => import("./money"));
const AdminGuide = lazy(() => import("./guide"));

function LoginPage({ onLogin }: { onLogin: (me: Me) => void }) {
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [sending, setSending] = useState(false);
	return (
		<div className="flex min-h-dvh items-center justify-center bg-primary-soft/60 p-4">
			<Card className="flex w-full max-w-sm flex-col gap-6 p-6 md:p-8">
				<div className="flex flex-col items-center gap-2">
					<LogoMark className="size-14" />
					<span className="text-headline-sm font-extrabold tracking-tight">
						Xe Ghép <span className="text-primary">VAT</span>
					</span>
					<h1 className="text-headline-lg">Đăng nhập quản trị</h1>
				</div>
				<form
					className="flex flex-col gap-4"
					onSubmit={async (e) => {
						e.preventDefault();
						setSending(true);
						setError(null);
						try {
							onLogin(await api<Me>("/admin/login", { body: { email, password } }));
						} catch (err) {
							setError(errorMessage(err));
						} finally {
							setSending(false);
						}
					}}
				>
					<Field label="Email">
						<Input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@xeghepvat.vn" />
					</Field>
					<Field label="Mật khẩu">
						<Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
					</Field>
					{error && <p className="text-body-sm text-primary">{error}</p>}
					<Button type="submit" disabled={sending || !email || !password}>
						{sending ? <Spinner /> : "Đăng nhập"}
					</Button>
				</form>
				<p className="text-center text-body-sm text-muted-foreground">Quên mật khẩu? Nhờ admin chính đặt lại trong mục Cài đặt.</p>
			</Card>
		</div>
	);
}

const PAGES: Record<string, React.ComponentType> = {
	"/admin": Dashboard,
	"/admin/concert": Concerts,
	"/admin/don-hang": Orders,
	"/admin/theo-concert": ByConcert,
	"/admin/xep-xe": Vehicles,
	"/admin/xu-ly-tien": MoneyIssues,
	"/admin/huong-dan": AdminGuide,
	"/admin/diem-danh": Live,
	"/admin/khach-hang": Customers,
	"/admin/gioi-thieu": Referral,
	"/admin/ma-giam-gia": Vouchers,
	"/admin/cai-dat": SettingsPage,
};

export default function AdminApp() {
	const [me, setMe] = useState<Me | null | undefined>(undefined);
	const navigate = useNavigate();

	useEffect(() => {
		api<Me>("/admin/me")
			.then(setMe)
			.catch(() => setMe(null));
	}, []);

	const logout = useCallback(async () => {
		await api("/admin/logout", { body: {} }).catch(() => undefined);
		setMe(null);
		navigate("/admin");
	}, [navigate]);

	if (me === undefined)
		return (
			<div className="flex min-h-dvh items-center justify-center">
				<Spinner className="size-8 text-primary" />
			</div>
		);
	if (me === null) return <LoginPage onLogin={setMe} />;

	const allowed = NAV.filter((n) => n.roles.includes(me.role));
	return (
		<MeContext.Provider value={{ me, logout }}>
			<AdminShell>
				<Suspense
					fallback={
						<div className="flex flex-col gap-4">
							<Skeleton className="h-10 w-60" />
							<Skeleton className="h-64 w-full" />
						</div>
					}
				>
					<Routes>
						{allowed.map((n) => {
							const Page = PAGES[n.to];
							const path = n.to === "/admin" ? "" : n.to.replace("/admin/", "");
							return path ? <Route key={n.to} path={path} element={<Page />} /> : <Route key={n.to} index element={<Page />} />;
						})}
						<Route path="*" element={<Navigate to="/admin" replace />} />
					</Routes>
				</Suspense>
			</AdminShell>
		</MeContext.Provider>
	);
}
