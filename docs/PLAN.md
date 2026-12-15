# Kế hoạch dự án Xe Ghép VAT

Dec 15, 2026 @phuc

## Tổng quan

Xe Ghép VAT là web đặt xe ghép đi concert ở Hà Nội, có đủ tính năng như ConcertDe, cộng thêm hai tính năng riêng: điểm danh theo từng xe bằng số điện thoại, và chia khách theo người giới thiệu (Thắm hoặc Vân Anh).

Mục tiêu bản đầu tiên (MVP):

- Khách tự đặt chuyến, chọn điểm đón, thanh toán VietQR và nhận vé qua email mà không cần nhắn tin qua lại.
- Hệ thống tự xác nhận khi tiền về, không phải đối soát tay.
- Mỗi xe có danh sách khách và điểm danh được ngay tại điểm đón.
- Thắm và Vân Anh mỗi người có link riêng; đơn đặt qua link của ai thì tính cho người đó.
- Bạn (chủ dự án) xem được toàn bộ đơn, doanh thu và doanh thu của từng người.

Đề xuất làm bản đầu trong khoảng 7 tuần, kịp mở bán cho một concert cụ thể trước hạn của nó.

## Tính năng cho khách (giống ConcertDe)

Phần này làm theo đúng luồng ConcertDe đang chạy, vì luồng đó đã được khách quen dùng.

| Trang | Tính năng |
| --- | --- |
| Trang chủ | Banner, danh sách concert đang mở bán (ngày, địa điểm, giá từ, hạn đặt), danh sách điểm đón theo quận, 3 bước đặt xe, chân trang liên hệ |
| Đặt xe – Bước 1: Chọn chuyến | Mỗi ngày concert có chiều đi (ca sáng, ca chiều) và chiều về (ca tối); chọn điểm đón/trả cho từng chặng; số khách 1–20; tóm tắt giá cập nhật ngay |
| Tìm điểm đón gần nhất | Gõ địa chỉ có gợi ý, chọn trên bản đồ hoặc dùng vị trí hiện tại; liệt kê điểm gần nhất kèm khoảng cách |
| Đặt xe – Bước 2: Thông tin khách | Họ tên, số điện thoại, email nhận vé (bắt buộc); mã giảm giá; tên Zalo, link Facebook (không bắt buộc) |
| Đặt xe – Bước 3: Thanh toán | Mã VietQR riêng cho đơn, đếm ngược giữ chỗ 10 phút, tự chuyển sang "Đã thanh toán" khi tiền về, gửi vé qua email |
| Tra cứu vé | Nhập số điện thoại + mã đơn để xem giờ chạy, điểm đón, biển số xe, tên và số tài xế |
| Chat hỗ trợ | Yêu cầu đổi vé, liên hệ admin (bản đầu có thể chỉ là nút mở Zalo/Messenger) |

Giá cố định cho mọi concert và mọi điểm đón: **100.000 đ/khách một chiều, 200.000 đ/khách hai chiều**, không phụ phí hay chi phí phát sinh nào. Tổng tiền = 100.000 đ × số chặng × số khách, trừ mã giảm giá nếu có. Mỗi concert chỉ cần đặt hạn đặt xe và hạn đổi vé.

## Giao diện và hiệu ứng

Phong cách đơn giản, hiện đại, nền trắng với đỏ làm màu nhấn và đỏ rất nhạt làm nền phụ. Nhiều khoảng trắng, góc bo tròn, bóng đổ rất nhẹ; hiệu ứng mượt nhưng không rườm, và giữ 60 khung hình/giây trên điện thoại Android tầm trung.

| Vai trò màu | Mã màu | Dùng cho |
| --- | --- | --- |
| Đỏ mận (màu chính) | `#BE123C` | Nút chính, giá tiền, liên kết, trạng thái đang chọn; chữ trắng trên nền này tương phản 6,3:1, rất dễ đọc |
| Đỏ mận đậm | `#9F1239` | Nút khi rê chuột hoặc nhấn, tiêu đề nhấn |
| Hồng mận nhạt | `#FECDD3` | Viền ô đang chọn, thanh tiến trình |
| Hồng mận rất nhạt | `#FFF1F2` | Nền khối nổi bật, nền thẻ đã chọn, nền trang phụ |
| Trắng | `#FFFFFF` | Nền chính, thẻ |
| Chữ chính | `#18181B` | Nội dung |
| Chữ phụ | `#71717A` | Ghi chú, ngày giờ |
| Xanh lá | `#16A34A` | Chỉ dùng cho "Đã thanh toán", "Đã điểm danh" |

