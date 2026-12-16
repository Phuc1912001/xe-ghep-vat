/**
 * Nghiệp vụ đơn hàng: tạo đơn + giữ ghế, xác nhận thanh toán, huỷ, hoàn tiền, hết hạn.
 * Quy tắc người phụ trách (PLAN.md):
 *   1. Có link giới thiệu: đơn và khách thuộc người sở hữu link (link mới nhất thắng).
 *   2. Không link, có mã giảm giá riêng của ai: đơn tính cho người đó.
 *   3. Không có gì: giữ người đang giữ khách (theo SĐT); khách mới thì là "Chung".
 */
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { calcDiscount, calcSubtotal } from "@shared/pricing";
import { formatWeekdayDate } from "@shared/format";
import { normalizePhone } from "@shared/phone";
import { DIRECTION_LABEL, SHIFT_LABEL, type ChangeKind, type CreateOrderRequest, type OrderView } from "@shared/types";
import { schema, type Db } from "../db";
import { newOrderCode } from "./codes";
import { orderLive, seatLeg } from "./durable";
import { HttpError, notFound } from "./errors";
import { paymentInfo } from "./payment";
import { cancelPayosLink, createPayosLink, getPayosStatus, payosConfigured, payosTime } from "./payos";

const {
	auditLogs,
	changeRequests,
	concerts,
	customers,
	orderLegs,
	orders,
	payments,
	pickupPoints,
	seatAssignments,
	staff,
	tripLegs,
	vehicleRuns,
	vehicles,
	vouchers,
} = schema;

/** Điều kiện "đơn đang chiếm ghế": đã trả tiền, hoặc đang giữ chỗ chưa hết hạn. */
export const occupiesSeat = or(
	eq(orders.status, "paid"),
	and(eq(orders.status, "pending"), gt(orders.holdExpiresAt, sql`now()`)),
);

/** Số khách đã đặt theo từng chặng. */
export async function bookedByLeg(db: Db, legIds: number[]): Promise<Map<number, number>> {
	const map = new Map<number, number>();
	if (!legIds.length) return map;
	const rows = await db
		.select({ legId: orderLegs.tripLegId, n: sql<number>`coalesce(sum(${orders.passengerCount}), 0)::int` })
		.from(orderLegs)
		.innerJoin(orders, eq(orders.id, orderLegs.orderId))
		.where(and(inArray(orderLegs.tripLegId, legIds), occupiesSeat))
		.groupBy(orderLegs.tripLegId);
	for (const r of rows) map.set(r.legId, r.n);
	return map;
}

export async function findVoucher(db: Db, rawCode: string) {
	const code = rawCode.trim().toUpperCase();
	const [v] = await db.select().from(vouchers).where(eq(vouchers.code, code));
	if (!v) throw new HttpError(422, "Mã giảm giá không đúng", "voucher_invalid");
	if (v.expiresAt && v.expiresAt.getTime() < Date.now()) throw new HttpError(422, "Mã giảm giá đã hết hạn", "voucher_expired");
	if (v.maxUses !== null && v.usedCount >= v.maxUses) throw new HttpError(422, "Mã giảm giá đã hết lượt dùng", "voucher_used_up");
	return v;
}

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export async function writeAudit(
	db: Db | Tx,
	entry: { actorStaffId: number | null; action: string; entityType: string; entityId: number; before?: unknown; after?: unknown },
) {
	await db.insert(auditLogs).values({
		actorStaffId: entry.actorStaffId,
		action: entry.action,
		entityType: entry.entityType,
		entityId: entry.entityId,
		before: entry.before ?? null,
		after: entry.after ?? null,
	});
}

function legLabel(l: { departAt: Date; direction: "outbound" | "return"; shift: "morning" | "afternoon" | "evening" }) {
	return `${formatWeekdayDate(l.departAt)} · ${DIRECTION_LABEL[l.direction]} · ${SHIFT_LABEL[l.shift]}`;
}

