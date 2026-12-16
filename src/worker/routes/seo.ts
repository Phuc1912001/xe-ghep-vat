/**
 * SEO cho trang web (không phải API): Worker lấy index.html rồi chèn sẵn tiêu đề, mô tả, ảnh chia sẻ
 * (Facebook, Zalo), link chuẩn (canonical) và dữ liệu cấu trúc cho từng trang, trước khi gửi cho trình duyệt.
 * Facebook, Zalo không chạy JavaScript nên phải có sẵn trong HTML mới hiện đúng ảnh và tiêu đề khi chia sẻ link.
 * Cũng sinh robots.txt và sitemap.xml.
 *
 * Gói sẵn dữ liệu: trang chủ và trang đặt xe nhận luôn danh sách concert, điểm đón, cấu hình trong HTML
 * (thẻ <script id="xgv-data">), app dùng ngay thay vì gọi API. Mỗi lần mở trang chỉ tốn 1 lượt Worker
 * thay vì 4, để ở lại được trong gói miễn phí 100.000 lượt/ngày.
 *
 * Tên miền: lấy từ biến SITE_URL (vd https://xeghepvat.vn); để trống thì dùng tên miền đang truy cập.
 * Gắn tên miền riêng sau này chỉ cần đặt SITE_URL, không phải sửa code.
 */
import { PRICE_PER_LEG } from "@shared/pricing";
import { concertDescription, concertHeadline, concertTitle, DEFAULT_DESCRIPTION, SITE_NAME, TITLES } from "@shared/seo";
import type { ConcertSummary } from "@shared/types";
import { createDb, type Db } from "../db";
import { publicConcert, publicConcerts, publicPickupPoints, siteConfig } from "./public";

/** Trang riêng tư hoặc trang theo từng đơn: không cho máy tìm kiếm lưu. */
const PRIVATE = [/^\/book\/[^/]+\/thong-tin\/?$/, /^\/thanh-toan\//, /^\/dd\//, /^\/phu-xe\//, /^\/admin(\/|$)/];

/**
 * Header bảo mật cho HTML do Worker trả về. Phải giữ khớp với khối "/*" trong public/_headers:
 * header ở file đó chỉ áp cho file tĩnh, không áp cho phản hồi đi qua Worker.
 */
const HTML_HEADERS: Record<string, string> = {
	"Content-Security-Policy":
		"default-src 'self'; script-src 'self' https://maps.googleapis.com https://*.gstatic.com https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https:; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https://maps.googleapis.com https://*.googleapis.com https://*.gstatic.com https://nominatim.openstreetmap.org https://cloudflareinsights.com; frame-src https://*.google.com; worker-src 'self' blob:; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests",
	"Strict-Transport-Security": "max-age=31536000; includeSubDomains",
	"X-Content-Type-Options": "nosniff",
	"X-Frame-Options": "DENY",
	"Referrer-Policy": "strict-origin-when-cross-origin",
	"Permissions-Policy": "geolocation=(self), camera=(), microphone=(), payment=(), usb=(), interest-cohort=()",
	"Cross-Origin-Opener-Policy": "same-origin",
	"Cache-Control": "no-cache",
};

type ConcertSeo = Pick<ConcertSummary, "code" | "name" | "venue" | "startDate" | "endDate" | "imageUrl">;

/**
 * Chạy truy vấn với giới hạn 2 giây (Neon đang ngủ có thể dậy chậm): quá giờ hay lỗi thì trả null,
 * trang vẫn trả về ngay, app tự gọi API như bình thường.
 */
async function withDb<T>(env: Env, ctx: ExecutionContext, run: (db: Db) => Promise<T>): Promise<T | null> {
	const db = createDb(env.DATABASE_URL);
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		const timeout = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error("timeout")), 2000)));
		return await Promise.race([run(db), timeout]);
	} catch (err) {
		console.warn("SEO: không lấy được dữ liệu", err);
		return null;
	} finally {
		if (timer !== undefined) clearTimeout(timer);
		ctx.waitUntil(db.close());
	}
}

const BOOK = /^\/book\/([^/]+)\/?$/;

function siteBase(env: Env, url: URL) {
	return (env.SITE_URL || url.origin).replace(/\/+$/, "");
}

const today = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10); // giờ Việt Nam

interface PageMeta {
	title: string;
	description: string;
	path: string;
	image?: string;
	noindex?: boolean;
	status?: number;
	jsonLd?: object[];
}

