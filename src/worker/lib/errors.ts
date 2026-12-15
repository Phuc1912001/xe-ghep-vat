import type { ContentfulStatusCode } from "hono/utils/http-status";

/** Lỗi có thông báo tiếng Việt hiển thị được cho người dùng. */
export class HttpError extends Error {
	constructor(
		public status: ContentfulStatusCode,
		message: string,
		public code?: string,
	) {
		super(message);
	}
}

export const notFound = (what = "dữ liệu") => new HttpError(404, `Không tìm thấy ${what}`);
export const badRequest = (message: string, code?: string) => new HttpError(400, message, code);