/** Lỗi trùng khoá duy nhất của Postgres (drizzle có thể bọc lỗi gốc trong cause). */
function isUniqueViolation(err: unknown, constraint: string): boolean {
	let e = err as { code?: string; constraint_name?: string; cause?: unknown } | undefined;
	for (let i = 0; e && i < 3; i++) {
		if (e.code === "23505" && e.constraint_name === constraint) return true;
		e = e.cause as typeof e;
	}
	return false;
}

/** Đơn đã tạo bằng mã chống trùng này (khách bấm lại sau khi mạng rớt). Khác số điện thoại thì không trả. */
async function findOrderByClientKey(db: Db, clientKey: string, phone: string): Promise<string | null> {
	const [row] = await db
		.select({ code: orders.code, phone: customers.phone })
		.from(orders)
		.innerJoin(customers, eq(customers.id, orders.customerId))
		.where(eq(orders.clientKey, clientKey));
	if (!row) return null;
	if (row.phone !== normalizePhone(phone)) throw new HttpError(409, "Vui lòng tải lại trang rồi đặt lại");
	return row.code;
}

export async function createOrder(db: Db, env: Env, input: CreateOrderRequest): Promise<string> {
	if (input.clientKey) {
		const existing = await findOrderByClientKey(db, input.clientKey, input.customer.phone);
		if (existing) return existing;
	}
	const [concert] = await db.select().from(concerts).where(eq(concerts.code, input.concertCode));
	if (!concert || !concert.published) throw notFound("concert");
	const now = Date.now();
	if (now < concert.bookingOpensAt.getTime()) throw new HttpError(409, "Concert này chưa mở đặt xe");
	if (now > concert.bookingClosesAt.getTime()) throw new HttpError(409, "Concert này đã hết hạn đặt xe");

	// Chặng và điểm đón
	const legIds = [...new Set(input.legs.map((l) => l.tripLegId))];
	if (legIds.length !== input.legs.length) throw new HttpError(422, "Chặng bị trùng");
	const legs = await db
		.select()
		.from(tripLegs)
		.where(and(inArray(tripLegs.id, legIds), eq(tripLegs.concertId, concert.id)));
	if (legs.length !== legIds.length) throw new HttpError(422, "Chặng không hợp lệ");
	const slots = new Set(legs.map((l) => `${l.dayNumber}-${l.direction}`));
	if (slots.size !== legs.length) throw new HttpError(422, "Mỗi ngày chỉ chọn một ca cho mỗi chiều");

	const pointIds = [...new Set(input.legs.map((l) => l.pickupPointId))];
	const points = await db.select().from(pickupPoints).where(inArray(pickupPoints.id, pointIds));
	const pointById = new Map(points.map((p) => [p.id, p]));
	for (const l of input.legs) {
		const leg = legs.find((x) => x.id === l.tripLegId)!;
		const p = pointById.get(l.pickupPointId);
		if (!p) throw new HttpError(422, "Điểm đón không hợp lệ");
		if (leg.direction === "outbound" && !p.allowPickup) throw new HttpError(422, `${p.name} không nhận đón chiều đi`);
		if (leg.direction === "return" && !p.allowDropoff) throw new HttpError(422, `${p.name} không nhận trả chiều về`);
	}

	// Tiền
	const pax = input.passengerCount;
	const subtotal = calcSubtotal(legs.length, pax);
	const voucher = input.voucherCode ? await findVoucher(db, input.voucherCode) : null;
	const discount = voucher ? calcDiscount(subtotal, voucher.discountType, voucher.discountValue) : 0;

	// Link giới thiệu
	const refCode = input.refCode?.trim().toLowerCase();
	const [refStaff] = refCode
		? await db
				.select()
				.from(staff)
				.where(and(eq(staff.referralCode, refCode), eq(staff.active, true)))
		: [];

	// Giữ ghế ở từng chặng (Durable Object); hỏng ở đâu thì trả lại những chặng đã giữ
	const code = newOrderCode();
	const holdExpiresAt = new Date(now + concert.holdMinutes * 60_000);
	const reserved: number[] = [];
	for (const leg of legs) {
		const r = await seatLeg(env, leg.id).reserve(code, pax, leg.capacity, holdExpiresAt.getTime());
		if (!r.ok) {
			await Promise.all(reserved.map((id) => seatLeg(env, id).release(code)));
			throw new HttpError(
				409,
				r.remaining > 0 ? `${legLabel(leg)} chỉ còn ${r.remaining} chỗ` : `${legLabel(leg)} đã hết chỗ`,
				"sold_out",
			);
		}
		reserved.push(leg.id);
	}

	try {
		await db.transaction(async (tx) => {
			const phone = normalizePhone(input.customer.phone);
			const [existing] = await tx.select().from(customers).where(eq(customers.phone, phone)).for("update");

			let ownerStaffId: number | null = null;
			let ownerSource: "link" | "voucher" | "returning" | "none" = "none";
			let customerOwner = existing?.ownerStaffId ?? null;
			let customerOwnerChanged = false;
			if (refStaff) {
				ownerStaffId = refStaff.id;
				ownerSource = "link";
				customerOwnerChanged = customerOwner !== refStaff.id;
				customerOwner = refStaff.id;
			} else if (voucher?.ownerStaffId) {
				ownerStaffId = voucher.ownerStaffId;
				ownerSource = "voucher";
				if (customerOwner === null) {
					customerOwner = voucher.ownerStaffId;
					customerOwnerChanged = true;
				}
			} else if (existing?.ownerStaffId) {
				ownerStaffId = existing.ownerStaffId;
				ownerSource = "returning";
			}

			const customerData = {
				name: input.customer.name.trim(),
				email: input.customer.email.trim().toLowerCase(),
				zalo: input.customer.zalo?.trim() || existing?.zalo || null,
				facebook: input.customer.facebook?.trim() || existing?.facebook || null,
				ownerStaffId: customerOwner,
				ownerAssignedAt: customerOwnerChanged ? new Date() : (existing?.ownerAssignedAt ?? null),
			};
			let customerId: number;
			if (existing) {
				await tx.update(customers).set(customerData).where(eq(customers.id, existing.id));
				customerId = existing.id;
			} else {
				const [c] = await tx
					.insert(customers)
					.values({ phone, ...customerData })
					.onConflictDoNothing({ target: customers.phone })
					.returning({ id: customers.id });
				if (c) customerId = c.id;
				else {
					// Cùng SĐT vừa được một yêu cầu khác tạo xong (khách bấm hai lần cùng lúc): dùng luôn bản ghi đó
					const [other] = await tx.select({ id: customers.id }).from(customers).where(eq(customers.phone, phone)).for("update");
					await tx.update(customers).set(customerData).where(eq(customers.id, other.id));
					customerId = other.id;
				}
			}

			const [order] = await tx
				.insert(orders)
				.values({
					code,
					customerId,
					concertId: concert.id,
					passengerCount: pax,
					subtotal,
					discountAmount: discount,
					totalAmount: subtotal - discount,
					voucherId: voucher?.id ?? null,
					status: "pending",
					paymentCode: code,
					holdExpiresAt,
					ownerStaffId,
					ownerSource,
					clientKey: input.clientKey ?? null,
				})
				.returning({ id: orders.id });

			await tx.insert(orderLegs).values(
				input.legs.map((l) => ({ orderId: order.id, tripLegId: l.tripLegId, pickupPointId: l.pickupPointId })),
			);

			if (existing && customerOwnerChanged && existing.ownerStaffId !== customerOwner) {
				await writeAudit(tx, {
					actorStaffId: null,
					action: "customer_owner_changed",
					entityType: "customer",
					entityId: customerId,
					before: { ownerStaffId: existing.ownerStaffId },
					after: { ownerStaffId: customerOwner, reason: ownerSource, orderCode: code },
				});
			}
		});
	} catch (err) {
		await Promise.all(reserved.map((id) => seatLeg(env, id).release(code)));
		// Hai lần bấm cùng lúc với cùng mã chống trùng: lần sau trả về đơn của lần trước
		if (input.clientKey && isUniqueViolation(err, "orders_client_key_uniq")) {
			const existing = await findOrderByClientKey(db, input.clientKey, input.customer.phone);
			if (existing) return existing;
		}
		throw err;
	}
	return code;
}

