import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import * as m from "motion/react-m";
import { CheckCircle2, ChevronDown, X } from "lucide-react";
import { toast } from "sonner";
import { formatVnd } from "@shared/format";
import { formatPhone, isValidEmail, isValidPhone } from "@shared/phone";
import { calcSubtotal } from "@shared/pricing";
import type { ConcertDetail, CreateOrderRequest, OrderView, PickupPointDto, VoucherCheckResponse } from "@shared/types";
import { NumberTicker } from "@/components/number-ticker";
import { Stepper } from "@/components/stepper";
import { Button } from "@/components/ui/button";
import { Card, Skeleton, Spinner } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { useApi } from "@/hooks/use-api";
import { api, errorMessage, RequestError } from "@/lib/api";
import {
	clearDraft,
	clearOrderClientKey,
	loadDraft,
	orderClientKey,
	rememberOrderPhone,
	saveDraft,
	type BookingDraft,
} from "@/lib/booking";
import { getReferral } from "@/lib/referral";
import { selectedLegs, SummaryList } from "./book";

type FieldName = "name" | "phone" | "email";

function validate(c: BookingDraft["customer"]): Record<FieldName, string | null> {
	return {
		name: c.name.trim().length >= 2 ? null : "Nhập họ và tên",
		phone: isValidPhone(c.phone) ? null : "Số điện thoại chưa đúng",
		email: isValidEmail(c.email) ? null : "Email chưa đúng",
	};
}

