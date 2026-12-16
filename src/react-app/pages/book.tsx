import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ArrowLeft, CheckCircle2, ChevronUp, Map as MapIcon, Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { Drawer } from "vaul";
import { formatDateRange, formatTime, formatVnd, formatWeekdayDate } from "@shared/format";
import { calcSubtotal, MAX_PASSENGERS, PRICE_PER_LEG } from "@shared/pricing";
import { concertTitle } from "@shared/seo";
import { DIRECTION_LABEL, SHIFT_LABEL, type ConcertDetail, type Direction, type PickupPointDto, type TripLegDto } from "@shared/types";
import { ConcertImage } from "@/components/concert-image";
import { NearestPickupDialog } from "@/components/nearest-pickup";
import { NumberTicker } from "@/components/number-ticker";
import { Stepper } from "@/components/stepper";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, Skeleton } from "@/components/ui/card";
import { Select, type SelectOption } from "@/components/ui/select";
import { useApi } from "@/hooks/use-api";
import { usePageTitle } from "@/hooks/use-page-title";
import { choiceKey, loadDraft, saveDraft, type BookingDraft } from "@/lib/booking";
import { cn, haptic } from "@/lib/utils";

export interface LegSummary {
	key: string;
	leg: TripLegDto;
	point: PickupPointDto | undefined;
}

/** Các chặng đã chọn, theo thứ tự giờ chạy. */
export function selectedLegs(draft: BookingDraft, concert: ConcertDetail, points: PickupPointDto[]): LegSummary[] {
	return Object.entries(draft.choices)
		.filter(([, c]) => c)
		.map(([key, c]) => ({
			key,
			leg: concert.legs.find((l) => l.id === c!.tripLegId)!,
			point: points.find((p) => p.id === c!.pickupPointId),
		}))
		.filter((x) => x.leg)
		.sort((a, b) => a.leg.departAt.localeCompare(b.leg.departAt));
}

export function LegLine({ s, pax }: { s: LegSummary; pax: number }) {
	return (
		<div className="flex items-start justify-between gap-4 py-2">
			<div>
				<p className="text-label-md">
					{formatWeekdayDate(s.leg.departAt)} · {DIRECTION_LABEL[s.leg.direction]} · {SHIFT_LABEL[s.leg.shift]}{" "}
					{s.leg.shift !== "evening" && formatTime(s.leg.departAt)}
				</p>
				<p className="text-body-sm text-muted-foreground">
					{s.leg.direction === "outbound" ? "Đón" : "Trả"}: {s.point?.name ?? "chưa chọn"}
				</p>
			</div>
			<p className="shrink-0 text-body-sm tabular-nums text-muted-foreground">
				{formatVnd(PRICE_PER_LEG)} × {pax}
			</p>
		</div>
	);
}

/** Điểm đón gom theo quận (các điểm cùng quận đứng liền nhau). */
function pickupOptions(points: PickupPointDto[]): SelectOption[] {
	const m = new Map<string, PickupPointDto[]>();
	for (const p of points) m.set(p.district, [...(m.get(p.district) ?? []), p]);
	return [...m.entries()].flatMap(([d, ps]) => ps.map((p) => ({ value: String(p.id), label: p.name, group: d, hint: p.address || undefined })));
}

