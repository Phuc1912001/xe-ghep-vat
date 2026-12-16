/**
 * Cấu trúc database theo docs/PLAN.md, phần "Thiết kế dữ liệu".
 * Tiền lưu bằng số nguyên VND (100000 = 100.000đ). Thời gian lưu kèm múi giờ.
 * Mỗi thay đổi ở đây phải chạy `npm run db:generate` để tạo migration trong drizzle/.
 */
import { sql } from "drizzle-orm";
import {
	boolean,
	check,
	date,
	doublePrecision,
	index,
	integer,
	jsonb,
	pgEnum,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
} from "drizzle-orm/pg-core";

/** Link thanh toán payOS đã tạo cho một đơn (lưu ở orders.payos_link). */
export interface PayosLink {
	linkId: string;
	bin: string;
	accountNumber: string;
	accountName: string;
	description: string;
	checkoutUrl: string;
}

const id = () => integer().primaryKey().generatedAlwaysAsIdentity();
const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

// ---------- Kiểu liệt kê ----------

/** Chiều: đi (tới concert) / về */
export const directionEnum = pgEnum("direction", ["outbound", "return"]);
/** Ca: sáng, chiều (chiều đi) / tối (chiều về) */
export const shiftEnum = pgEnum("shift", ["morning", "afternoon", "evening"]);
/** Vai trò nhân sự: admin chính, sale (Thắm, Vân Anh), phụ xe */
export const staffRoleEnum = pgEnum("staff_role", ["admin", "sale", "driver"]);
export const orderStatusEnum = pgEnum("order_status", [
	"pending", // chờ thanh toán (đang giữ chỗ)
	"paid", // đã thanh toán
	"expired", // quá hạn giữ chỗ
	"cancelled", // đã huỷ
	"refunded", // đã hoàn tiền
]);
/** Vì sao đơn thuộc người phụ trách này */
export const ownerSourceEnum = pgEnum("owner_source", [
	"link", // khách bấm link giới thiệu
	"voucher", // khách nhập mã giảm giá riêng của người đó
	"returning", // khách cũ, giữ người đang giữ khách (theo SĐT)
	"admin", // admin gán tay
	"none", // khách chung
]);
export const checkInMethodEnum = pgEnum("check_in_method", ["self", "staff"]);
export const discountTypeEnum = pgEnum("discount_type", ["percent", "amount"]);

// ---------- Concert, chặng, điểm đón ----------

export const concerts = pgTable("concerts", {
	id: id(),
	code: text().notNull().unique(), // ví dụ GDA41, dùng trong link /book/GDA41
	name: text().notNull(),
	venue: text().notNull(),
	startDate: date().notNull(),
	endDate: date().notNull(),
	bookingOpensAt: timestamp({ withTimezone: true }).notNull(),
	bookingClosesAt: timestamp({ withTimezone: true }).notNull(),
	changeDeadline: timestamp({ withTimezone: true }).notNull(), // hạn đổi vé
	holdMinutes: integer().notNull().default(10),
	imageUrl: text(),
	published: boolean().notNull().default(false),
	createdAt: createdAt(),
});

export const tripLegs = pgTable(
	"trip_legs",
	{
		id: id(),
		concertId: integer()
			.notNull()
			.references(() => concerts.id, { onDelete: "cascade" }),
		dayNumber: integer().notNull(), // ngày thứ mấy của concert (1, 2…)
		direction: directionEnum().notNull(),
		shift: shiftEnum().notNull(),
		departAt: timestamp({ withTimezone: true }).notNull(),
		capacity: integer().notNull(),
	},
	(t) => [
		index("trip_legs_concert_idx").on(t.concertId),
		uniqueIndex("trip_legs_unique_slot").on(t.concertId, t.dayNumber, t.direction, t.shift),
	],
);

export const pickupPoints = pgTable("pickup_points", {
	id: id(),
	name: text().notNull(),
	district: text().notNull(), // quận, để nhóm trên trang chủ
	address: text().notNull(),
	lat: doublePrecision().notNull(),
	lng: doublePrecision().notNull(),
	mapsUrl: text(),
	routeCluster: text(), // cụm tuyến, dùng để chia xe
	sortOrder: integer().notNull().default(0),
	allowPickup: boolean().notNull().default(true),
	allowDropoff: boolean().notNull().default(true),
});

// ---------- Người: nhân sự, khách ----------

