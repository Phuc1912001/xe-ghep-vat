import type { PaymentInfo } from "@shared/types";

/** Thông tin chuyển khoản + ảnh VietQR (img.vietqr.io, miễn phí, không cần đăng ký). */
export function paymentInfo(env: Env, amount: number, content: string): PaymentInfo {
	const configured = Boolean(env.BANK_ID && env.BANK_ACCOUNT_NO);
	const qrUrl = configured
		? `https://img.vietqr.io/image/${encodeURIComponent(env.BANK_ID)}-${encodeURIComponent(env.BANK_ACCOUNT_NO)}-compact2.png?` +
			new URLSearchParams({ amount: String(amount), addInfo: content, accountName: env.BANK_ACCOUNT_NAME }).toString()
		: null;
	return {
		bankId: env.BANK_ID,
		bankName: env.BANK_NAME || env.BANK_ID,
		accountNo: env.BANK_ACCOUNT_NO,
		accountName: env.BANK_ACCOUNT_NAME,
		qrUrl,
	};
}