Font Be Vietnam Pro (dấu tiếng Việt đẹp), bo góc 12–16 px, icon nét mảnh Lucide.

| Màn hình | Hiệu ứng và tính năng giao diện |
| --- | --- |
| Trang chủ | Các khối nội dung hiện dần khi cuộn; đồng hồ đếm ngược tới concert và tới hạn đặt; danh sách concert vuốt ngang; thẻ concert nổi nhẹ lên khi rê chuột; thanh "còn X chỗ" chạy dần |
| Chọn chuyến | Nút chọn ca chuyển trạng thái mượt; tổng tiền nhảy số khi đổi lựa chọn; trên điện thoại, tóm tắt chuyến là một tấm kéo lên từ dưới; bản đồ điểm đón có ghim bật lên và bay tới điểm gần nhất |
| Thông tin khách | Báo lỗi ngay khi gõ; tự định dạng số điện thoại; chuyển bước bằng hiệu ứng trượt |
| Thanh toán | Mã QR hiện ra cùng vòng đếm ngược 10 phút; tiền về thì pháo giấy bung, vé lật ra mặt có mã, điện thoại rung nhẹ |
| Vé và tra cứu | Vé dạng thẻ đẹp, lưu được thành ảnh; cài web ra màn hình chính như một ứng dụng (PWA) |
| Điểm danh | Một ô nhập, một nút lớn; thành công thì hiện dấu tích động và rung; sai xe thì hiện thẻ chỉ sang biển số đúng |
| Màn hình phụ xe | Bộ đếm 18/22 nhảy số; tên khách vừa điểm danh trượt vào danh sách; xe đủ người thì đổi màu |
| Quản trị | Biểu đồ doanh thu động; kéo thả khách giữa các xe; bảng lọc nhanh; phím tắt |
| Chung | Chuyển trang mượt; khung xương mờ khi đang tải; thông báo bật góc màn hình; cuộn mượt |

Thư viện giao diện (tất cả miễn phí, kể cả dùng cho kinh doanh):

| Việc | Thư viện |
| --- | --- |
| Chuyển động giao diện (nút, thẻ, chuyển bước, danh sách) | Motion (trước đây là Framer Motion) |
| Hiệu ứng hiện dần khi cuộn | Motion (dùng chung, không cần thêm GSAP) |
| Biểu tượng động (dấu tích, đang tải) | Lottie (dotLottie) |
| Pháo giấy | canvas-confetti |
| Cuộn mượt, vuốt ngang | Lenis, Embla Carousel |
| Tấm kéo từ dưới, thông báo | Vaul, Sonner |
| Kéo thả xếp xe, biểu đồ | dnd-kit, Recharts |

Quy tắc để nhiều hiệu ứng mà vẫn mượt:

- Chỉ tạo chuyển động bằng dịch chuyển và độ mờ, phần việc mà card đồ hoạ điện thoại xử lý nhẹ.
- Thư viện nặng chỉ tải ở trang cần: Lottie, biểu đồ và kéo thả chỉ ở trang dùng tới; trang đặt xe và điểm danh giữ nhẹ để mở tức thì.
- Máy yếu hoặc người dùng bật "giảm chuyển động" thì tự tắt hiệu ứng nặng, giữ hiệu ứng nhẹ.
- Mỗi hiệu ứng được thử trên một máy Android giá rẻ trước khi giữ lại.

Quy trình: thiết kế bản mẫu giao diện và hiệu ứng chính trong 2 tuần đầu, duyệt xong mới code.

## Tính năng mới: điểm danh theo xe

Mỗi xe của mỗi chặng có một link và mã QR riêng; khách nhập số điện thoại của mình, và chỉ khi số đó nằm trong một đơn đã thanh toán được xếp vào đúng xe này thì mới điểm danh được.

