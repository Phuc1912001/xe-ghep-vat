import { useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { AlertCircle, Download, MessageCircle, Phone } from "lucide-react";
import { toast } from "sonner";
import { formatDateTime } from "@shared/format";
import type { OrderView } from "@shared/types";
import { useSiteConfig } from "@/components/site-layout";
import { saveTicketImage, TicketCard } from "@/components/ticket-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, Spinner } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { api, errorMessage } from "@/lib/api";
import { orderPhone, rememberOrderPhone } from "@/lib/booking";

export default function LookupPage() {
	const [params] = useSearchParams();
	const initialCode = params.get("code")?.toUpperCase() ?? "";
	const [code, setCode] = useState(initialCode);
	const [phone, setPhone] = useState(() => (initialCode ? (orderPhone(initialCode) ?? "") : ""));
	const [order, setOrder] = useState<OrderView | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [loading, setLoading] = useState(false);
	const ticketRef = useRef<HTMLDivElement>(null);
	const cfg = useSiteConfig();

	async function lookup(e?: React.FormEvent) {
		e?.preventDefault();
		if (!phone.trim() || !code.trim()) return setError("Nhập số điện thoại và mã đơn");
		setLoading(true);
		setError(null);
		try {
			const o = await api<OrderView>("/orders/lookup", { body: { phone, code } });
			setOrder(o);
			rememberOrderPhone(o.code, phone);
		} catch (err) {
			setOrder(null);
			setError(errorMessage(err).startsWith("Không tìm thấy") ? "Không tìm thấy đơn. Kiểm tra lại số điện thoại hoặc mã đơn." : errorMessage(err));
		} finally {
			setLoading(false);
		}
	}

	const supportHref = cfg.zaloUrl ?? (cfg.supportPhone ? `tel:${cfg.supportPhone}` : null);

	return (
		<div className="mx-auto grid max-w-[1200px] gap-6 px-4 py-6 md:grid-cols-[400px_1fr] md:px-6 md:py-10">
			<div className="flex flex-col gap-4">
				<h1 className="text-headline-lg">Tra cứu vé</h1>
				<Card className="p-4 md:p-6">
					<form onSubmit={lookup} className="flex flex-col gap-4">
						<Field label="Số điện thoại">
							<Input type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="09xx xxx xxx" />
						</Field>
						<Field label="Mã đơn hoặc mã thanh toán">
							<Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="VATxxxxx" autoCapitalize="characters" />
						</Field>
						<Button type="submit" disabled={loading}>
							{loading ? <Spinner /> : "Tra cứu"}
						</Button>
					</form>
				</Card>
				{error && (
					<div className="flex items-start gap-2 rounded-md bg-primary-soft p-4 text-body-md text-primary-dark animate-in fade-in-0" role="alert">
						<AlertCircle className="mt-0.5 size-5 shrink-0" /> {error}
					</div>
				)}
			</div>

			<div>
				{order ? (
					<div className="flex flex-col gap-4 animate-in fade-in-0 slide-in-from-bottom-2">
						<TicketCard ref={ticketRef} order={order} />
						{order.status === "pending" && (
							<Link to={`/thanh-toan/${order.code}`} className={buttonVariants()}>
								Thanh toán ngay
							</Link>
						)}
						{order.paidAt && <p className="text-body-sm text-muted-foreground">Đã thanh toán lúc {formatDateTime(order.paidAt)}</p>}
						<div className="grid gap-2 sm:grid-cols-3">
							{order.status === "paid" && (
								<Button
									variant="outline"
									onClick={() => ticketRef.current && saveTicketImage(ticketRef.current, order.code).catch(() => toast.error("Chưa lưu được ảnh"))}
								>
									<Download /> Lưu ảnh vé
								</Button>
							)}
							{supportHref && (
								<a href={supportHref} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline" })}>
									<MessageCircle /> Yêu cầu đổi vé
								</a>
							)}
							{cfg.supportPhone && (
								<a href={`tel:${cfg.supportPhone}`} className={buttonVariants({ variant: "outline" })}>
									<Phone /> Liên hệ hỗ trợ
								</a>
							)}
						</div>
					</div>
				) : (
					<div className="hidden h-full min-h-60 items-center justify-center rounded-lg border border-dashed border-border text-body-md text-muted-foreground md:flex">
						Kết quả tra cứu hiện ở đây
					</div>
				)}
			</div>
		</div>
	);
}