function DirectionBlock({
	direction,
	legs,
	choice,
	points,
	pax,
	onPick,
	onPoint,
	onFindNearest,
	error,
}: {
	direction: Direction;
	legs: TripLegDto[];
	choice: { tripLegId: number; pickupPointId: number | null } | null;
	points: PickupPointDto[];
	pax: number;
	onPick: (legId: number | null) => void;
	onPoint: (pointId: number | null) => void;
	onFindNearest: () => void;
	error: boolean;
}) {
	if (!legs.length) return null;
	const usable = points.filter((p) => (direction === "outbound" ? p.allowPickup : p.allowDropoff));
	const label = direction === "outbound" ? "Hà Nội → Concert" : "Concert → Hà Nội";
	return (
		<div className="flex flex-col gap-3">
			<p className="text-label-md text-muted-foreground">
				{DIRECTION_LABEL[direction]} · {label}
			</p>
			<div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
				{legs.map((l) => {
					const selected = choice?.tripLegId === l.id;
					const soldOut = l.remaining < pax;
					return (
						<button
							key={l.id}
							type="button"
							disabled={soldOut && !selected}
							onClick={() => {
								haptic(10);
								onPick(l.id);
							}}
							className={cn(
								"relative flex min-h-16 flex-col items-start justify-center rounded-md border px-3 py-2 text-left transition-colors duration-150",
								selected ? "border-primary bg-primary-soft" : "border-border hover:border-primary-light",
								soldOut && !selected && "cursor-not-allowed opacity-50",
							)}
						>
							{selected && <CheckCircle2 className="absolute top-2 right-2 size-4 text-primary" />}
							<span className="text-label-lg">
								{SHIFT_LABEL[l.shift]} {l.shift === "evening" ? "(sau show)" : formatTime(l.departAt)}
							</span>
							<span className={cn("text-label-sm tabular-nums", soldOut ? "text-primary" : "text-muted-foreground")}>
								{l.remaining === 0 ? "Hết chỗ" : soldOut ? `Chỉ còn ${l.remaining} chỗ` : `Còn ${l.remaining} chỗ`}
							</span>
						</button>
					);
				})}
				<button
					type="button"
					onClick={() => onPick(null)}
					className={cn(
						"flex min-h-16 items-center justify-center rounded-md border px-3 text-label-lg transition-colors duration-150",
						!choice ? "border-primary bg-primary-soft text-primary-dark" : "border-border text-muted-foreground hover:border-primary-light",
					)}
				>
					{direction === "outbound" ? "Không đi" : "Không về"}
				</button>
			</div>
			{choice && (
				<div className="flex flex-col gap-1 animate-in fade-in-0 slide-in-from-top-1">
					<div className="flex items-center justify-between">
						<span className="text-label-md">{direction === "outbound" ? "Điểm đón" : "Điểm trả"}</span>
						<button type="button" onClick={onFindNearest} className="text-label-md text-primary hover:underline">
							Tìm điểm gần tôi
						</button>
					</div>
					<Select
						aria-label={direction === "outbound" ? "Điểm đón" : "Điểm trả"}
						placeholder="Chọn điểm…"
						value={choice.pickupPointId}
						invalid={error && !choice.pickupPointId}
						onValueChange={(v) => onPoint(v ? Number(v) : null)}
						options={pickupOptions(usable)}
						searchAfter={6}
					/>
					{error && !choice.pickupPointId && <span className="text-body-sm text-primary">Chọn {direction === "outbound" ? "điểm đón" : "điểm trả"}</span>}
				</div>
			)}
		</div>
	);
}

export function SummaryList({ legs, pax, total, discount }: { legs: LegSummary[]; pax: number; total: number; discount?: number }) {
	return (
		<div className="flex flex-col">
			<div className="divide-y divide-hairline">
				{legs.map((s) => (
					<LegLine key={s.key} s={s} pax={pax} />
				))}
			</div>
			{!legs.length && <p className="py-2 text-body-sm text-muted-foreground">Chưa chọn chặng nào</p>}
			{Boolean(discount) && (
				<div className="flex justify-between border-t border-hairline py-2 text-body-sm">
					<span>Giảm giá</span>
					<span className="tabular-nums text-primary">−{formatVnd(discount!)}</span>
				</div>
			)}
			<div className="flex items-center justify-between border-t border-hairline pt-3">
				<span className="text-body-sm text-muted-foreground">Không phụ phí</span>
				<span className="text-headline-md text-primary">
					<NumberTicker value={total} format={formatVnd} />
				</span>
			</div>
		</div>
	);
}