/** Thông tin đơn cho khách (trang thanh toán, tra cứu vé). */
export async function getOrderView(
	db: Db,
	env: Env,
	code: string,
	phone?: string,
	opts: { origin?: string } = {},
): Promise<OrderView> {
	const [row] = await db
		.select({ order: orders, customer: customers, concert: concerts })
		.from(orders)
		.innerJoin(customers, eq(customers.id, orders.customerId))
		.innerJoin(concerts, eq(concerts.id, orders.concertId))
		.where(or(eq(orders.code, code.trim().toUpperCase()), eq(orders.paymentCode, code.trim().toUpperCase())));
	if (!row || (phone !== undefined && row.customer.phone !== normalizePhone(phone))) throw notFound("đơn");

	const o = row.order;
	// Khách đang mở trang: hỏi thẳng payOS (tối đa 15 giây một lần) phòng khi webhook không tới
	if (opts.origin && o.payosLink && needsReconcile(o) && throttle(o.id)) {
		const r = await reconcilePayos(db, env, o);
		if (r && r !== "none") {
			const [fresh] = await db.select().from(orders).where(eq(orders.id, o.id));
			if (fresh) Object.assign(o, fresh);
		}
	}

	// Đơn đang chờ trả tiền mà chưa có link payOS: tạo một lần rồi lưu lại (lỗi thì thử lại lần hỏi sau)
	if (opts.origin && o.status === "pending" && !o.payosLink && o.holdExpiresAt.getTime() > Date.now() && payosConfigured(env)) {
		const link = await createPayosLink(env, {
			orderCode: o.id,
			amount: o.totalAmount,
			description: o.paymentCode,
			returnUrl: `${opts.origin}/thanh-toan/${o.code}`,
			cancelUrl: `${opts.origin}/thanh-toan/${o.code}`,
			buyerName: row.customer.name,
			buyerPhone: row.customer.phone,
			expiresAt: o.holdExpiresAt,
		});
		if (link) {
			await db.update(orders).set({ payosLink: link }).where(and(eq(orders.id, o.id), isNull(orders.payosLink)));
			o.payosLink = link;
		}
	}

	const legs = await db
		.select({
			direction: tripLegs.direction,
			shift: tripLegs.shift,
			departAt: tripLegs.departAt,
			pickupName: pickupPoints.name,
			pickupAddress: pickupPoints.address,
			pickupMapsUrl: pickupPoints.mapsUrl,
			plate: vehicles.plate,
			seatType: vehicles.seatType,
			driverName: vehicles.driverName,
			driverPhone: vehicles.driverPhone,
		})
		.from(orderLegs)
		.innerJoin(tripLegs, eq(tripLegs.id, orderLegs.tripLegId))
		.innerJoin(pickupPoints, eq(pickupPoints.id, orderLegs.pickupPointId))
		.leftJoin(seatAssignments, eq(seatAssignments.orderLegId, orderLegs.id))
		.leftJoin(vehicleRuns, eq(vehicleRuns.id, seatAssignments.vehicleRunId))
		.leftJoin(vehicles, eq(vehicles.id, vehicleRuns.vehicleId))
		.where(eq(orderLegs.orderId, row.order.id))
		.orderBy(tripLegs.departAt);
	const [request] = await db
		.select()
		.from(changeRequests)
		.where(and(eq(changeRequests.orderId, row.order.id), isNull(changeRequests.resolvedAt)))
		.orderBy(desc(changeRequests.createdAt))
		.limit(1);

	return {
		code: o.code,
		status: o.status === "pending" && o.holdExpiresAt.getTime() < Date.now() ? "expired" : o.status,
		concertCode: row.concert.code,
		concertName: row.concert.name,
		concertVenue: row.concert.venue,
		passengerCount: o.passengerCount,
		subtotal: o.subtotal,
		discountAmount: o.discountAmount,
		totalAmount: o.totalAmount,
		holdExpiresAt: o.holdExpiresAt.toISOString(),
		paidAt: o.paidAt?.toISOString() ?? null,
		customerName: row.customer.name,
		customerPhone: row.customer.phone,
		legs: legs.map((l) => ({
			direction: l.direction,
			shift: l.shift,
			departAt: l.departAt.toISOString(),
			pickupName: l.pickupName,
			pickupAddress: l.pickupAddress,
			pickupMapsUrl: l.pickupMapsUrl,
			vehicle: l.plate
				? { plate: l.plate, seatType: l.seatType!, driverName: l.driverName, driverPhone: l.driverPhone }
				: null,
		})),
		payment: paymentInfo(env, o.totalAmount, o.paymentCode, o.payosLink, payosConfigured(env)),
		changeDeadline: row.concert.changeDeadline.toISOString(),
		changeRequest: request
			? { kind: request.kind as ChangeKind, message: request.message, createdAt: request.createdAt.toISOString() }
			: null,
	};
}

