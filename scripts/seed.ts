/**
 * Nạp dữ liệu mẫu (chạy được nhiều lần, phần nào đã có thì bỏ qua):
 *   npm run db:seed
 * Mật khẩu tài khoản mới được ghi vào staff-passwords.local.txt (không commit).
 * Toạ độ điểm đón là ước lượng, cần kiểm tra lại trước khi mở bán thật.
 */
import { appendFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../src/worker/db/schema.ts";
import { hashPassword } from "../src/worker/lib/password.ts";

if (!process.env.DATABASE_URL && existsSync(".dev.vars")) process.loadEnvFile(".dev.vars");
const client = postgres(process.env.DATABASE_URL!, { max: 1 });
const db = drizzle(client, { schema, casing: "snake_case" });

const maps = (lat: number, lng: number) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
const vn = (s: string) => new Date(`${s}+07:00`);

const POINTS: [district: string, name: string, address: string, lat: number, lng: number][] = [
	["Hoàn Kiếm", "Nhà hát Lớn Hà Nội", "1 Tràng Tiền, Hoàn Kiếm", 21.0245, 105.8576],
	["Đống Đa", "Cổng ĐH Thủy Lợi", "175 Tây Sơn, Đống Đa", 21.0075, 105.8247],
	["Đống Đa", "Vincom Nguyễn Chí Thanh", "54A Nguyễn Chí Thanh, Đống Đa", 21.0236, 105.8105],
	["Đống Đa", "Ngã tư Ô Chợ Dừa", "Ngã tư Xã Đàn – Hào Nam, Đống Đa", 21.0189, 105.8297],
	["Hai Bà Trưng", "Vincom Bà Triệu", "191 Bà Triệu, Hai Bà Trưng", 21.0115, 105.8494],
	["Hai Bà Trưng", "Cổng ĐH Bách Khoa", "1 Đại Cồ Việt, Hai Bà Trưng", 21.0071, 105.843],
	["Hai Bà Trưng", "Times City", "458 Minh Khai, Hai Bà Trưng", 20.9953, 105.8681],
	["Thanh Xuân", "Royal City", "72 Nguyễn Trãi, Thanh Xuân", 21.0028, 105.8155],
	["Cầu Giấy", "Cổng ĐH Quốc Gia", "144 Xuân Thủy, Cầu Giấy", 21.0379, 105.7826],
	["Cầu Giấy", "Công viên Cầu Giấy", "Đường Duy Tân, Cầu Giấy", 21.0294, 105.793],
	["Ba Đình", "Lotte Center", "54 Liễu Giai, Ba Đình", 21.0318, 105.8122],
	["Tây Hồ", "Lotte Mall Tây Hồ", "683 Lạc Long Quân, Tây Hồ", 21.0764, 105.8125],
	["Hoàng Mai", "Bến xe Giáp Bát", "Giải Phóng, Hoàng Mai", 20.9806, 105.8413],
	["Hà Đông", "Aeon Mall Hà Đông", "Dương Nội, Hà Đông", 20.9895, 105.7517],
	["Nam Từ Liêm", "Keangnam Landmark 72", "Phạm Hùng, Nam Từ Liêm", 21.017, 105.7838],
	["Bắc Từ Liêm", "Cổng ĐH Mỏ – Địa chất", "18 Phố Viên, Bắc Từ Liêm", 21.0717, 105.7735],
	["Long Biên", "Aeon Mall Long Biên", "27 Cổ Linh, Long Biên", 21.0272, 105.8995],
	["Long Biên", "Vincom Long Biên", "Vinhomes Riverside, Long Biên", 21.0477, 105.9156],
	["Hưng Yên", "Ecopark – Cổng chính", "Văn Giang, Hưng Yên", 20.9566, 105.9334],
];

const STAFF = [
	{ name: "Admin", email: "admin@xeghepvat.vn", role: "admin" as const, referralCode: null },
	{ name: "Thắm", email: "tham@xeghepvat.vn", role: "sale" as const, referralCode: "tham" },
	{ name: "Vân Anh", email: "vananh@xeghepvat.vn", role: "sale" as const, referralCode: "vananh" },
];

async function main() {
	// Nhân sự
	const existingStaff = await db.select().from(schema.staff);
	const lines: string[] = [];
	for (const s of STAFF) {
		if (existingStaff.some((x) => x.email === s.email)) continue;
		const password = randomBytes(9).toString("base64url");
		await db.insert(schema.staff).values({ ...s, passwordHash: await hashPassword(password) });
		lines.push(`${s.name}\t${s.email}\t${password}`);
	}
	if (lines.length) {
		appendFileSync("staff-passwords.local.txt", lines.join("\n") + "\n");
		console.log(`Tạo ${lines.length} tài khoản, mật khẩu ghi trong staff-passwords.local.txt`);
	}
	const staffRows = await db.select().from(schema.staff);
	const byCode = (code: string) => staffRows.find((s) => s.referralCode === code)!.id;

	// Mã giảm giá riêng
	const existingVouchers = await db.select().from(schema.vouchers);
	for (const [code, owner] of [
		["THAM10", "tham"],
		["VANANH10", "vananh"],
	] as const) {
		if (existingVouchers.some((v) => v.code === code)) continue;
		await db
			.insert(schema.vouchers)
			.values({ code, discountType: "amount", discountValue: 10_000, ownerStaffId: byCode(owner) });
	}

	// Điểm đón
	if (!(await db.select().from(schema.pickupPoints).limit(1)).length) {
		await db.insert(schema.pickupPoints).values(
			POINTS.map(([district, name, address, lat, lng], i) => ({
				district,
				name,
				address,
				lat,
				lng,
				mapsUrl: maps(lat, lng),
				routeCluster: district,
				sortOrder: i,
			})),
		);
		console.log(`Tạo ${POINTS.length} điểm đón`);
	}

	// Concert mẫu theo design
	if (!(await db.select().from(schema.concerts).limit(1)).length) {
		const concerts = [
			{
				code: "ABC27",
				name: "Concert ABC 2027",
				venue: "SVĐ Mỹ Đình",
				days: ["2027-01-09", "2027-01-10"],
				closes: "2027-01-08T20:00:00",
				capacity: 200,
			},
			{
				code: "HSF27",
				name: "Hanoi Summer Fest",
				venue: "Công viên Yên Sở",
				days: ["2027-01-24"],
				closes: "2027-01-23T20:00:00",
				capacity: 100,
			},
		];
		for (const c of concerts) {
			const [row] = await db
				.insert(schema.concerts)
				.values({
					code: c.code,
					name: c.name,
					venue: c.venue,
					startDate: c.days[0],
					endDate: c.days[c.days.length - 1],
					bookingOpensAt: new Date(Date.now() - 86_400_000),
					bookingClosesAt: vn(c.closes),
					changeDeadline: vn(c.closes),
					holdMinutes: 10,
					published: true,
				})
				.returning({ id: schema.concerts.id });
			await db.insert(schema.tripLegs).values(
				c.days.flatMap((day, i) => [
					{ concertId: row.id, dayNumber: i + 1, direction: "outbound" as const, shift: "morning" as const, departAt: vn(`${day}T09:00:00`), capacity: c.capacity },
					{ concertId: row.id, dayNumber: i + 1, direction: "outbound" as const, shift: "afternoon" as const, departAt: vn(`${day}T13:00:00`), capacity: c.capacity },
					{ concertId: row.id, dayNumber: i + 1, direction: "return" as const, shift: "evening" as const, departAt: vn(`${day}T22:30:00`), capacity: c.capacity },
				]),
			);
		}
		console.log(`Tạo ${concerts.length} concert mẫu`);
	}
	await client.end();
}

main().catch(async (err) => {
	console.error(err);
	await client.end();
	process.exit(1);
});