export const staff = pgTable("staff", {
	id: id(),
	name: text().notNull(),
	role: staffRoleEnum().notNull(),
	referralCode: text().unique(), // tham, vananh
	email: text().unique(), // đăng nhập trang quản trị (phụ xe không cần)
	passwordHash: text(),
	phone: text(),
	active: boolean().notNull().default(true),
	// Tăng lên khi đổi mật khẩu, đổi vai trò hay khoá tài khoản: mọi phiên đăng nhập cũ hết hiệu lực
	sessionVersion: integer().notNull().default(0),
	createdAt: createdAt(),
});

export const customers = pgTable("customers", {
	id: id(),
	phone: text().notNull().unique(), // đã chuẩn hoá: 0xxxxxxxxx
	name: text().notNull(),
	email: text().notNull(),
	zalo: text(),
	facebook: text(),
	ownerStaffId: integer().references(() => staff.id), // null = khách chung
	ownerAssignedAt: timestamp({ withTimezone: true }),
	createdAt: createdAt(),
});

// ---------- Mã giảm giá ----------

export const vouchers = pgTable("vouchers", {
	id: id(),
	code: text().notNull().unique(), // ví dụ THAM10
	discountType: discountTypeEnum().notNull(),
	discountValue: integer().notNull(), // % hoặc số tiền VND
	ownerStaffId: integer().references(() => staff.id),
	maxUses: integer(), // null = không giới hạn
	usedCount: integer().notNull().default(0),
	expiresAt: timestamp({ withTimezone: true }),
	createdAt: createdAt(),
});

// ---------- Đơn ----------

export const orders = pgTable(
	"orders",
	{
		id: id(),
		code: text().notNull().unique(), // mã đơn khách dùng để tra cứu
		customerId: integer()
			.notNull()
			.references(() => customers.id),
		concertId: integer()
			.notNull()
			.references(() => concerts.id),
		passengerCount: integer().notNull(),
		subtotal: integer().notNull(),
		discountAmount: integer().notNull().default(0),
		totalAmount: integer().notNull(),
		voucherId: integer().references(() => vouchers.id),
		status: orderStatusEnum().notNull().default("pending"),
		paymentCode: text().notNull().unique(), // nội dung chuyển khoản, để khớp tiền về
		payosLink: jsonb().$type<PayosLink>(), // link thanh toán payOS (orderCode = id đơn), null = chưa tạo / không dùng payOS
		holdExpiresAt: timestamp({ withTimezone: true }).notNull(),
		ownerStaffId: integer().references(() => staff.id), // null = khách chung
		ownerSource: ownerSourceEnum().notNull().default("none"),
		paidAt: timestamp({ withTimezone: true }),
		// Mã chống trùng trình duyệt gửi kèm khi đặt: mạng rớt rồi bấm lại thì trả về đúng đơn cũ
		clientKey: text(),
		createdAt: createdAt(),
	},
	(t) => [
		uniqueIndex("orders_client_key_uniq").on(t.clientKey),
		index("orders_customer_idx").on(t.customerId),
		index("orders_concert_status_idx").on(t.concertId, t.status),
		index("orders_owner_idx").on(t.ownerStaffId),
		index("orders_pending_hold_idx").on(t.holdExpiresAt).where(sql`${t.status} = 'pending'`),
		check("orders_passenger_count_range", sql`${t.passengerCount} between 1 and 20`),
	],
);

export const orderLegs = pgTable(
	"order_legs",
	{
		id: id(),
		orderId: integer()
			.notNull()
			.references(() => orders.id, { onDelete: "cascade" }),
		tripLegId: integer()
			.notNull()
			.references(() => tripLegs.id),
		pickupPointId: integer()
			.notNull()
			.references(() => pickupPoints.id), // điểm đón (chiều đi) hoặc điểm trả (chiều về)
		unitPrice: integer().notNull().default(100000),
	},
	(t) => [
		index("order_legs_order_idx").on(t.orderId),
		index("order_legs_trip_leg_idx").on(t.tripLegId),
		uniqueIndex("order_legs_unique_leg").on(t.orderId, t.tripLegId),
	],
);

export const passengers = pgTable(
	"passengers",
	{
		id: id(),
		orderId: integer()
			.notNull()
			.references(() => orders.id, { onDelete: "cascade" }),
		name: text(), // không bắt buộc, chỉ để in danh sách xe
	},
	(t) => [index("passengers_order_idx").on(t.orderId)],
);

// ---------- Xe, xếp xe, điểm danh ----------