async function orderLegIds(db: Db, orderId: number) {
	return (await db.select({ id: orderLegs.tripLegId }).from(orderLegs).where(eq(orderLegs.orderId, orderId))).map(
		(r) => r.id,
	);
}

/**
 * Đánh dấu đã thanh toán (webhook ngân hàng hoặc admin bấm tay).
 * Trả về false nếu đơn không ở trạng thái nhận tiền được (đã huỷ, đã hoàn tiền).
 */
export async function markOrderPaid(
	db: Db,
	env: Env,
	orderId: number,
	opts: { actorStaffId?: number | null; paidAt?: Date } = {},
): Promise<boolean> {
	const result = await db.transaction(async (tx) => {
		const [o] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update");
		if (!o) throw notFound("đơn");
		if (o.status === "paid") return { changed: false, ok: true, order: o };
		if (o.status !== "pending" && o.status !== "expired") return { changed: false, ok: false, order: o };
		await tx
			.update(orders)
			.set({ status: "paid", paidAt: opts.paidAt ?? new Date() })
			.where(eq(orders.id, orderId));
		if (o.voucherId) {
			await tx
				.update(vouchers)
				.set({ usedCount: sql`${vouchers.usedCount} + 1` })
				.where(eq(vouchers.id, o.voucherId));
		}
		if (opts.actorStaffId !== undefined) {
			await writeAudit(tx, {
				actorStaffId: opts.actorStaffId,
				action: "mark_paid",
				entityType: "order",
				entityId: orderId,
				before: { status: o.status },
				after: { status: "paid" },
			});
		}
		return { changed: true, ok: true, order: o };
	});
	if (result.changed) {
		const legIds = await orderLegIds(db, orderId);
		await Promise.all([
			...legIds.map((id) => seatLeg(env, id).confirm(result.order.code, result.order.passengerCount)),
			// Báo trang thanh toán đang mở: chỉ gửi tín hiệu, trang tự tải lại đơn (cần số điện thoại)
			orderLive(env, result.order.code)
				.broadcast(JSON.stringify({ type: "paid" }))
				.catch(() => undefined),
		]);
	}
	return result.ok;
}