/** book: concert của trang /book/:code (undefined: database lỗi, null: không có concert này). */
function pageMeta(path: string, base: string, book: ConcertSeo | null | undefined): PageMeta {
	const org = { "@type": "Organization", "@id": `${base}/#org`, name: SITE_NAME, url: `${base}/`, logo: `${base}/icon-512.png` };
	const crumbs = (items: [string, string][]) => ({
		"@context": "https://schema.org",
		"@type": "BreadcrumbList",
		itemListElement: items.map(([name, p], i) => ({ "@type": "ListItem", position: i + 1, name, item: `${base}${p}` })),
	});

	if (PRIVATE.some((r) => r.test(path))) return { title: SITE_NAME, description: DEFAULT_DESCRIPTION, path, noindex: true };

	if (path === "/") {
		return {
			title: TITLES.home,
			description: DEFAULT_DESCRIPTION,
			path: "/",
			jsonLd: [
				{ "@context": "https://schema.org", "@type": "WebSite", name: SITE_NAME, url: `${base}/`, inLanguage: "vi" },
				{ "@context": "https://schema.org", ...org },
				{
					"@context": "https://schema.org",
					"@type": "Service",
					name: "Xe ghép đi concert Hà Nội",
					serviceType: "Xe đưa đón đi concert",
					description: DEFAULT_DESCRIPTION,
					areaServed: { "@type": "City", name: "Hà Nội" },
					provider: { "@id": `${base}/#org` },
					offers: { "@type": "Offer", price: PRICE_PER_LEG, priceCurrency: "VND", url: `${base}/` },
				},
			],
		};
	}

	if (path === "/huong-dan") {
		return {
			title: TITLES.guide,
			description:
				"Hướng dẫn từng bước đặt xe ghép đi concert: chọn ca xe và điểm đón, nhập thông tin, thanh toán VietQR, tra cứu vé và điểm danh lên xe. Có ảnh minh hoạ từng bước.",
			path,
			jsonLd: [crumbs([["Trang chủ", "/"], ["Hướng dẫn đặt xe", "/huong-dan"]])],
		};
	}

	if (path === "/tra-cuu") {
		return {
			title: TITLES.lookup,
			description: "Tra cứu vé xe ghép đi concert bằng mã đơn và số điện thoại: xem chuyến, biển số xe, tài xế, điểm đón và yêu cầu đổi vé.",
			path,
		};
	}

	if (BOOK.test(path)) {
		const c = book;
		if (!c) {
			// Không có concert này (đã biết chắc từ database): trả 404 để máy tìm kiếm không lưu trang rỗng
			return { title: `Không tìm thấy chuyến xe | ${SITE_NAME}`, description: DEFAULT_DESCRIPTION, path, noindex: true, status: c === null ? 404 : 200 };
		}
		const canonical = `/book/${c.code}`;
		const description = concertDescription(c);
		const ended = c.endDate < today();
		return {
			title: concertTitle(c),
			description,
			path: canonical,
			image: c.imageUrl?.startsWith("https://") ? c.imageUrl : undefined,
			noindex: ended,
			jsonLd: [
				{
					"@context": "https://schema.org",
					"@type": "Service",
					name: concertHeadline(c),
					serviceType: "Xe đưa đón đi concert",
					description,
					areaServed: { "@type": "City", name: "Hà Nội" },
					provider: org,
					offers: { "@type": "Offer", price: PRICE_PER_LEG, priceCurrency: "VND", url: `${base}${canonical}` },
				},
				crumbs([["Trang chủ", "/"], [c.name, canonical]]),
			],
		};
	}

	return { title: SITE_NAME, description: DEFAULT_DESCRIPTION, path };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function headTags(m: PageMeta, base: string) {
	const url = `${base}${m.path}`;
	const image = m.image ?? `${base}/og.png`;
	const tags = [
		`<link rel="canonical" href="${esc(url)}">`,
		m.noindex ? `<meta name="robots" content="noindex, nofollow">` : `<meta name="robots" content="index, follow, max-image-preview:large">`,
		`<meta property="og:type" content="website">`,
		`<meta property="og:site_name" content="${SITE_NAME}">`,
		`<meta property="og:locale" content="vi_VN">`,
		`<meta property="og:title" content="${esc(m.title)}">`,
		`<meta property="og:description" content="${esc(m.description)}">`,
		`<meta property="og:url" content="${esc(url)}">`,
		`<meta property="og:image" content="${esc(image)}">`,
		...(m.image ? [] : [`<meta property="og:image:width" content="1200">`, `<meta property="og:image:height" content="630">`]),
		`<meta property="og:image:alt" content="${esc(m.title)}">`,
		`<meta name="twitter:card" content="summary_large_image">`,
		`<meta name="twitter:title" content="${esc(m.title)}">`,
		`<meta name="twitter:description" content="${esc(m.description)}">`,
		`<meta name="twitter:image" content="${esc(image)}">`,
	];
	// JSON trong <script>: đổi "<" để chữ trong tên concert không thể đóng thẻ script
	for (const ld of m.jsonLd ?? []) tags.push(`<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>`);
	return tags.join("\n\t\t");
}

/** Trang HTML: lấy index.html từ file tĩnh, chèn thẻ SEO của đúng trang. */
export async function renderPage(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
	const url = new URL(req.url);
	const base = siteBase(env, url);
	// Luôn lấy bản index.html đầy đủ (không gửi kèm If-None-Match: mỗi trang có HTML khác nhau)
	const shell = await env.ASSETS.fetch(new Request(new URL("/", url)));
	if (!shell.ok || !(shell.headers.get("Content-Type") ?? "").includes("text/html")) return shell;

	const path = url.pathname;
	// Dữ liệu gói sẵn: khoá là đúng đường dẫn API mà app gọi (xem hooks/use-api.ts)
	const boot: Record<string, unknown> = { "/config": siteConfig(env) };
	let book: ConcertSeo | null | undefined;
	const bookMatch = BOOK.exec(path);
	if (path === "/") {
		const got = await withDb(env, ctx, (db) => Promise.all([publicConcerts(db), publicPickupPoints(db)]));
		if (got) [boot["/concerts"], boot["/pickup-points"]] = got;
	} else if (bookMatch && !PRIVATE.some((r) => r.test(path))) {
		const code = decodeURIComponent(bookMatch[1]);
		const got = await withDb(env, ctx, (db) => Promise.all([publicConcert(db, code), publicPickupPoints(db)]));
		if (got) {
			book = got[0];
			if (got[0]) boot[`/concerts/${code}`] = got[0];
			boot["/pickup-points"] = got[1];
		}
	}
	const m = pageMeta(path, base, book);
	const headers = new Headers(shell.headers);
	headers.delete("ETag");
	headers.delete("Content-Length");
	for (const [k, v] of Object.entries(HTML_HEADERS)) headers.set(k, v);
	if (m.noindex) headers.set("X-Robots-Tag", "noindex, nofollow");

	const html = new HTMLRewriter()
		.on("title", { element: (el) => void el.setInnerContent(m.title) })
		.on('meta[name="description"]', { element: (el) => void el.setAttribute("content", m.description) })
		.on("head", { element: (el) => void el.append(`\t${headTags(m, base)}\n\t`, { html: true }) })
		.on("body", {
			element: (el) =>
				void el.append(
					`<script id="xgv-data" type="application/json">${JSON.stringify(boot).replace(/</g, "\\u003c")}</script>`,
					{ html: true },
				),
		})
		.transform(new Response(shell.body, { headers }));
	return new Response(html.body, { status: m.status ?? 200, headers });
}

export function robotsTxt(req: Request, env: Env): Response {
	const base = siteBase(env, new URL(req.url));
	const body = [
		"User-agent: *",
		"Allow: /",
		"Disallow: /admin",
		"Disallow: /api/",
		"Disallow: /phu-xe/",
		"Disallow: /dd/",
		"Disallow: /thanh-toan/",
		"",
		`Sitemap: ${base}/sitemap.xml`,
		"",
	].join("\n");
	return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}

export async function sitemapXml(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
	const base = siteBase(env, new URL(req.url));
	const list = (await withDb(env, ctx, publicConcerts)) ?? [];
	const now = today();
	const urls: [string, string][] = [
		["/", "daily"],
		...list.filter((c) => c.endDate >= now).map((c): [string, string] => [`/book/${encodeURIComponent(c.code)}`, "daily"]),
		["/huong-dan", "monthly"],
		["/tra-cuu", "yearly"],
	];
	const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([p, f]) => `\t<url><loc>${esc(base + p)}</loc><changefreq>${f}</changefreq></url>`).join("\n")}
</urlset>
`;
	return new Response(body, {
		headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" },
	});
}