*Diagram: Chỉ số điện thoại có vé trên đúng xe mới được điểm danh (luồng điểm danh · 1 bước kiểm tra, 3 kết quả)*

Điều kiện để làm được: trước giờ chạy, admin xếp khách vào xe. Hệ thống tự chia theo điểm đón và tuyến, admin kéo thả chỉnh lại khi cần.

Phía khách:

1. Phụ xe dán hoặc giơ mã QR của xe; link dạng `xeghepvat.vn/dd/AB12`.
2. Khách nhập số điện thoại. Hệ thống tự chuẩn hoá số (bỏ +84, dấu cách).
3. Khớp: hiện tên đã che bớt (Ng\*\*\* T\*\*\* Anh) và số khách trong đơn. Đơn nhiều người: một lần điểm danh tính cho cả nhóm trong đơn.
4. Đã điểm danh trước đó: báo lại giờ đã điểm danh, không tính hai lần.

Phía phụ xe và tài xế (màn hình riêng, đăng nhập bằng mã PIN của xe):

- Danh sách khách của xe, ai đã và chưa điểm danh, bộ đếm như 18/22.
- Nút gọi điện nhanh cho người chưa tới.
- Điểm danh hộ cho khách hết pin hoặc mất mạng.
- Chiều đi và chiều về điểm danh riêng, để chiều về không bỏ sót ai.

Chống lạm dụng: không bao giờ hiện danh sách khách cho người ngoài; tối đa 5 lần thử mỗi phút trên một máy; chỉ mở điểm danh từ 2 giờ trước giờ chạy đến khi xe chạy.

Đơn có nhiều khách: chỉ cần số điện thoại của người đặt. Ai trong nhóm nhập số đó cũng điểm danh được cho cả đơn; danh sách xe ghi rõ cả đơn có bao nhiêu người.

## Tính năng mới: khách thuộc người giới thiệu

Thắm và Vân Anh mỗi người có một mã giới thiệu riêng; đơn nào đặt qua link chứa mã của ai thì đơn và khách đó được ghi cho người ấy, và hệ thống lưu lại để tính doanh thu.

| Thành phần | Cách làm |
| --- | --- |
| Mã giới thiệu | `tham`, `vananh` (admin thêm được người mới sau này) |
| Link chia sẻ | `xeghepvat.vn/?ref=tham` cho trang chủ, `xeghepvat.vn/book/GDA41?ref=tham` cho một concert; mỗi link có sẵn mã QR để đăng story |
| Ghi nhớ mã | Khách bấm link, web lưu mã trong trình duyệt 30 ngày, nên khách lướt trang khác rồi quay lại đặt vẫn tính đúng người |
| Ghi vào đơn | Lúc tạo đơn, mã được gửi kèm; server kiểm tra mã hợp lệ rồi lưu người phụ trách vào đơn. Khách không thấy và không sửa được |
| Mã giảm giá riêng | Mỗi người có mã giảm giá riêng (ví dụ THAM10); khách quên dùng link nhưng nhập mã này thì đơn vẫn tính cho người đó |
| Đơn không có mã | Tính là khách chung (của bạn), hoặc admin gán tay cho Thắm/Vân Anh |
| Đổi người phụ trách | Chỉ admin chính đổi được; mỗi lần đổi lưu lại ai đổi, lúc nào, từ ai sang ai |

Quy tắc ghi nhận đã chốt:

1. **Có link:** đơn tính cho người sở hữu link khách bấm gần nhất. Nếu khách bấm link của Thắm rồi sau đó bấm link của Vân Anh, đơn tính cho Vân Anh, và từ đó khách thuộc Vân Anh.
2. **Không có link:** khách đặt thẳng thì đơn tính cho người đang giữ khách đó (tìm theo số điện thoại).
3. **Khách mới, không có link, không có mã giảm giá:** đơn là khách chung, admin gán sau nếu cần.

Nói ngắn gọn: link mới nhất luôn thắng; không có link thì giữ người cũ.

Trang thống kê cho cả nhóm, ai cũng xem được: số đơn, số khách và doanh thu theo từng concert, chia theo Thắm / Vân Anh / chung. Không tính hoa hồng. Mỗi người có thêm danh sách khách của mình (tên, SĐT, Zalo) để chăm sóc.