/** Huỷ hoặc hoàn tiền: trả ghế, gỡ khỏi xe, ghi nhật ký. */
export async function closeOrder(
	db: Db,
	env: Env,
	orderId: number,
	to: "cancelled" | "refunded",
	actorStaffId: number,
): Promise<void> {
	const o = await db.transaction(async (tx) => {
		const [o] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update");
		if (!o) throw notFound("đơn");
		if (to === "refunded" && o.status !== "paid") throw new HttpError(409, "Chỉ hoàn tiền được đơn đã thanh toán");
		if (to === "cancelled" && !["pending", "paid", "expired"].includes(o.status))
			throw new HttpError(409, "Đơn này không huỷ được");
		await tx.update(orders).set({ status: to }).where(eq(orders.id, orderId));
		const legRows = await tx.select({ id: orderLegs.id }).from(orderLegs).where(eq(orderLegs.orderId, orderId));
		if (legRows.length)
			await tx.delete(seatAssignments).where(
				inArray(
					seatAssignments.orderLegId,
					legRows.map((r) => r.id),
				),
			);
		await writeAudit(tx, {
			actorStaffId,
			action: to === "refunded" ? "refund" : "cancel",
			entityType: "order",
			entityId: orderId,
			before: { status: o.status },
			after: { status: to },
		});
		return o;
	});
	const legIds = await orderLegIds(db, orderId);
	await Promise.all([
		...legIds.map((id) => seatLeg(env, id).release(o.code)),
		// Huỷ link payOS để khách không trả tiền vào đơn đã huỷ nữa
		o.payosLink && o.status !== "paid" && payosConfigured(env)
			? cancelPayosLink(env, o.payosLink.linkId, "Don da huy")
			: Promise.resolve(false),
	]);
}