export const vehicles = pgTable(
	"vehicles",
	{
		id: id(),
		operatorName: text().notNull(), // nhà xe
		seatType: integer().notNull(), // 16 / 29 / 45 chỗ
		plate: text().notNull(),
		driverName: text(),
		driverPhone: text(),
		rentalPrice: integer(),
		createdAt: createdAt(),
	},
	(t) => [check("vehicles_seat_type", sql`${t.seatType} in (16, 29, 45)`)],
);

export const vehicleRuns = pgTable(
	"vehicle_runs",
	{
		id: id(),
		tripLegId: integer()
			.notNull()
			.references(() => tripLegs.id, { onDelete: "cascade" }),
		vehicleId: integer()
			.notNull()
			.references(() => vehicles.id),
		checkInCode: text().notNull().unique(), // ví dụ AB12, link /dd/AB12
		staffPinHash: text().notNull(), // mã PIN phụ xe, chỉ lưu bản băm
	},
	(t) => [
		index("vehicle_runs_trip_leg_idx").on(t.tripLegId),
		uniqueIndex("vehicle_runs_unique_vehicle").on(t.tripLegId, t.vehicleId),
	],
);

export const seatAssignments = pgTable(
	"seat_assignments",
	{
		id: id(),
		orderLegId: integer()
			.notNull()
			.references(() => orderLegs.id, { onDelete: "cascade" }),
		vehicleRunId: integer()
			.notNull()
			.references(() => vehicleRuns.id, { onDelete: "cascade" }),
		seatCount: integer().notNull(),
	},
	(t) => [
		index("seat_assignments_vehicle_run_idx").on(t.vehicleRunId),
		uniqueIndex("seat_assignments_unique").on(t.orderLegId, t.vehicleRunId),
	],
);

export const checkIns = pgTable(
	"check_ins",
	{
		id: id(),
		vehicleRunId: integer()
			.notNull()
			.references(() => vehicleRuns.id, { onDelete: "cascade" }),
		orderId: integer()
			.notNull()
			.references(() => orders.id, { onDelete: "cascade" }),
		method: checkInMethodEnum().notNull(),
		checkedInByStaffId: integer().references(() => staff.id), // khi phụ xe điểm danh hộ
		checkedInAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
	},
	// Một đơn chỉ điểm danh một lần trên một xe (cả nhóm)
	(t) => [uniqueIndex("check_ins_unique").on(t.vehicleRunId, t.orderId)],
);

// ---------- Thanh toán, nhật ký ----------

export const payments = pgTable(
	"payments",
	{
		id: id(),
		orderId: integer().references(() => orders.id), // null = tiền về chưa khớp được đơn
		provider: text().notNull(), // sepay, payos, manual
		amount: integer().notNull(),
		bankTxnId: text().notNull(), // mã giao dịch ngân hàng
		transferContent: text(),
		paidAt: timestamp({ withTimezone: true }).notNull(),
		rawPayload: jsonb(),
		// Admin đã xử lý khoản tiền bất thường (thiếu, dư, về đơn đã huỷ, chưa khớp đơn)
		resolvedAt: timestamp({ withTimezone: true }),
		resolvedByStaffId: integer().references(() => staff.id),
		resolutionNote: text(),
		createdAt: createdAt(),
	},
	(t) => [
		index("payments_order_idx").on(t.orderId),
		index("payments_unresolved_idx").on(t.orderId).where(sql`${t.resolvedAt} is null`),
		// Chống ghi trùng khi webhook gửi lại
		uniqueIndex("payments_unique_txn").on(t.provider, t.bankTxnId),
	],
);

export const auditLogs = pgTable(
	"audit_logs",
	{
		id: id(),
		actorStaffId: integer().references(() => staff.id),
		action: text().notNull(), // change_owner, refund, change_price, staff_check_in…
		entityType: text().notNull(),
		entityId: integer().notNull(),
		before: jsonb(),
		after: jsonb(),
		createdAt: createdAt(),
	},
	(t) => [index("audit_logs_entity_idx").on(t.entityType, t.entityId)],
);

/** Yêu cầu đổi vé khách gửi từ trang tra cứu; người phụ trách đơn (hoặc admin) xử lý. */
export const changeRequests = pgTable(
	"change_requests",
	{
		id: id(),
		orderId: integer()
			.notNull()
			.references(() => orders.id),
		kind: text().notNull(), // pickup | shift | cancel | other
		message: text().notNull(),
		resolvedAt: timestamp({ withTimezone: true }),
		resolvedByStaffId: integer().references(() => staff.id),
		createdAt: createdAt(),
	},
	(t) => [
		index("change_requests_order_idx").on(t.orderId),
		index("change_requests_open_idx").on(t.createdAt).where(sql`${t.resolvedAt} is null`),
	],
);