## Trang quản trị và phân quyền

Trang quản trị có bốn vai trò: bạn là admin chính thấy và sửa được mọi thứ, Thắm và Vân Anh quản lý khách của mình, phụ xe chỉ dùng màn hình điểm danh.

| Vai trò | Được làm gì |
| --- | --- |
| Admin chính (bạn) | Tạo concert, chặng, điểm đón; nhập xe thuê và tài xế cho từng chặng; xếp khách vào xe; xem mọi đơn và doanh thu theo từng người; đổi người phụ trách đơn; hoàn tiền; tạo mã giảm giá; thêm tài khoản |
| Thắm, Vân Anh | Lấy link và QR giới thiệu; xem đơn và doanh thu của cả nhóm; xem danh sách khách của mình; tạo đơn hộ khách (tự tính cho mình); xử lý đổi vé của khách mình |
| Phụ xe / tài xế | Vào màn hình xe bằng mã PIN; xem danh sách khách của xe; điểm danh hộ; gọi khách |
| Khách | Đặt xe, tra cứu vé, tự điểm danh |

Các màn hình quản trị cần có:

1. Tổng quan: doanh thu hôm nay và theo concert, chia theo Thắm / Vân Anh / chung.
2. Concert: tạo, mở và đóng bán, số ghế còn.
3. Đơn hàng: lọc theo trạng thái, concert, người phụ trách; xem chi tiết, đổi vé, huỷ, hoàn tiền.
4. Xếp xe: mỗi chặng nhập xe thuê (nhà xe, loại 16 / 29 / 45 chỗ, biển số, tài xế); hệ thống gợi ý cần mấy xe loại nào theo số khách rồi chia khách vào xe; in hoặc xuất danh sách; tạo QR điểm danh.
5. Điểm danh trực tiếp: tất cả xe của một chặng trên một màn hình, xe nào đủ người, xe nào còn thiếu.
6. Khách hàng: danh sách theo SĐT, lịch sử đặt, thuộc ai.
7. Xuất Excel đơn và doanh thu để đối soát.

## Công nghệ đề xuất

Kiến trúc được thiết kế để chịu 100.000 người dùng cùng lúc mà vẫn mượt: giao diện React tĩnh phục vụ từ mạng CDN của Cloudflare, API Hono (TypeScript) chạy trên Cloudflare Workers, phần giữ ghế và điểm danh trực tiếp chạy trên Durable Objects, dữ liệu PostgreSQL trên Neon (Singapore). Tháng vắng chạy miễn phí; tháng có concert lớn trả theo mức dùng.

| Phần | Công nghệ | Vì sao chịu được tải lớn |
| --- | --- | --- |
| Web khách + quản trị | React + Vite + TypeScript, Tailwind CSS, shadcn/ui, font Be Vietnam Pro | File tĩnh nằm sẵn trên máy chủ Cloudflare ở Hà Nội và TP.HCM; 100.000 người mở cùng lúc không chạm tới máy chủ của mình |
| Backend API | Hono (TypeScript) trên Cloudflare Workers | Tự nhân bản trên toàn mạng Cloudflare, không giới hạn số request mỗi giây |
| Dữ liệu ít đổi (concert, chặng, điểm đón) | Lưu đệm (cache) ở Cloudflare, làm mới khi admin sửa | Phần lớn lượt xem không đụng tới database |
| Giữ ghế khi đặt | Mỗi chặng một Durable Object đếm ghế còn lại | Không bao giờ bán quá số ghế, không khoá cả database khi hàng nghìn người cùng đặt |
| Cơ sở dữ liệu | PostgreSQL trên Neon (Singapore) + Hyperdrive gom kết nối, Drizzle ORM | Tự tăng cấu hình khi đông; Hyperdrive tránh mở hàng nghìn kết nối cùng lúc |
| Điểm danh trực tiếp | Mỗi xe một Durable Object, màn hình phụ xe nhận cập nhật qua WebSocket | Khách bấm là màn hình phụ xe đổi ngay, không phải tải lại liên tục |
| Thanh toán | Ảnh mã VietQR + webhook PayOS hoặc SePay, xử lý qua hàng đợi (Cloudflare Queues) | Tiền về dồn dập vẫn xử lý đủ, không mất giao dịch |
| Gửi vé | Email qua Resend, đẩy vào hàng đợi | Gửi dần, không làm chậm lúc thanh toán |
| Đăng nhập quản trị | Better Auth chạy trong API |  |
| Bản đồ, tìm địa chỉ | Leaflet + OpenStreetMap; Goong hoặc Nominatim | Ảnh bản đồ tải từ máy chủ bên ngoài, không tốn tài nguyên của mình |
| Việc định kỳ | Cron Triggers của Workers | Huỷ đơn quá 10 phút, đánh thức database trước giờ cao điểm |
| Giám sát | Workers Logs + cảnh báo khi lỗi tăng | Biết ngay khi có sự cố lúc đông |