export default function BookInfoPage() {
	const { code = "" } = useParams();
	const navigate = useNavigate();
	const concert = useApi<ConcertDetail>(`/concerts/${code}`);
	const points = useApi<PickupPointDto[]>("/pickup-points");
	const [draft, setDraft] = useState<BookingDraft>(() => loadDraft(code));
	const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});
	const [voucherInput, setVoucherInput] = useState("");
	const [voucherError, setVoucherError] = useState<string | null>(null);
	const [checking, setChecking] = useState(false);
	const [submitting, setSubmitting] = useState(false);
	const [moreOpen, setMoreOpen] = useState(Boolean(draft.customer.zalo || draft.customer.facebook));
	const [zaloSamePhone, setZaloSamePhone] = useState(false);

	useEffect(() => saveDraft(draft), [draft]);

	const c = concert.data;
	const legs = c && points.data ? selectedLegs(draft, c, points.data) : [];
	const subtotal = calcSubtotal(legs.length, draft.passengerCount);

	// Số tiền giảm phụ thuộc tạm tính: kiểm tra lại mã khi vào trang
	useEffect(() => {
		if (!draft.voucher || !subtotal) return;
		api<VoucherCheckResponse>("/vouchers/check", { body: { code: draft.voucher.code, subtotal } })
			.then((v) => setDraft((d) => ({ ...d, voucher: v })))
			.catch(() => setDraft((d) => ({ ...d, voucher: null })));
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [subtotal]);

	if (concert.loading || points.loading)
		return (
			<div className="mx-auto flex max-w-[1200px] flex-col gap-4 px-4 py-6">
				<Skeleton className="h-12 w-full" />
				<Skeleton className="h-80 w-full" />
			</div>
		);
	if (!c || !legs.length || legs.some((s) => !s.point)) return <Navigate to={`/book/${code}`} replace />;

	const discount = draft.voucher?.discountAmount ?? 0;
	const total = Math.max(0, subtotal - discount);
	const errors = validate(draft.customer);
	const setCustomer = (patch: Partial<BookingDraft["customer"]>) =>
		setDraft((d) => ({ ...d, customer: { ...d.customer, ...patch } }));
	const showError = (f: FieldName) => (touched[f] ? errors[f] : null);

	async function applyVoucher() {
		const codeInput = voucherInput.trim();
		if (!codeInput) return;
		setChecking(true);
		setVoucherError(null);
		try {
			const v = await api<VoucherCheckResponse>("/vouchers/check", { body: { code: codeInput, subtotal } });
			setDraft((d) => ({ ...d, voucher: v }));
			setVoucherInput("");
		} catch (err) {
			setVoucherError(errorMessage(err));
		} finally {
			setChecking(false);
		}
	}

	async function submit() {
		setTouched({ name: true, phone: true, email: true });
		if (Object.values(errors).some(Boolean)) return toast.error("Kiểm tra lại thông tin người đặt");
		setSubmitting(true);
		const base: CreateOrderRequest = {
			concertCode: c!.code,
			passengerCount: draft.passengerCount,
			legs: legs.map((s) => ({ tripLegId: s.leg.id, pickupPointId: s.point!.id })),
			customer: {
				name: draft.customer.name.trim(),
				phone: draft.customer.phone,
				email: draft.customer.email.trim(),
				zalo: zaloSamePhone
					? [draft.customer.zalo.trim(), formatPhone(draft.customer.phone)].filter(Boolean).join(" · ")
					: draft.customer.zalo.trim() || undefined,
				facebook: draft.customer.facebook.trim() || undefined,
			},
			voucherCode: draft.voucher?.code,
			refCode: getReferral(),
		};
		// Có mã chống trùng nên được tự thử lại khi mạng chập chờn mà không sợ tạo hai đơn
		const body: CreateOrderRequest = { ...base, clientKey: orderClientKey(base) };
		try {
			const order = await api<OrderView>("/orders", { body, retry: true });
			rememberOrderPhone(order.code, order.customerPhone);
			clearDraft(c!.code);
			clearOrderClientKey();
			navigate(`/thanh-toan/${order.code}`, { replace: true });
		} catch (err) {
			toast.error(errorMessage(err));
			if (err instanceof RequestError && err.code === "sold_out") navigate(`/book/${c!.code}`);
			if (err instanceof RequestError && err.code?.startsWith("voucher")) setDraft((d) => ({ ...d, voucher: null }));
		} finally {
			setSubmitting(false);
		}
	}

	return (
		<div className="mx-auto max-w-[1200px] px-4 pt-6 pb-32 md:px-6 md:pb-12">
			<div className="mb-6">
				<Stepper current={2} />
			</div>
			<div className="grid gap-6 md:grid-cols-[1fr_360px]">
				<m.div
					initial={{ opacity: 0, x: 24 }}
					animate={{ opacity: 1, x: 0 }}
					transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
					className="flex flex-col gap-6"
				>
					<div>
						<h1 className="text-headline-lg">Thông tin người đặt</h1>
						<p className="text-body-md text-muted-foreground">Đơn nhiều khách chỉ cần thông tin người đặt.</p>
					</div>
					<form
						className="flex flex-col gap-4"
						onSubmit={(e) => {
							e.preventDefault();
							submit();
						}}
						noValidate
					>
						<Field label="Họ và tên" required error={showError("name")}>
							<div className="relative">
								<Input
									value={draft.customer.name}
									autoComplete="name"
									aria-invalid={Boolean(showError("name"))}
									onChange={(e) => setCustomer({ name: e.target.value })}
									onBlur={() => setTouched((t) => ({ ...t, name: true }))}
									placeholder="Nguyễn Văn A"
								/>
								{!errors.name && <CheckCircle2 className="absolute top-1/2 right-3 size-5 -translate-y-1/2 text-success" />}
							</div>
						</Field>
						<Field
							label="Số điện thoại"
							required
							error={showError("phone")}
							hint="Dùng số này để điểm danh lên xe và tra cứu vé"
						>
							<div className="relative">
								<Input
									type="tel"
									inputMode="tel"
									autoComplete="tel"
									value={formatPhone(draft.customer.phone)}
									aria-invalid={Boolean(showError("phone"))}
									onChange={(e) => {
										setCustomer({ phone: e.target.value.replace(/[^\d+]/g, "").slice(0, 13) });
										if (touched.phone === undefined && e.target.value.replace(/\D/g, "").length >= 10)
											setTouched((t) => ({ ...t, phone: true }));
									}}
									onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
									placeholder="09xx xxx xxx"
								/>
								{!errors.phone && <CheckCircle2 className="absolute top-1/2 right-3 size-5 -translate-y-1/2 text-success" />}
							</div>
						</Field>
						<Field label="Email nhận vé" required error={showError("email")}>
							<Input
								type="email"
								inputMode="email"
								autoComplete="email"
								value={draft.customer.email}
								aria-invalid={Boolean(showError("email"))}
								onChange={(e) => setCustomer({ email: e.target.value })}
								onBlur={() => setTouched((t) => ({ ...t, email: true }))}
								placeholder="email@gmail.com"
							/>
						</Field>

						<div className="flex flex-col gap-1">
							<span className="text-label-md">Mã giảm giá</span>
							{draft.voucher ? (
								<div className="flex h-12 items-center justify-between rounded-md border border-primary-light bg-primary-soft px-4">
									<span className="text-label-lg text-primary-dark">
										{draft.voucher.code} · −{formatVnd(draft.voucher.discountAmount)}
									</span>
									<button
										type="button"
										aria-label="Xoá mã giảm giá"
										onClick={() => setDraft((d) => ({ ...d, voucher: null }))}
										className="-mr-2 flex size-10 items-center justify-center rounded-md hover:bg-primary-light"
									>
										<X className="size-5" />
									</button>
								</div>
							) : (
								<div className="flex gap-2">
									<Input
										value={voucherInput}
										onChange={(e) => setVoucherInput(e.target.value.toUpperCase())}
										onKeyDown={(e) => {
											if (e.key === "Enter") {
												e.preventDefault();
												applyVoucher();
											}
										}}
										placeholder="Nhập mã giảm giá"
										aria-invalid={Boolean(voucherError)}
									/>
									<Button type="button" variant="secondary" onClick={applyVoucher} disabled={checking || !voucherInput.trim()}>
										{checking ? <Spinner /> : "Áp dụng"}
									</Button>
								</div>
							)}
							{voucherError && <span className="text-body-sm text-primary">{voucherError}</span>}
						</div>

						<div className="rounded-md border border-border">
							<button
								type="button"
								onClick={() => setMoreOpen((o) => !o)}
								className="flex min-h-12 w-full items-center justify-between px-4 text-label-lg"
							>
								Thông tin thêm (không bắt buộc)
								<ChevronDown className={`size-5 text-muted-foreground transition-transform ${moreOpen ? "rotate-180" : ""}`} />
							</button>
							{moreOpen && (
								<div className="flex flex-col gap-4 border-t border-hairline p-4 animate-in fade-in-0">
									<Field label="Tên hiển thị Zalo">
										<Input value={draft.customer.zalo} onChange={(e) => setCustomer({ zalo: e.target.value })} placeholder="Ví dụ: Thảo Anh" />
									</Field>
									<label className="flex items-center gap-2 text-body-md">
										<input
											type="checkbox"
											className="size-5 accent-primary"
											checked={zaloSamePhone}
											onChange={(e) => setZaloSamePhone(e.target.checked)}
										/>
										Zalo dùng cùng số điện thoại
									</label>
									<Field label="Link Facebook">
										<Input
											type="url"
											value={draft.customer.facebook}
											onChange={(e) => setCustomer({ facebook: e.target.value })}
											placeholder="https://facebook.com/..."
										/>
									</Field>
								</div>
							)}
						</div>
						<button type="submit" hidden />
					</form>
				</m.div>

				<aside className="hidden md:block">
					<Card className="sticky top-24 flex flex-col gap-4 p-6">
						<h3 className="text-headline-sm">{c.name}</h3>
						<SummaryList legs={legs} pax={draft.passengerCount} total={total} discount={discount} />
						<div className="grid grid-cols-[auto_1fr] gap-2">
							<Link to={`/book/${c.code}`} className="inline-flex h-12 items-center rounded-md border border-border px-4 text-label-lg hover:bg-muted">
								Quay lại
							</Link>
							<Button onClick={submit} disabled={submitting}>
								{submitting ? <Spinner /> : "Tiếp tục"}
							</Button>
						</div>
					</Card>
				</aside>
			</div>

			<div className="fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-background px-4 py-3 shadow-card md:hidden">
				<div className="flex items-center gap-3">
					<Link to={`/book/${c.code}`} className="inline-flex h-12 items-center rounded-md px-2 text-label-lg text-muted-foreground">
						Quay lại
					</Link>
					<div className="flex flex-1 flex-col items-end">
						<span className="text-label-sm text-muted-foreground">Tổng thanh toán</span>
						<span className="text-headline-md text-primary">
							<NumberTicker value={total} format={formatVnd} />
						</span>
					</div>
					<Button onClick={submit} disabled={submitting}>
						{submitting ? <Spinner /> : "Tiếp tục"}
					</Button>
				</div>
			</div>
		</div>
	);
}
