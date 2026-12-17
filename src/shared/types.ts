/** Kiểu dữ liệu dùng chung giữa FE (src/react-app) và BE (src/worker). */

export interface HealthResponse {
	status: "ok";
	time: string;
}

export interface ApiError {
	error: string; // thông báo tiếng Việt, hiển thị được cho người dùng
	code?: string;
}

export type Direction = "outbound" | "return";
export type Shift = "morning" | "afternoon" | "evening";
export type OrderStatus = "pending" | "paid" | "expired" | "cancelled" | "refunded";
export type OwnerSource = "link" | "voucher" | "returning" | "admin" | "none";
export type StaffRole = "admin" | "sale" | "driver";

export const DIRECTION_LABEL: Record<Direction, string> = { outbound: "Chiều đi", return: "Chiều về" };
export const SHIFT_LABEL: Record<Shift, string> = { morning: "Ca sáng", afternoon: "Ca chiều", evening: "Ca tối" };
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
	pending: "Chờ thanh toán",
	paid: "Đã thanh toán",
	expired: "Hết hạn",
	cancelled: "Đã huỷ",
	refunded: "Đã hoàn tiền",
};
export const OWNER_SOURCE_LABEL: Record<OwnerSource, string> = {
	link: "Link giới thiệu",
	voucher: "Mã giảm giá",
	returning: "Khách cũ",
	admin: "Admin gán",
	none: "Không có",
};

// ---------- Khách: concert, điểm đón ----------

export interface PickupPointDto {
	id: number;
	name: string;
	district: string;
	address: string;
	lat: number;
	lng: number;
	mapsUrl: string | null;
	allowPickup: boolean;
	allowDropoff: boolean;
}

export interface ConcertSummary {
	code: string;
	name: string;
	venue: string;
	startDate: string; // YYYY-MM-DD
	endDate: string;
	bookingOpensAt: string;
	bookingClosesAt: string;
	imageUrl: string | null;
	capacity: number;
	booked: number;
	/** open: đang mở bán, upcoming: chưa mở, closed: đã đóng */
	saleState: "open" | "upcoming" | "closed";
}

export interface TripLegDto {
	id: number;
	dayNumber: number;
	direction: Direction;
	shift: Shift;
	departAt: string;
	capacity: number;
	remaining: number;
}

export interface ConcertDetail extends ConcertSummary {
	changeDeadline: string;
	legs: TripLegDto[];
}

// ---------- Đặt xe ----------

export interface CreateOrderRequest {
	concertCode: string;
	passengerCount: number;
	legs: { tripLegId: number; pickupPointId: number }[];
	customer: { name: string; phone: string; email: string; zalo?: string; facebook?: string };
	voucherCode?: string;
	refCode?: string;
	/** Mã chống trùng do trình duyệt sinh: gửi lại cùng mã (mạng rớt, bấm lại) thì nhận về đúng đơn cũ. */
	clientKey?: string;
}

export interface VoucherCheckResponse {
	code: string;
	discountAmount: number;
}

export interface PaymentInfo {
	bankId: string; // mã ngân hàng VietQR, ví dụ MB
	bankName: string;
	accountNo: string;
	accountName: string;
	content: string; // nội dung chuyển khoản phải ghi đúng
	qrUrl: string | null; // null khi chưa cấu hình tài khoản nhận tiền
	/** Đang chờ payOS cấp mã QR (lần tạo trước lỗi hoặc chậm): trang tự thử lại. */
	preparing: boolean;
}

export interface OrderLegView {
	direction: Direction;
	shift: Shift;
	departAt: string;
	pickupName: string;
	pickupAddress: string;
	pickupMapsUrl: string | null;
	vehicle: { plate: string; seatType: number; driverName: string | null; driverPhone: string | null } | null;
}

export interface OrderView {
	code: string;
	status: OrderStatus;
	concertCode: string;
	concertName: string;
	concertVenue: string;
	passengerCount: number;
	subtotal: number;
	discountAmount: number;
	totalAmount: number;
	holdExpiresAt: string;
	paidAt: string | null;
	customerName: string;
	customerPhone: string;
	legs: OrderLegView[];
	payment: PaymentInfo;
	changeDeadline: string;
	/** Yêu cầu đổi vé đang chờ xử lý (nếu có) */
	changeRequest: ChangeRequestView | null;
}

export type ChangeKind = "pickup" | "shift" | "cancel" | "other";
export const CHANGE_KIND_LABEL: Record<ChangeKind, string> = {
	pickup: "Đổi điểm đón / trả",
	shift: "Đổi ca xe",
	cancel: "Huỷ vé, hoàn tiền",
	other: "Việc khác",
};