Không dùng Next.js trên Vercel vì gói Hobby miễn phí của Vercel chỉ cho dùng cá nhân, phi thương mại. Next.js chạy trên Cloudflare thì dễ vượt giới hạn 3 MB mỗi Worker của gói free. Tách web tĩnh và API nhỏ giúp tránh được cả hai vấn đề.

## Hiệu năng với 100.000 người cùng lúc

Mục tiêu: 100.000 người dùng cùng lúc, mọi thao tác của khách phản hồi dưới 0,5 giây, và được kiểm chứng bằng test tải trước khi mở bán.

| Khoảnh khắc đông nhất | Ước tính tải | Cách xử lý |
| --- | --- | --- |
| Mở bán concert hot | 100.000 người vào trong 10 phút, khoảng 1.000–2.000 request/giây | Trang và dữ liệu concert lấy từ cache; chỉ bước giữ ghế và tạo đơn chạm tới Durable Object và database |
| Điểm danh | Khoảng 3.500 xe, vài trăm lượt điểm danh mỗi giây lúc cao điểm | Mỗi lượt là một truy vấn có chỉ mục theo SĐT; màn hình phụ xe nhận cập nhật qua WebSocket thay vì tải lại |
| Tiền về dồn dập | Hàng nghìn webhook trong vài phút | Đẩy vào hàng đợi, xử lý lần lượt, chống trùng giao dịch |

Những việc làm khách thấy mượt:

- Bấm nút là giao diện đổi ngay, server xác nhận sau; mạng chập chờn thì tự gửi lại.
- Trang đặt xe và điểm danh tải dưới 200 KB; hiệu ứng nặng của trang chủ tải sau khi nội dung đã hiện; ảnh nén WebP; chỉ tải bản đồ khi khách mở.
- Database được đánh thức và nâng cấu hình trước giờ mở bán và giờ điểm danh.

Kiểm chứng: trước khi mở bán, chạy test tải bằng k6 giả lập 100.000 người đặt và điểm danh; chỉ mở bán khi 95% thao tác dưới 0,5 giây và không có lỗi.

Mức tải này vượt xa giới hạn gói miễn phí (100.000 request/ngày của Cloudflare, 100 CU-giờ/tháng của Neon), nên tháng có concert lớn phải bật gói trả phí (xem chi phí bên dưới).

## Tổ chức code và tự động deploy

FE và BE nằm chung một repo GitHub và được deploy chung thành một Cloudflare Worker; mỗi lần push lên nhánh `main`, Cloudflare tự build và đưa bản mới lên web.

```
xe-ghep-vat/
├── src/
│   ├── react-app/     FE: giao diện React (khách, admin, điểm danh)
│   ├── worker/        BE: API Hono (/api/...)
│   └── shared/        kiểu dữ liệu TypeScript dùng chung
├── drizzle/           file migration database
├── wrangler.json      cấu hình Cloudflare
└── package.json
```

Request tới `/api/...` do Hono xử lý; mọi đường dẫn khác trả về giao diện React đã build sẵn. Chung một repo giúp FE và BE luôn lên cùng phiên bản, dùng chung kiểu dữ liệu, không cần cấu hình CORS và chỉ có một nơi quản lý biến bí mật. Chỉ tách repo khi có nhóm FE và BE riêng hoặc có thêm app điện thoại dùng chung API.

