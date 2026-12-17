# Xe Ghép VAT – hướng dẫn cho Claude

Đọc `docs/PLAN.md` trước khi làm bất cứ việc gì. Đó là nguồn sự thật về tính năng, quy tắc nghiệp vụ, dữ liệu và công nghệ.
Giao diện mẫu nằm trong `designs/` (HTML + Tailwind xuất từ Google Stitch, mỗi màn hình một file). Dùng làm mẫu nhìn, không chép nguyên.

## Công nghệ (không tự ý đổi)
- Một repo, một Cloudflare Worker: FE React + Vite + TypeScript trong `src/react-app`, BE Hono trong `src/worker`, kiểu dùng chung trong `src/shared`.
- Tailwind CSS + shadcn/ui, font Be Vietnam Pro, icon Lucide, chuyển động bằng Motion.
- PostgreSQL trên Neon (Singapore), Drizzle ORM, migration trong `drizzle/`.
- Giữ ghế: Durable Object mỗi chặng. Điểm danh trực tiếp: Durable Object mỗi xe + WebSocket.
- Không dùng Next.js, không dùng Vercel.

## Màu sắc (đỏ mận)
- Chính `#BE123C`, đậm `#9F1239`, viền `#FECDD3`, nền nhạt `#FFF1F2`
- Chữ `#18181B`, chữ phụ `#71717A`, viền mảnh `#F4F4F5`
- Xanh `#16A34A` chỉ cho "Đã thanh toán", "Đã điểm danh"
- Vàng cam `#D97706` (nền `#FFFBEB`) chỉ cho trạng thái chờ, ví dụ "Chờ thanh toán"
Khai báo thành biến màu Tailwind (`primary`, `primary-dark`, `primary-light`, `primary-soft`), không viết mã màu cứng trong component.

## Quy tắc nghiệp vụ quan trọng
- Giá cố định: 100.000đ/khách/chiều, 200.000đ hai chiều. Không phụ phí.
- Người phụ trách đơn: link giới thiệu bấm sau cùng thắng và khách chuyển sang người đó; không có link thì giữ người đang giữ khách (theo SĐT); không có gì thì là "Chung". Đơn cũ giữ nguyên người cũ.
- Điểm danh: theo SĐT người đặt, một lần cho cả đơn; chỉ khớp khi đơn đã thanh toán và được xếp vào đúng xe của chặng đó; mở từ 2 giờ trước giờ chạy.
- Xe là xe thuê 16 / 29 / 45 chỗ, nhập theo từng chặng.

## Cách làm việc
- Làm theo từng giai đoạn trong PLAN.md, mỗi lần một tính năng nhỏ. Không viết cả app trong một lần.
- Trước khi code một tính năng: nêu ngắn gọn sẽ làm gì, file nào thay đổi.
- Sau khi code: chạy `npm run build` và test; sửa hết lỗi TypeScript trước khi báo xong.
- Mọi chữ hiển thị bằng tiếng Việt. Tiền định dạng `100.000đ`.
- Ưu tiên điện thoại trước (390px), rồi iPad (834px), rồi máy tính (1440px).
- Không commit `.dev.vars`, `.env` hay bất kỳ mật khẩu / khoá API nào.
- Mỗi thay đổi bảng dữ liệu phải có file migration Drizzle.

## Luôn cập nhật trang hướng dẫn (quan trọng)
Có 2 trang hướng dẫn kèm ảnh chụp màn hình: khách hàng (`src/react-app/pages/guide.tsx`, đường dẫn `/huong-dan`) và quản trị (`src/react-app/pages/admin/guide.tsx`, mục Hướng dẫn trong admin).
Mỗi khi thêm, sửa hay bỏ một tính năng, hoặc đổi chữ trên nút, ô nhập, menu, cách bố trí màn hình, thì trong cùng lần thay đổi đó phải:
- Sửa nội dung các bước liên quan trong trang hướng dẫn (khách và/hoặc admin). Tính năng mới thì thêm phần hoặc bước mới, kèm vai trò được dùng.
- Chụp lại ảnh các màn hình đã đổi, lưu dạng `.webp` vào `public/huong-dan/khach/` hoặc `public/huong-dan/admin/`. Số tròn màu cam trên ảnh phải khớp với số trong chữ hướng dẫn.
- Chạy lại bước tạo `src/react-app/lib/guide-images.ts` (khai báo kích thước ảnh) và xoá ảnh không còn dùng.
- Ảnh chụp dùng dữ liệu mẫu, không chụp dữ liệu khách thật (tên, SĐT).
Chưa cập nhật hướng dẫn thì chưa được coi là xong.