export interface ChangeRequestView {
	kind: ChangeKind;
	message: string;
	createdAt: string;
}

export interface ChangeRequestInput {
	code: string;
	phone: string;
	kind: ChangeKind;
	message: string;
}

export interface LookupRequest {
	phone: string;
	code: string;
}

// ---------- Điểm danh ----------

export interface CheckInRunInfo {
	code: string;
	plate: string;
	seatType: number;
	direction: Direction;
	shift: Shift;
	departAt: string;
	opensAt: string; // 2 giờ trước giờ chạy
	pickupNames: string[];
	staffPhone: string | null;
	state: "upcoming" | "open" | "closed";
}

export type CheckInResult =
	| { result: "success"; maskedName: string; passengerCount: number; checkedInAt: string }
	| { result: "already"; maskedName: string; passengerCount: number; checkedInAt: string }
	| { result: "wrong_vehicle"; plate: string; pickupName: string | null }
	| { result: "not_found" }
	| { result: "closed"; opensAt: string }
	| { result: "rate_limited" };

// ---------- Phụ xe ----------

export interface DriverPassenger {
	orderId: number;
	orderCode: string;
	maskedName: string;
	phone: string;
	passengerCount: number;
	pickupName: string;
	checkedInAt: string | null;
}

export interface DriverRunView {
	code: string;
	plate: string;
	seatType: number;
	direction: Direction;
	shift: Shift;
	departAt: string;
	pickupNames: string[];
	passengers: DriverPassenger[];
}

/** Tin nhắn WebSocket gửi tới màn hình phụ xe */
export type LiveMessage = { type: "checkin"; orderId: number; checkedInAt: string } | { type: "refresh" };

// ---------- Quản trị ----------

export interface Me {
	id: number;
	name: string;
	email: string;
	role: StaffRole;
	referralCode: string | null;
}

export interface StaffDto {
	id: number;
	name: string;
	email: string | null;
	role: StaffRole;
	referralCode: string | null;
	phone: string | null;
	active: boolean;
}

export interface AdminConcert {
	id: number;
	code: string;
	name: string;
	venue: string;
	startDate: string;
	endDate: string;
	bookingOpensAt: string;
	bookingClosesAt: string;
	changeDeadline: string;
	holdMinutes: number;
	imageUrl: string | null;
	published: boolean;
	capacity: number;
	booked: number;
	legs: (TripLegDto & { booked: number })[];
}

export interface ConcertInput {
	code: string;
	name: string;
	venue: string;
	startDate: string;
	endDate: string;
	bookingOpensAt: string;
	bookingClosesAt: string;
	changeDeadline: string;
	holdMinutes: number;
	imageUrl: string | null;
	published: boolean;
	legs: { id?: number; dayNumber: number; direction: Direction; shift: Shift; departAt: string; capacity: number }[];
}

export interface PickupPointInput {
	name: string;
	district: string;
	address: string;
	lat: number;
	lng: number;
	mapsUrl: string | null;
	sortOrder: number;
	allowPickup: boolean;
	allowDropoff: boolean;
}

export interface AdminOrderRow {
	id: number;
	code: string;
	customerName: string;
	customerPhone: string;
	concertName: string;
	passengerCount: number;
	totalAmount: number;
	ownerName: string | null;
	ownerSource: OwnerSource;
	status: OrderStatus;
	createdAt: string;
}

export interface AdminOrderDetail extends AdminOrderRow {
	customerEmail: string;
	customerZalo: string | null;
	customerFacebook: string | null;
	ownerStaffId: number | null;
	subtotal: number;
	discountAmount: number;
	voucherCode: string | null;
	holdExpiresAt: string;
	paidAt: string | null;
	legs: {
		orderLegId: number;
		tripLegId: number;
		dayNumber: number;
		direction: Direction;
		shift: Shift;
		departAt: string;
		pickupPointId: number;
		pickupName: string;
	}[];
	payments: { id: number; provider: string; amount: number; bankTxnId: string; paidAt: string }[];
	logs: { id: number; action: string; actorName: string | null; createdAt: string; before: unknown; after: unknown }[];
	changeRequests: {
		id: number;
		kind: ChangeKind;
		message: string;
		createdAt: string;
		resolvedAt: string | null;
		resolvedByName: string | null;
	}[];
}

export interface DashboardData {
	revenue: number;
	paidOrders: number;
	passengers: number;
	seatsRemaining: number;
	checkInRate: number; // 0..1
	openChangeRequests: number;
	byOwner: { ownerName: string; revenue: number; orders: number; passengers: number }[];
	byDay: { day: string; orders: number; revenue: number }[];
	latest: AdminOrderRow[];
}