Các bước khởi tạo:

1. Cài Node.js 20+ và Git; tạo tài khoản GitHub, Cloudflare, Neon.
2. Tạo dự án từ mẫu Hono + React + Vite của Cloudflare: `npm create cloudflare@latest -- xe-ghep-vat --template=cloudflare/templates/vite-react-template`, rồi cài Tailwind CSS và shadcn/ui.
3. Tạo repo GitHub `xe-ghep-vat` và push nhánh `main`. File `.gitignore` phải có `.dev.vars` và `.env`.
4. Trên Cloudflare: Workers & Pages → Create → Import a repository → chọn repo (chỉ cấp quyền đúng repo này). Build command `npm run build`, deploy command `npx wrangler deploy`.
5. Trên Neon: tạo project vùng Singapore, lấy connection string; lưu vào `.dev.vars` khi chạy máy mình và vào Secret `DATABASE_URL` của Worker trên Cloudflare.
6. Khi có tên miền: Worker → Settings → Domains & Routes → thêm `xeghepvat.vn`.

Quy ước làm việc:

| Việc | Cách làm |
| --- | --- |
| Bản thật | Nhánh `main`; push vào đây là web thật đổi sau vài phút |
| Tính năng mới | Nhánh riêng (ví dụ `feature/dat-xe`), mở pull request; Cloudflare tạo link xem thử riêng cho từng pull request |
| Đổi cấu trúc bảng | Chạy `npx drizzle-kit migrate` trước khi gộp vào `main`; sau này tự động hoá bằng GitHub Actions |
| Mật khẩu, khoá API | Chỉ lưu trong `.dev.vars` (máy mình) và Secrets trên Cloudflare, không bao giờ đẩy lên GitHub |

Việc code đầu tiên: API `/api/health` trả về `ok` để kiểm tra tự deploy; sau đó tạo các bảng theo phần Thiết kế dữ liệu; rồi đến trang chủ và bước 1 đặt xe từ giao diện Stitch.

## Thiết kế dữ liệu

Cần 14 bảng. Ba bảng ConcertDe không có là Xếp xe, Điểm danh và trường "người phụ trách" trên Khách và Đơn; chúng làm nên hai tính năng mới.

| Bảng | Trường chính |
| --- | --- |
| Concert | mã, tên, địa điểm, ngày bắt đầu/kết thúc, giờ mở/đóng đặt, hạn đổi vé, số phút giữ đơn (giá cố định 100.000 đ/chặng, không lưu theo concert), ảnh |
| Chặng (TripLeg) | concert, ngày thứ mấy, chiều (đi/về), ca, giờ chạy, sức chứa |
| Điểm đón (PickupPoint) | tên, địa chỉ, toạ độ, link Google Maps, cụm tuyến, thứ tự, cho đón, cho trả |
| Nhân sự (Staff) | tên, vai trò (admin, sale, phụ xe), mã giới thiệu |
| Khách (Customer) | SĐT (không trùng), tên, email, Zalo, Facebook, **người phụ trách**, ngày gắn |
| Đơn (Order) | mã đơn, khách, concert, số khách, tổng tiền, giảm giá, trạng thái, mã thanh toán, hạn giữ, **người phụ trách**, **nguồn** (link, mã giảm giá, admin gán, không có) |
| Chặng của đơn (OrderLeg) | đơn, chặng, điểm đón hoặc trả, đơn giá |
| Hành khách (Passenger) | đơn, tên (không bắt buộc, chỉ để in danh sách xe) |
| Xe (Vehicle) | xe thuê: nhà xe, loại (16 / 29 / 45 chỗ), biển số, tên và SĐT tài xế, giá thuê |
| **Xe của chặng** (VehicleRun) | chặng, xe, mã điểm danh (ví dụ AB12), mã PIN phụ xe |
| **Xếp xe** (SeatAssignment) | chặng của đơn, xe của chặng, số khách |
| **Điểm danh** (CheckIn) | xe của chặng, đơn (một lần cho cả nhóm), thời gian, cách (khách tự / phụ xe) |
| Thanh toán (Payment) | đơn, số tiền, mã giao dịch ngân hàng, thời gian, dữ liệu gốc từ webhook |
| Mã giảm giá (Voucher) | mã, giảm theo % hoặc số tiền, người sở hữu, số lần dùng tối đa, hạn |