export type SettleResult = "paid" | "already_paid" | "no_seat" | "partial" | "closed" | "none";

/**
 * Đơn quá hạn giữ chỗ thì ghế đã nhả và có thể đã bán cho người khác.
 * Giữ lại ghế ở mọi chặng trước khi nhận tiền về muộn; chặng nào thiếu chỗ thì trả hết và báo false.
 */
async function reclaimSeats(db: Db, env: Env, o: { id: number; code: string; passengerCount: number }): Promise<boolean> {
	const legs = await db
		.select({ id: tripLegs.id, capacity: tripLegs.capacity })
		.from(orderLegs)
		.innerJoin(tripLegs, eq(tripLegs.id, orderLegs.tripLegId))
		.where(eq(orderLegs.orderId, o.id));
	const held: number[] = [];
	const until = Date.now() + 10 * 60_000; // tạm giữ; markOrderPaid chốt vĩnh viễn ngay sau đó
	for (const l of legs) {
		const r = await seatLeg(env, l.id).reserve(o.code, o.passengerCount, l.capacity, until);
		if (!r.ok) {
			await Promise.all(held.map((id) => seatLeg(env, id).release(o.code)));
			return false;
		}
		held.push(l.id);
	}
	return true;
}

/**
 * Chốt đơn theo tổng tiền đã nhận (mọi nguồn: webhook payOS, SePay, đối chiếu).
 * Gọi lại nhiều lần không sao: đơn đã trả thì thôi. Mọi khoản tiền về đều đi qua đây.
 *   - đủ tiền, còn hạn giữ chỗ hoặc còn ghế → đã thanh toán
 *   - đủ tiền nhưng về muộn và hết ghế → giữ nguyên, hiện ở trang "Cần xử lý tiền"
 *   - thiếu tiền → giữ nguyên, hiện ở trang "Cần xử lý tiền"
 */
export async function settleOrder(db: Db, env: Env, orderId: number, paidAt?: Date): Promise<SettleResult> {
	const [o] = await db.select().from(orders).where(eq(orders.id, orderId));
	if (!o) return "none";
	if (o.status === "paid") return "already_paid";
	if (o.status !== "pending" && o.status !== "expired") return "closed";
	const [{ received }] = await db
		.select({ received: sql<number>`coalesce(sum(${payments.amount}), 0)::int` })
		.from(payments)
		.where(eq(payments.orderId, orderId));
	if (received <= 0) return "none";
	if (received < o.totalAmount) return "partial";
	if (o.holdExpiresAt.getTime() <= Date.now() && !(await reclaimSeats(db, env, o))) {
		console.warn(`Tiền về muộn nhưng hết ghế: đơn ${o.code}`);
		return "no_seat";
	}
	return (await markOrderPaid(db, env, orderId, { paidAt })) ? "paid" : "closed";
}