export interface VehicleRunCard {
	runId: number;
	code: string;
	plate: string;
	seatType: number;
	operatorName: string;
	driverName: string | null;
	driverPhone: string | null;
	assigned: AssignmentCard[];
	checkedIn: number;
}

export interface AssignmentCard {
	orderLegId: number;
	orderId: number;
	orderCode: string;
	customerName: string;
	customerPhone: string;
	passengerCount: number;
	pickupName: string;
	pickupDistrict: string;
}

export interface VehicleBoard {
	tripLeg: TripLegDto & { concertName: string };
	totalPassengers: number;
	suggestion: { seatType: number; count: number }[];
	unassigned: AssignmentCard[];
	runs: VehicleRunCard[];
}

export interface VehicleInput {
	operatorName: string;
	seatType: number;
	plate: string;
	driverName: string | null;
	driverPhone: string | null;
	rentalPrice: number | null;
}

/** Trang "Theo concert": danh sách concert kèm số khách, số xe. */
export interface ConcertOverviewRow {
	id: number;
	code: string;
	name: string;
	venue: string;
	startDate: string;
	endDate: string;
	published: boolean;
	legs: number;
	/** Đơn đã thanh toán */
	orders: number;
	/** Số khách đã thanh toán */
	passengers: number;
	vehicles: number;
	/** Lượt khách (theo chặng) chưa được xếp xe */
	unassigned: number;
}

export interface ConcertViewPassenger extends AssignmentCard {
	/** Tên từng người đi cùng (khách nhập lúc đặt, có thể trống) */
	names: string[];
	checkedIn: boolean;
}

export interface ConcertViewRun {
	runId: number;
	code: string;
	plate: string;
	seatType: number;
	operatorName: string;
	driverName: string | null;
	driverPhone: string | null;
	total: number;
	checkedIn: number;
	passengers: ConcertViewPassenger[];
}

export interface ConcertViewLeg extends TripLegDto {
	/** Số khách đã thanh toán trên chặng */
	paid: number;
	runs: ConcertViewRun[];
	unassigned: ConcertViewPassenger[];
}

export interface ConcertView {
	concert: { id: number; code: string; name: string; venue: string; startDate: string; endDate: string };
	legs: ConcertViewLeg[];
}

export interface LiveBoard {
	tripLeg: TripLegDto & { concertName: string };
	total: number;
	checkedIn: number;
	runs: { runId: number; code: string; plate: string; seatType: number; total: number; checkedIn: number; pickupNames: string[] }[];
}

export interface CustomerRow {
	id: number;
	name: string;
	phone: string;
	email: string;
	zalo: string | null;
	facebook: string | null;
	ownerName: string | null;
	ownerStaffId: number | null;
	orderCount: number;
	totalSpent: number;
	lastOrderAt: string | null;
}

export interface CustomerDetail extends CustomerRow {
	orders: { code: string; concertName: string; totalAmount: number; status: OrderStatus; createdAt: string }[];
}

export interface VoucherDto {
	id: number;
	code: string;
	discountType: "percent" | "amount";
	discountValue: number;
	ownerStaffId: number | null;
	ownerName: string | null;
	maxUses: number | null;
	usedCount: number;
	expiresAt: string | null;
}

export interface ReferralData {
	referralCode: string | null;
	vouchers: { code: string; discountType: "percent" | "amount"; discountValue: number }[];
	concerts: { code: string; name: string }[];
	teamThisMonth: { ownerName: string; revenue: number }[];
	myCustomers: { name: string; phone: string; zalo: string | null; lastOrderAt: string | null }[];
}

/** Trang "Cần xử lý tiền": khoản tiền về mà hệ thống không tự chốt được đơn. */
export type MoneyIssueKind = "unmatched" | "late_no_seat" | "underpaid" | "overpaid" | "paid_closed";

export const MONEY_ISSUE_LABEL: Record<MoneyIssueKind, string> = {
	unmatched: "Chưa khớp đơn",
	late_no_seat: "Tiền về muộn, hết chỗ",
	underpaid: "Chuyển thiếu",
	overpaid: "Chuyển dư",
	paid_closed: "Tiền về đơn đã huỷ",
};

export interface MoneyIssuePayment {
	id: number;
	provider: string;
	amount: number;
	bankTxnId: string;
	content: string | null;
	paidAt: string;
}

export interface MoneyIssue {
	kind: MoneyIssueKind;
	/** null khi kind = unmatched */
	order: {
		id: number;
		code: string;
		status: OrderStatus;
		totalAmount: number;
		received: number;
		customerName: string;
		customerPhone: string;
		concertName: string;
		holdExpiresAt: string;
	} | null;
	payments: MoneyIssuePayment[];
}
