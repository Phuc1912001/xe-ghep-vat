import { forwardRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Bus, Phone } from "lucide-react";
import { formatPhone } from "@shared/phone";
import { formatTime, formatWeekdayDate } from "@shared/format";
import { DIRECTION_LABEL, SHIFT_LABEL, type OrderView } from "@shared/types";
import { StatusBadge } from "@/components/ui/badge";

/** Vé dạng thẻ: lưu thành ảnh được (dùng ref). */
export const TicketCard = forwardRef<HTMLDivElement, { order: OrderView; showVehicle?: boolean }>(function TicketCard(
	{ order, showVehicle = true },
	ref,
) {
	return (
		<div ref={ref} className="overflow-hidden rounded-lg border border-border bg-background shadow-card">
			<div className="flex items-center justify-between bg-primary px-4 py-3 text-primary-foreground">
				<span className="flex items-center gap-2 text-label-lg">
					<Bus className="size-5" /> Xe Ghép VAT
				</span>
				<span className="text-label-lg tracking-wider tabular-nums">{order.code}</span>
			</div>
			<div className="flex flex-col gap-3 p-4">
				<div className="flex items-start justify-between gap-2">
					<div>
						<p className="text-headline-sm">{order.concertName}</p>
						<p className="text-body-sm text-muted-foreground">
							{order.concertVenue} · {order.passengerCount} khách
						</p>
					</div>
					<StatusBadge status={order.status} />
				</div>
				<ol className="flex flex-col gap-3 border-l-2 border-primary-light pl-4">
					{order.legs.map((l, i) => (
						<li key={i} className="relative">
							<span className="absolute top-1.5 -left-[23px] size-3 rounded-full border-2 border-background bg-primary" />
							<p className="text-label-md">
								{formatWeekdayDate(l.departAt)} · {DIRECTION_LABEL[l.direction]} · {SHIFT_LABEL[l.shift]}{" "}
								{formatTime(l.departAt)}
							</p>
							<p className="text-body-sm text-muted-foreground">
								{l.direction === "outbound" ? "Điểm đón" : "Điểm trả"}: {l.pickupName}
								{l.pickupMapsUrl && (
									<>
										{" "}
										·{" "}
										<a href={l.pickupMapsUrl} target="_blank" rel="noreferrer" className="text-primary">
											Xem bản đồ
										</a>
									</>
								)}
							</p>
							{showVehicle &&
								(l.vehicle ? (
									<div className="mt-1 flex items-center justify-between rounded-md bg-muted px-3 py-2 text-body-sm">
										<span>
											Xe <span className="text-label-md">{l.vehicle.plate}</span> · {l.vehicle.seatType} chỗ
											{l.vehicle.driverName && <> · Tài xế: {l.vehicle.driverName}</>}
										</span>
										{l.vehicle.driverPhone && (
											<a
												href={`tel:${l.vehicle.driverPhone}`}
												aria-label="Gọi tài xế"
												className="flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground"
											>
												<Phone className="size-4" />
											</a>
										)}
									</div>
								) : (
									<p className="mt-1 text-label-sm text-muted-foreground">Thông tin xe cập nhật trước ngày đi 1 ngày</p>
								))}
						</li>
					))}
				</ol>
				<div className="flex items-center gap-4 border-t border-dashed border-border pt-3">
					<QRCodeSVG value={order.code} size={88} fgColor="#18181b" />
					<div className="text-body-sm text-muted-foreground">
						<p>Khi lên xe: quét QR trên xe và nhập số điện thoại</p>
						<p className="text-label-lg text-foreground tabular-nums">{formatPhone(order.customerPhone)}</p>
					</div>
				</div>
			</div>
		</div>
	);
});

/** Lưu vé thành ảnh PNG. */
export async function saveTicketImage(el: HTMLElement, code: string) {
	const { toPng } = await import("html-to-image");
	const url = await toPng(el, { pixelRatio: 2, backgroundColor: "#ffffff" });
	const a = document.createElement("a");
	a.href = url;
	a.download = `ve-${code}.png`;
	a.click();
}