/** Đơn còn đáng hỏi payOS: đang chờ, hoặc mới hết hạn trong 2 giờ (tiền có thể về muộn). */
function needsReconcile(o: { status: string; holdExpiresAt: Date; createdAt: Date }) {
	const now = Date.now();
	if (now - o.createdAt.getTime() < 20_000) return false;
	if (o.status === "pending") return true;
	return o.status === "expired" && now - o.holdExpiresAt.getTime() < 2 * 3600_000;
}

const lastReconcile = new Map<number, number>();
function throttle(orderId: number, gapMs = 15_000) {
	const now = Date.now();
	if (now - (lastReconcile.get(orderId) ?? 0) < gapMs) return false;
	if (lastReconcile.size > 5000) lastReconcile.clear();
	lastReconcile.set(orderId, now);
	return true;
}

/**
 * Hỏi payOS các giao dịch đã vào link của đơn, ghi lại (trùng mã giao dịch với webhook thì bỏ qua) rồi chốt đơn.
 * Lưới an toàn khi webhook không tới, hoặc tới mà xử lý dở.
 */
export async function reconcilePayos(
	db: Db,
	env: Env,
	o: { id: number; payosLink: { linkId: string } | null },
): Promise<SettleResult | null> {
	if (!o.payosLink || !payosConfigured(env)) return null;
	const st = await getPayosStatus(env, o.payosLink.linkId);
	if (!st || !st.transactions.length) return null;
	let paidAt: Date | undefined;
	for (const t of st.transactions) {
		paidAt = payosTime(t.transactionDateTime);
		await recordPayment(db, {
			orderId: o.id,
			provider: "payos",
			amount: Math.round(t.amount),
			bankTxnId: t.reference,
			content: t.description,
			paidAt,
			raw: { source: "reconcile", ...t },
		});
	}
	return settleOrder(db, env, o.id, paidAt);
}

/**
 * Cron: đối chiếu với payOS các đơn có link mà chưa xác nhận.
 * Mỗi phút: đơn sắp hết hoặc vừa hết giờ giữ chỗ (chạy trước khi chuyển sang "Hết hạn").
 * wide (10 phút một lần): mọi đơn đang chờ và đơn hết hạn trong 2 giờ qua.
 */
export async function reconcilePendingPayments(db: Db, env: Env, wide: boolean): Promise<number> {
	if (!payosConfigured(env)) return 0;
	const settled = sql`${orders.createdAt} < now() - interval '1 minute'`;
	const where = wide
		? and(
				isNotNull(orders.payosLink),
				settled,
				or(
					eq(orders.status, "pending"),
					and(eq(orders.status, "expired"), gt(orders.holdExpiresAt, sql`now() - interval '2 hours'`)),
				),
			)
		: and(
				isNotNull(orders.payosLink),
				settled,
				eq(orders.status, "pending"),
				lt(orders.holdExpiresAt, sql`now() + interval '2 minutes'`),
			);
	const rows = await db
		.select({ id: orders.id, payosLink: orders.payosLink })
		.from(orders)
		.where(where)
		.orderBy(asc(orders.holdExpiresAt))
		.limit(40);
	let paid = 0;
	for (const r of rows) if ((await reconcilePayos(db, env, r)) === "paid") paid++;
	return paid;
}

/** Cron: chuyển đơn quá hạn giữ chỗ sang "Hết hạn". Ghế đã tự nhả trong SeatLeg. */
export async function expireOrders(db: Db): Promise<number> {
	const rows = await db
		.update(orders)
		.set({ status: "expired" })
		.where(and(eq(orders.status, "pending"), sql`${orders.holdExpiresAt} < now()`))
		.returning({ id: orders.id });
	return rows.length;
}

