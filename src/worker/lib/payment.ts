import type { PaymentInfo } from "@shared/types";
import { BANK_BY_BIN, type PayosLink } from "./payos";

function vietQrUrl(bank: string, accountNo: string, amount: number, content: string, accountName: string) {
	return (
		`https://img.vietqr.io/image/${encodeURIComponent(bank)}-${encodeURIComponent(accountNo)}-compact2.png?` +
		new URLSearchParams({ amount: String(amount), addInfo: content, accountName }).toString()
	);
}

/**
 * Thông tin chuyển khoản + ảnh VietQR (img.vietqr.io, miễn phí).
 * Có link payOS thì dùng đúng tài khoản và nội dung payOS cấp, để payOS nhận ra giao dịch và gọi webhook.
 * Không có thì dùng tài khoản cấu hình trong BANK_* (xác nhận qua SePay hoặc admin bấm tay).
 */
export function paymentInfo(env: Env, amount: number, content: string, link?: PayosLink | null, payosEnabled = false): PaymentInfo {
	if (link) {
		const bank = BANK_BY_BIN[link.bin];
		return {
			bankId: bank?.id ?? link.bin,
			bankName: bank?.name ?? (env.BANK_NAME || "Ngân hàng"),
			accountNo: link.accountNumber,
			accountName: link.accountName,
			content: link.description,
			qrUrl: vietQrUrl(link.bin, link.accountNumber, amount, link.description, link.accountName),
			preparing: false,
		};
	}
	const configured = Boolean(env.BANK_ID && env.BANK_ACCOUNT_NO);
	return {
		bankId: env.BANK_ID,
		bankName: env.BANK_NAME || env.BANK_ID,
		accountNo: env.BANK_ACCOUNT_NO,
		accountName: env.BANK_ACCOUNT_NAME,
		content,
		qrUrl: configured ? vietQrUrl(env.BANK_ID, env.BANK_ACCOUNT_NO, amount, content, env.BANK_ACCOUNT_NAME) : null,
		// Dùng payOS mà chưa có link, cũng không có tài khoản dự phòng: báo "đang tạo mã" thay vì để trống
		preparing: payosEnabled && !configured,
	};
}