export default function BookPage() {
	const { code = "" } = useParams();
	const navigate = useNavigate();
	const concert = useApi<ConcertDetail>(`/concerts/${code}`);
	usePageTitle(concert.data ? concertTitle(concert.data) : undefined);
	const points = useApi<PickupPointDto[]>("/pickup-points");
	const [draft, setDraft] = useState<BookingDraft>(() => loadDraft(code));
	const [showErrors, setShowErrors] = useState(false);
	const [finder, setFinder] = useState<{ key: string; direction: Direction } | null>(null);
	const [sheetOpen, setSheetOpen] = useState(false);
	const [preferredPoint, setPreferredPoint] = useState<number | null>(null);

	useEffect(() => saveDraft(draft), [draft]);

	const c = concert.data;
	const pts = points.data ?? [];
	const days = useMemo(() => {
		const m = new Map<number, TripLegDto[]>();
		for (const l of c?.legs ?? []) m.set(l.dayNumber, [...(m.get(l.dayNumber) ?? []), l]);
		return [...m.entries()].sort((a, b) => a[0] - b[0]);
	}, [c]);

	if (concert.loading || points.loading)
		return (
			<div className="mx-auto flex max-w-[1200px] flex-col gap-4 px-4 py-6">
				<Skeleton className="h-24 w-full" />
				<Skeleton className="h-64 w-full" />
			</div>
		);
	if (!c)
		return (
			<EmptyState title="Không tìm thấy concert">
				<Link to="/" className="text-primary">
					Về trang chủ
				</Link>
			</EmptyState>
		);

	const legs = selectedLegs(draft, c, pts);
	const total = calcSubtotal(legs.length, draft.passengerCount);
	const maxPax = Math.min(MAX_PASSENGERS, ...legs.map((s) => s.leg.remaining), MAX_PASSENGERS);
	const closed = c.saleState !== "open";

	const setChoice = (key: string, value: BookingDraft["choices"][string]) =>
		setDraft((d) => ({ ...d, choices: { ...d.choices, [key]: value } }));

	/** Chọn ca: giữ điểm đã chọn; chiều về tự điền điểm trả trùng điểm đón cùng ngày. */
	function pickLeg(day: number, direction: Direction, legId: number | null) {
		const key = choiceKey(day, direction);
		if (legId === null) return setChoice(key, null);
		const prev = draft.choices[key];
		let point = prev?.pickupPointId ?? null;
		if (!point) {
			const other = draft.choices[choiceKey(day, direction === "outbound" ? "return" : "outbound")];
			const candidate = other?.pickupPointId ?? Object.values(draft.choices).find((x) => x?.pickupPointId)?.pickupPointId ?? preferredPoint;
			const p = pts.find((x) => x.id === candidate);
			if (p && (direction === "outbound" ? p.allowPickup : p.allowDropoff)) point = p.id;
		}
		setChoice(key, { tripLegId: legId, pickupPointId: point });
	}

	function next() {
		if (!legs.length) return toast.error("Chọn ít nhất một chuyến đi hoặc về");
		if (legs.some((s) => !s.point)) {
			setShowErrors(true);
			return toast.error("Chọn điểm đón / điểm trả cho mọi chuyến");
		}
		if (legs.some((s) => s.leg.remaining < draft.passengerCount)) return toast.error("Có chuyến không còn đủ chỗ cho số khách này");
		navigate(`/book/${c!.code}/thong-tin`);
	}

	const summaryLabel = `${legs.length} lượt · ${draft.passengerCount} khách`;

	return (
		<div className="mx-auto max-w-[1200px] px-4 pt-4 pb-32 md:px-6 md:pb-12">
			<div className="mb-4 flex items-center justify-between">
				<Link to="/" className="flex items-center gap-1 text-label-md text-muted-foreground hover:text-primary">
					<ArrowLeft className="size-4" /> Danh sách concert
				</Link>
				<Link to="/tra-cuu" className="text-label-md text-primary">
					Mở đơn đã đặt
				</Link>
			</div>
			<div className="mb-6 flex items-center gap-4">
				<div className="size-16 shrink-0 overflow-hidden rounded-md md:size-20">
					<ConcertImage concert={c} />
				</div>
				<div>
					<h1 className="text-headline-lg">{c.name}</h1>
					<p className="text-body-sm text-muted-foreground">
						{formatDateRange(c.startDate, c.endDate)} · {c.venue}
					</p>
				</div>
			</div>
			<div className="mb-6">
				<Stepper current={1} />
			</div>

			{closed && (
				<div className="mb-4 rounded-md bg-warning-soft p-4 text-body-md text-warning-dark">
					{c.saleState === "upcoming" ? "Concert này chưa mở đặt xe." : "Concert này đã hết hạn đặt xe."}
				</div>
			)}

			<div className="grid gap-6 md:grid-cols-[1fr_360px]">
				<div className="flex flex-col gap-4">
					<div className="flex items-center justify-between">
						<h2 className="text-headline-md">Lịch trình xe chạy</h2>
						<button
							type="button"
							onClick={() => setFinder({ key: "", direction: "outbound" })}
							className="flex items-center gap-1 text-label-md text-primary"
						>
							<MapIcon className="size-4" /> Bản đồ điểm đón
						</button>
					</div>
					{days.map(([day, dayLegs]) => (
						<Card key={day} className="flex flex-col gap-6 p-4 md:p-6">
							<h3 className="text-headline-sm">{formatWeekdayDate(dayLegs[0].departAt)}</h3>
							{(["outbound", "return"] as const).map((dir) => {
								const key = choiceKey(day, dir);
								return (
									<DirectionBlock
										key={dir}
										direction={dir}
										legs={dayLegs.filter((l) => l.direction === dir)}
										choice={draft.choices[key] ?? null}
										points={pts}
										pax={draft.passengerCount}
										error={showErrors}
										onPick={(id) => pickLeg(day, dir, id)}
										onPoint={(pid) => setChoice(key, { ...draft.choices[key]!, pickupPointId: pid })}
										onFindNearest={() => setFinder({ key, direction: dir })}
									/>
								);
							})}
						</Card>
					))}

					<Card className="flex items-center justify-between gap-4 p-4 md:p-6">
						<div>
							<h3 className="text-headline-sm">Số khách</h3>
							<p className="text-body-sm text-muted-foreground">Tính cả người đặt. Tối đa {MAX_PASSENGERS} khách/đơn.</p>
						</div>
						<div className="flex items-center gap-3">
							<Button
								variant="outline"
								size="icon"
								aria-label="Giảm số khách"
								disabled={draft.passengerCount <= 1}
								onClick={() => setDraft((d) => ({ ...d, passengerCount: d.passengerCount - 1 }))}
							>
								<Minus />
							</Button>
							<span className="w-8 text-center text-headline-md tabular-nums">{draft.passengerCount}</span>
							<Button
								variant="outline"
								size="icon"
								aria-label="Tăng số khách"
								disabled={draft.passengerCount >= maxPax}
								onClick={() => setDraft((d) => ({ ...d, passengerCount: d.passengerCount + 1 }))}
							>
								<Plus />
							</Button>
						</div>
					</Card>
				</div>

				{/* Tóm tắt (máy tính) */}
				<aside className="hidden md:block">
					<Card className="sticky top-24 flex flex-col gap-4 p-6">
						<h3 className="text-headline-sm">Tóm tắt chuyến</h3>
						<SummaryList legs={legs} pax={draft.passengerCount} total={total} />
						<Button onClick={next} disabled={closed}>
							Tiếp tục
						</Button>
					</Card>
				</aside>
			</div>

			{/* Thanh dưới + tấm kéo lên (điện thoại) */}
			<Drawer.Root open={sheetOpen} onOpenChange={setSheetOpen}>
				<div className="fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-background px-4 py-3 shadow-card md:hidden">
					<div className="flex items-center gap-3">
						<Drawer.Trigger asChild>
							<button type="button" className="flex flex-1 flex-col items-start">
								<span className="flex items-center gap-1 text-label-sm text-muted-foreground">
									{summaryLabel} <ChevronUp className="size-4" />
								</span>
								<span className="text-headline-md text-primary">
									<NumberTicker value={total} format={formatVnd} />
								</span>
							</button>
						</Drawer.Trigger>
						<Button onClick={next} disabled={closed} className="px-8">
							Tiếp tục
						</Button>
					</div>
				</div>
				<Drawer.Portal>
					<Drawer.Overlay className="fixed inset-0 z-40 bg-black/40" />
					<Drawer.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-xl bg-background p-4 outline-none">
						<div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-muted" />
						<Drawer.Title className="mb-2 text-headline-sm">Tóm tắt chuyến</Drawer.Title>
						<Drawer.Description className="sr-only">Các chuyến đã chọn và tổng tiền</Drawer.Description>
						<div className="overflow-y-auto pb-4">
							<SummaryList legs={legs} pax={draft.passengerCount} total={total} />
						</div>
						<Button
							onClick={() => {
								setSheetOpen(false);
								next();
							}}
							disabled={closed}
						>
							Tiếp tục
						</Button>
					</Drawer.Content>
				</Drawer.Portal>
			</Drawer.Root>

			<NearestPickupDialog
				open={Boolean(finder)}
				onOpenChange={(o) => !o && setFinder(null)}
				points={pts.filter((p) => (finder?.direction === "return" ? p.allowDropoff : p.allowPickup))}
				title={finder?.direction === "return" ? "Tìm điểm trả gần bạn" : "Tìm điểm đón gần bạn"}
				onSelect={(id) => {
					if (finder?.key && draft.choices[finder.key]) setChoice(finder.key, { ...draft.choices[finder.key]!, pickupPointId: id });
					else {
						setPreferredPoint(id);
						toast.success(`Đã chọn ${pts.find((p) => p.id === id)?.name}. Chọn ca xe để dùng điểm này.`);
					}
				}}
			/>
		</div>
	);
}