/** Cron: đồng bộ số ghế đang giữ từ database sang SeatLeg của các concert chưa kết thúc. */
export async function syncSeatLegs(db: Db, env: Env): Promise<void> {
	const legs = await db
		.select({ id: tripLegs.id })
		.from(tripLegs)
		.innerJoin(concerts, eq(concerts.id, tripLegs.concertId))
		.where(sql`${concerts.endDate} >= (now() at time zone 'Asia/Ho_Chi_Minh')::date`);
	if (!legs.length) return;
	const holds = await db
		.select({
			legId: orderLegs.tripLegId,
			orderCode: orders.code,
			seats: orders.passengerCount,
			status: orders.status,
			expiresAt: orders.holdExpiresAt,
		})
		.from(orderLegs)
		.innerJoin(orders, eq(orders.id, orderLegs.orderId))
		.where(
			and(
				inArray(
					orderLegs.tripLegId,
					legs.map((l) => l.id),
				),
				occupiesSeat,
			),
		);
	await Promise.all(
		legs.map((l) =>
			seatLeg(env, l.id).sync(
				holds
					.filter((h) => h.legId === l.id)
					.map((h) => ({
						orderCode: h.orderCode,
						seats: h.seats,
						paid: h.status === "paid",
						expiresAt: h.status === "paid" ? null : h.expiresAt.getTime(),
					})),
			),
		),
	);
}

/** Ghi giao dịch ngân hàng; chống trùng theo (provider, mã giao dịch). Trả về id hoặc null nếu đã có. */
export async function recordPayment(
	db: Db,
	p: { orderId: number | null; provider: string; amount: number; bankTxnId: string; content: string | null; paidAt: Date; raw: unknown },
): Promise<number | null> {
	const rows = await db
		.insert(payments)
		.values({
			orderId: p.orderId,
			provider: p.provider,
			amount: p.amount,
			bankTxnId: p.bankTxnId,
			transferContent: p.content,
			paidAt: p.paidAt,
			rawPayload: p.raw,
		})
		.onConflictDoNothing()
		.returning({ id: payments.id });
	return rows[0]?.id ?? null;
}

/**
 * Khách gửi yêu cầu đổi vé. Mỗi đơn chỉ có một yêu cầu đang chờ: gửi lại thì ghi đè nội dung,
 * để khách bấm nhiều lần không tạo ra nhiều việc cho người xử lý.
 */
export async function submitChangeRequest(
	db: Db,
	input: { code: string; phone: string; kind: ChangeKind; message: string },
): Promise<void> {
	const code = input.code.trim().toUpperCase();
	const [row] = await db
		.select({ order: orders, phone: customers.phone, changeDeadline: concerts.changeDeadline })
		.from(orders)
		.innerJoin(customers, eq(customers.id, orders.customerId))
		.innerJoin(concerts, eq(concerts.id, orders.concertId))
		.where(or(eq(orders.code, code), eq(orders.paymentCode, code)));
	if (!row || row.phone !== normalizePhone(input.phone)) throw notFound("đơn");
	const status = row.order.status === "pending" && row.order.holdExpiresAt.getTime() < Date.now() ? "expired" : row.order.status;
	if (status !== "pending" && status !== "paid") throw new HttpError(409, "Đơn này không còn đổi vé được");
	if (Date.now() > row.changeDeadline.getTime())
		throw new HttpError(409, "Đã quá hạn đổi vé. Vui lòng liên hệ hỗ trợ để được giúp.");

	await db.transaction(async (tx) => {
		const [open] = await tx
			.select({ id: changeRequests.id })
			.from(changeRequests)
			.where(and(eq(changeRequests.orderId, row.order.id), isNull(changeRequests.resolvedAt)))
			.for("update");
		if (open)
			await tx
				.update(changeRequests)
				.set({ kind: input.kind, message: input.message, createdAt: new Date() })
				.where(eq(changeRequests.id, open.id));
		else await tx.insert(changeRequests).values({ orderId: row.order.id, kind: input.kind, message: input.message });
	});
}