Thêm một bảng nhật ký (AuditLog) ghi mọi thay đổi quan trọng: đổi người phụ trách, hoàn tiền, sửa giá, điểm danh hộ.

## Lộ trình và chi phí

Với một lập trình viên làm toàn thời gian, bản đầu mất khoảng 7 tuần (2 tuần cho thiết kế giao diện và hiệu ứng) và chỉ mở bán thật sau khi đã chạy thử một chuyến nội bộ.

*Diagram: Mở bán sau 7 tuần, khi chạy thử nội bộ ổn (lộ trình · 5 giai đoạn, 1 mốc mở bán)*

Nếu cần mở bán gấp: làm giai đoạn Đặt xe và link giới thiệu trước, xếp xe bằng Excel; điểm danh làm sau vì chỉ cần tới ngày xe chạy.

Chi phí chạy chia hai mức: tháng vắng chỉ tốn tiền tên miền, tháng có concert lớn khoảng 35–65 USD (khoảng 0,9–1,7 triệu đồng) để chịu được 100.000 người cùng lúc. Các con số là ước tính, cần đo lại sau lần test tải đầu tiên.

| Khoản | Tháng vắng | Tháng có concert lớn |
| --- | --- | --- |
| Tên miền .vn | vài trăm nghìn đến khoảng 1 triệu đồng/năm | như cũ |
| Cloudflare Workers | 0 đ (100.000 request/ngày) | 5 USD/tháng, gồm 10 triệu request/tháng, bỏ giới hạn theo ngày |
| Neon (database) | 0 đ (100 CU-giờ/tháng) | trả theo mức dùng, khoảng 0,106 USD/CU-giờ; ước 10–40 USD |
| Resend (email vé) | 0 đ (100 email/ngày) | 20 USD/tháng cho 50.000 email |
| Xác nhận chuyển khoản | 0 đ nếu admin tự xác nhận | với hàng nghìn đơn phải tự động: phí PayOS / SePay cần hỏi |
| Bản đồ, tìm địa chỉ | 0 đ | 0 đ nếu dùng Nominatim; Goong có thể tính phí khi vượt hạn mức |

Các gói trả phí bật và tắt theo tháng, nên chỉ trả tiền vào tháng có concert đông. Với 100.000 khách, tự xác nhận thanh toán là bắt buộc vì admin không thể bấm tay hàng nghìn đơn.

## Quyết định đã chốt và việc còn mở

Sáu điểm ảnh hưởng tới thiết kế đã được chốt; còn bốn việc cần trả lời trước khi bắt đầu tuần 2.

| Chủ đề | Đã chốt |
| --- | --- |
| Khách quay lại đặt, không qua link | Tính cho người đang giữ khách đó |
| Khách bấm link của nhiều người | Link bấm sau cùng thắng; khách chuyển sang người đó, các đơn cũ giữ nguyên người cũ |
| Xem doanh thu của nhau | Có, cả nhóm xem chung một trang thống kê |
| Hoa hồng | Không tính |
| Điểm danh đơn nhiều khách | Theo SĐT người đặt, một lần cho cả nhóm |
| Xe | Xe thuê theo chuyến, đủ các loại 16, 29, 45 chỗ |

Giá vé cũng đã chốt: 100.000 đ một chiều, 200.000 đ hai chiều, không phụ phí điểm đón và không chi phí phát sinh. Yêu cầu hiệu năng: mượt với 100.000 người dùng cùng lúc.

Việc còn mở:

- [ ] Concert đầu tiên muốn mở bán là concert nào và hạn mở bán là ngày nào?
- [ ] Tên miền muốn dùng (ví dụ xeghepvat.vn) và tài khoản ngân hàng nhận tiền đứng tên ai?
- [ ] Hỏi PayOS về phí; nếu mất phí thì bản đầu dùng cách admin bấm "Đã nhận tiền".
- [ ] Ai làm: tự làm, thuê ngoài, hay cần dựng bản mẫu trước?
