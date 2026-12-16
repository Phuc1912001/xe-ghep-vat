/** Trang hướng dẫn đặt xe cho khách: từng bước kèm ảnh chụp màn hình điện thoại. */
import { Link } from "react-router";
import { TITLES } from "@shared/seo";
import { GuideSectionView, GuideToc, Mark, Tip, Ui, type GuideSection } from "@/components/guide";
import { buttonVariants } from "@/components/ui/button";
import { usePageTitle } from "@/hooks/use-page-title";

const SECTIONS: GuideSection[] = [
	{
		id: "chon-chuyen",
		title: "Chọn chuyến xe",
		intro: "Giá cố định 100.000đ mỗi khách mỗi chiều, không phụ phí. Đặt được cho tối đa 20 khách trong một đơn.",
		steps: [
			{
				title: "Mở trang chủ, bấm “Đặt xe ngay”",
				img: "khach/01-trang-chu",
				imgAlt: "Trang chủ Xe Ghép VAT",
				body: (
					<>
						<p>
							Vào trang chủ Xe Ghép VAT rồi bấm nút <Ui>Đặt xe ngay</Ui>. Trang sẽ kéo xuống danh sách concert đang mở đặt xe.
						</p>
						<p className="text-muted-foreground">
							Nếu bạn được bạn bè hay nhân viên gửi link (có đuôi <code>?ref=…</code>), cứ mở link đó để đặt như bình thường.
						</p>
					</>
				),
			},
			{
				title: "Chọn concert bạn muốn đi",
				img: "khach/02-chon-concert",
				imgAlt: "Thẻ concert đang mở đặt xe",
				body: (
					<>
						<p>
							Mỗi concert có một thẻ: ngày diễn, địa điểm, số chỗ còn lại và hạn đặt xe. Bấm <Ui>Chọn chuyến</Ui> ở concert bạn muốn đi.
						</p>
						<ul>
							<li>
								<b>Đang mở bán</b>: đặt được ngay.
							</li>
							<li>
								<b>Sắp mở bán</b>: chưa đặt được, quay lại sau giờ mở bán.
							</li>
						</ul>
					</>
				),
			},
			{
				title: "Chọn ca chiều đi",
				img: "khach/03-chon-ca-di",
				imgAlt: "Chọn ca xe chiều đi",
				body: (
					<>
						<p>
							Mỗi ngày concert có các ca chiều đi (Hà Nội → concert) và chiều về (concert → Hà Nội). Bấm vào ca bạn muốn <Mark n={1} />. Ô đã chọn có viền đỏ
							và dấu tích.
						</p>
						<ul>
							<li>Dưới mỗi ca có số chỗ còn lại. Ca đã hết chỗ sẽ mờ đi và không bấm được.</li>
							<li>
								Chỉ đi một chiều? Chọn <Ui>Không đi</Ui> hoặc <Ui>Không về</Ui> cho chiều còn lại.
							</li>
							<li>Concert diễn nhiều ngày thì mỗi ngày là một khung riêng, chọn đúng ngày bạn đi.</li>
						</ul>
					</>
				),
			},
			{
				title: "Chọn điểm đón",
				img: "khach/04-chon-diem-don",
				imgAlt: "Danh sách điểm đón theo quận",
				body: (
					<>
						<p>
							Sau khi chọn ca, ô <Ui>Điểm đón</Ui> hiện ra <Mark n={2} />. Bấm vào để mở danh sách điểm đón, xếp theo quận. Gõ tên đường hay tên quận vào ô
							tìm để lọc nhanh, rồi bấm chọn điểm gần bạn nhất.
						</p>
						<Tip>
							<p>
								Không biết điểm nào gần? Bấm <Ui>Tìm điểm gần tôi</Ui> ở ngay trên ô chọn (xem bước 6).
							</p>
						</Tip>
					</>
				),
			},
			{
				title: "Chọn ca chiều về và điểm trả",
				img: "khach/05-chon-ca-ve",
				imgAlt: "Chọn ca chiều về, điểm trả tự điền",
				body: (
					<>
						<p>
							Chọn ca chiều về (thường là <b>Ca tối, sau show</b>). Điểm trả tự điền giống điểm đón bạn vừa chọn; muốn xuống ở chỗ khác thì bấm vào ô{" "}
							<Ui>Điểm trả</Ui> để đổi.
						</p>
					</>
				),
			},
			{
				title: "Tìm điểm đón gần bạn (không bắt buộc)",
				img: "khach/06-tim-diem-gan",
				imgAlt: "Hộp tìm điểm đón gần bạn",
				body: (
					<>
						<p>
							Bấm <Ui>Tìm điểm gần tôi</Ui> hoặc <Ui>Bản đồ điểm đón</Ui> để mở bản đồ. Bạn có ba cách:
						</p>
						<ul>
							<li>Gõ địa chỉ nhà, tên đường hoặc khu vực rồi bấm <Ui>Tìm</Ui>.</li>
							<li>
								Bấm <Ui>Vị trí hiện tại</Ui> (điện thoại sẽ hỏi quyền định vị, chọn Cho phép).
							</li>
							<li>
								Bấm <Ui>Chọn trên bản đồ</Ui> rồi chạm vào chỗ bạn ở.
							</li>
						</ul>
						<p>Trang sẽ gợi ý các điểm gần nhất kèm khoảng cách. Bấm vào một điểm để chọn.</p>
					</>
				),
			},
			{
				title: "Chọn số khách rồi bấm “Tiếp tục”",
				img: "khach/07-so-khach",
				imgAlt: "Chọn số khách và xem tổng tiền",
				body: (
					<>
						<p>
							Bấm <Mark n={1} /> dấu <b>+</b> hoặc <b>−</b> để chọn số người đi (tính cả bạn). Đơn nhiều khách chỉ cần thông tin của người đặt.
						</p>
						<p>
							Thanh dưới cùng cho biết số lượt, số khách và tổng tiền. Kiểm tra xong thì bấm <Ui>Tiếp tục</Ui> <Mark n={2} />.
						</p>
						<Tip>
							<p>Trang báo lỗi nếu bạn chưa chọn điểm đón / điểm trả cho một chuyến, hoặc chuyến không còn đủ chỗ cho số khách bạn chọn.</p>
						</Tip>
					</>
				),
			},
			{
				title: "Xem lại tóm tắt chuyến",
				img: "khach/08-tom-tat",
				imgAlt: "Tóm tắt chuyến đã chọn",
				body: (
					<p>
						Chạm vào phần tổng tiền ở thanh dưới để mở bảng tóm tắt: từng chuyến, giờ chạy, điểm đón/trả và tiền mỗi chuyến. Vuốt xuống để đóng, hoặc bấm{" "}
						<Ui>Tiếp tục</Ui> ngay trong bảng.
					</p>
				),
			},
		],
	},
	{
		id: "thong-tin",
		title: "Nhập thông tin người đặt",
		steps: [
			{
				title: "Điền họ tên, số điện thoại, email",
				img: "khach/09-thong-tin",
				imgAlt: "Form thông tin người đặt",
				body: (
					<>
						<ul>
							<li>
								<Mark n={1} /> <b>Họ và tên</b> của người đặt.
							</li>
							<li>
								<Mark n={2} /> <b>Số điện thoại</b>: rất quan trọng. Bạn dùng đúng số này để <b>điểm danh lên xe</b> và <b>tra cứu vé</b>.
							</li>
							<li>
								<Mark n={3} /> <b>Email</b> của bạn.
							</li>
						</ul>
						<p className="text-muted-foreground">Ô đã điền đúng sẽ hiện dấu tích xanh.</p>
					</>
				),
			},
			{
				title: "Nhập mã giảm giá (nếu có)",
				img: "khach/10-ma-giam-gia",
				imgAlt: "Áp dụng mã giảm giá",
				body: (
					<>
						<p>
							Có mã giảm giá thì gõ vào ô <Ui>Mã giảm giá</Ui> rồi bấm <Ui>Áp dụng</Ui>. Mã đúng sẽ hiện số tiền được giảm <Mark n={1} /> và tổng thanh toán
							giảm theo. Bấm dấu <b>×</b> để bỏ mã.
						</p>
						<p className="text-muted-foreground">Mã sai, hết hạn hay hết lượt dùng sẽ có thông báo ngay dưới ô.</p>
					</>
				),
			},
			{
				title: "Thông tin thêm, rồi bấm “Tiếp tục”",
				img: "khach/11-dat-xe",
				imgAlt: "Thông tin thêm và nút Tiếp tục",
				body: (
					<>
						<p>
							Mục <Ui>Thông tin thêm (không bắt buộc)</Ui> cho bạn ghi tên Zalo và link Facebook, để nhân viên liên hệ nhanh khi cần.
						</p>
						<p>
							Bấm <Ui>Tiếp tục</Ui>. Hệ thống giữ chỗ cho bạn và chuyển sang trang thanh toán.
						</p>
						<Tip>
							<p>
								Mạng chập chờn khi bấm? Cứ bấm lại, hệ thống chỉ tạo <b>một</b> đơn, không bị trùng.
							</p>
						</Tip>
					</>
				),
			},
		],
	},
	{
		id: "thanh-toan",
		title: "Thanh toán",
		intro: "Thanh toán bằng chuyển khoản ngân hàng qua mã VietQR. Hệ thống tự xác nhận khi tiền về, thường chỉ vài giây.",
		steps: [
			{
				title: "Quét mã QR bằng app ngân hàng",
				img: "khach/12-quet-qr",
				imgAlt: "Trang thanh toán với mã QR và đồng hồ giữ chỗ",
				body: (
					<>
						<p>
							Mở app ngân hàng bất kỳ, chọn <b>Quét QR</b> và quét mã <Mark n={1} />. App tự điền đúng số tài khoản, số tiền và nội dung chuyển khoản; bạn chỉ
							cần xác nhận.
						</p>
						<p>
							Đồng hồ <Mark n={2} /> là thời gian giữ chỗ (thường 10 phút). Hãy chuyển khoản trước khi hết giờ.
						</p>
						<Tip>
							<p>
								Đang đặt trên chính điện thoại có app ngân hàng? Bấm <Ui>Tải mã QR</Ui> để lưu ảnh, rồi trong app ngân hàng chọn quét QR từ ảnh trong máy.
							</p>
						</Tip>
					</>
				),
			},
			{
				title: "Hoặc chuyển khoản thủ công",
				img: "khach/13-thong-tin-ck",
				imgAlt: "Thông tin chuyển khoản",
				body: (
					<>
						<p>
							Không quét được QR thì chuyển khoản tay theo bảng bên dưới mã. Bấm biểu tượng sao chép cạnh mỗi dòng để chép nhanh.
						</p>
						<ul>
							<li>
								<Mark n={1} /> <b>Số tiền</b>: chuyển đúng số này.
							</li>
							<li>
								<Mark n={2} /> <b>Nội dung CK</b>: ghi <b>đúng và đủ</b> nội dung này, không thêm bớt. Hệ thống dựa vào đây để tự xác nhận vé.
							</li>
						</ul>
						<Tip tone="warn">
							<p>
								Đã chuyển khoản mà trang chưa cập nhật vì mạng yếu? <b>Đừng chuyển lại.</b> Ghi nhớ mã đơn; trang tự cập nhật khi có mạng, hoặc bạn mở mục Tra cứu
								vé.
							</p>
						</Tip>
					</>
				),
			},
			{
				title: "Thanh toán thành công, lưu ảnh vé",
				img: "khach/14-thanh-cong",
				imgAlt: "Màn hình thanh toán thành công với vé",
				body: (
					<>
						<p>
							Tiền về là trang tự chuyển sang <b>Thanh toán thành công!</b> và hiện vé của bạn: mã đơn, các chuyến, điểm đón/trả và số điện thoại dùng để điểm
							danh.
						</p>
						<p>
							Bấm <Ui>Lưu ảnh vé</Ui> để lưu vé vào máy. Vé cũng được nhớ trên trình duyệt này, xem lại ở mục <Ui>Tra cứu vé</Ui> kể cả khi mất mạng.
						</p>
					</>
				),
			},
		],
	},
	{
		id: "tra-cuu",
		title: "Tra cứu vé, xem xe và tài xế",
		steps: [
			{
				title: "Mở mục “Tra cứu vé”",
				img: "khach/15-tra-cuu",
				imgAlt: "Trang tra cứu vé",
				body: (
					<>
						<p>
							Bấm <Ui>Tra cứu vé</Ui> ở đầu trang. Nhập <Mark n={1} /> số điện thoại đặt vé và <Mark n={2} /> mã đơn (dạng <b>VATxxxxx</b>), rồi bấm{" "}
							<Ui>Tra cứu</Ui> <Mark n={3} />.
						</p>
						<p className="text-muted-foreground">
							Vé đã đặt trên máy này hiện sẵn ở mục <b>Vé đã lưu trên máy này</b>, bấm vào là mở, không cần nhập lại.
						</p>
					</>
				),
			},
			{
				title: "Xem biển số xe và gọi tài xế",
				img: "khach/16-ve-cua-ban",
				imgAlt: "Vé có biển số xe và nút gọi tài xế",
				body: (
					<>
						<p>
							Trước ngày đi khoảng 1 ngày, vé sẽ hiện <b>biển số xe</b>, loại xe và tên tài xế cho từng chuyến. Bấm nút điện thoại đỏ để gọi tài xế khi tới
							điểm đón.
						</p>
						<p>
							Bấm <Ui>Xem bản đồ</Ui> cạnh tên điểm đón để mở chỉ đường trên Google Maps.
						</p>
					</>
				),
			},
			{
				title: "Gửi yêu cầu đổi vé",
				img: "khach/17-doi-ve",
				imgAlt: "Hộp gửi yêu cầu đổi vé",
				body: (
					<>
						<p>
							Muốn đổi điểm đón, đổi ca xe hay huỷ vé? Ở trang vé, bấm <Ui>Yêu cầu đổi vé</Ui>, chọn việc bạn muốn, ghi rõ chi tiết rồi bấm{" "}
							<Ui>Gửi yêu cầu</Ui>.
						</p>
						<p>
							Nhân viên phụ trách sẽ gọi hoặc nhắn Zalo cho bạn theo số điện thoại đặt vé. Hạn gửi yêu cầu ghi ngay trong hộp (thường trước concert 1–2
							ngày).
						</p>
					</>
				),
			},
		],
	},
	{
		id: "len-xe",
		title: "Ngày đi: điểm danh lên xe",
		intro: "Điểm danh mở từ 2 giờ trước giờ xe chạy. Đơn nhiều khách chỉ cần người đặt điểm danh một lần cho cả nhóm.",
		steps: [
			{
				title: "Quét mã QR dán trên xe",
				img: "khach/18-diem-danh",
				imgAlt: "Trang điểm danh trên xe",
				body: (
					<>
						<p>
							Tới điểm đón, tìm xe đúng biển số trong vé. Dùng camera điện thoại quét mã QR dán trên xe (hoặc mã phụ xe đưa cho bạn xem).
						</p>
						<p>
							Trang điểm danh mở ra: nhập <Mark n={1} /> số điện thoại đặt vé rồi bấm <Ui>Điểm danh</Ui> <Mark n={2} />.
						</p>
					</>
				),
			},
			{
				title: "Điểm danh thành công",
				img: "khach/19-diem-danh-xong",
				imgAlt: "Điểm danh thành công",
				body: (
					<p>
						Màn hình xanh <b>Điểm danh thành công!</b> kèm tên (đã che bớt) và số khách là xong. Phụ xe thấy ngay trên máy của họ, bạn lên xe ngồi chờ.
					</p>
				),
			},
			{
				title: "Lên nhầm xe?",
				img: "khach/20-sai-xe",
				imgAlt: "Thông báo bạn thuộc xe khác",
				body: (
					<p>
						Nếu số điện thoại của bạn được xếp ở xe khác, trang sẽ báo <b>Bạn thuộc xe …</b> kèm biển số và điểm đón đúng. Bạn chuyển sang xe đó và điểm danh
						lại.
					</p>
				),
			},
		],
	},
];

const FAQ: { q: string; a: React.ReactNode }[] = [
	{
		q: "Đã chuyển khoản nhưng trang vẫn “Đang chờ thanh toán”?",
		a: "Đừng chuyển lại. Thường chỉ vài giây là trang tự cập nhật; mạng yếu thì có thể lâu hơn. Bạn có thể đóng trang rồi mở lại mục Tra cứu vé bằng số điện thoại và mã đơn. Quá 30 phút vẫn chưa thấy, bấm nút Hỗ trợ và gửi mã đơn.",
	},
	{
		q: "Hết giờ giữ chỗ trong lúc đang chuyển khoản?",
		a: "Nếu bạn đã chuyển trước khi hết giờ, cứ chờ: trang vẫn theo dõi và tự xác nhận khi tiền về. Nếu chuyển sau khi hết giờ, hệ thống vẫn nhận tiền và giữ lại chỗ cho bạn nếu chuyến còn ghế; chuyến đã đầy thì nhân viên sẽ liên hệ để đổi chuyến hoặc hoàn tiền.",
	},
	{
		q: "Lỡ chuyển thiếu tiền hoặc chuyển hai lần?",
		a: "Chuyển thiếu: chuyển nốt phần còn lại với đúng nội dung chuyển khoản cũ, đủ tiền là vé tự xác nhận. Chuyển dư hoặc chuyển hai lần: nhân viên sẽ hoàn lại phần dư cho bạn.",
	},
	{
		q: "Quên ghi nội dung chuyển khoản?",
		a: "Bấm nút Hỗ trợ, gửi ảnh biên lai chuyển khoản và mã đơn. Nhân viên sẽ gắn khoản tiền vào đơn của bạn.",
	},
	{
		q: "Mất mã đơn thì tra cứu thế nào?",
		a: "Nếu đặt trên máy này, vé nằm sẵn ở mục “Vé đã lưu trên máy này” trong trang Tra cứu vé. Nếu không, bấm nút Hỗ trợ và gửi số điện thoại đặt vé.",
	},
	{
		q: "Một người điểm danh cho cả nhóm được không?",
		a: "Được. Người đặt điểm danh một lần bằng số điện thoại đặt vé là đủ cho tất cả khách trong đơn.",
	},
];

export default function GuidePage() {
	usePageTitle(TITLES.guide);
	return (
		<div className="mx-auto flex max-w-[960px] flex-col gap-10 px-4 py-6 md:px-6 md:py-10">
			<header className="flex flex-col gap-3">
				<h1 className="text-headline-lg md:text-display-sm">Hướng dẫn đặt xe</h1>
				<p className="text-body-lg text-muted-foreground">
					Từ lúc chọn chuyến tới lúc lên xe, mỗi bước đều có ảnh chụp màn hình. Số tròn màu cam <Mark n={1} /> trong bài khớp với ô được đánh dấu trên ảnh.
				</p>
				<p className="text-body-sm text-muted-foreground">Ảnh minh hoạ: tên, số điện thoại, số tài khoản và mã QR trong ảnh đều là ví dụ.</p>
				<div className="flex flex-wrap gap-3">
					<Link to="/#concerts" className={buttonVariants()}>
						Đặt xe ngay
					</Link>
					<Link to="/tra-cuu" className={buttonVariants({ variant: "outline" })}>
						Tra cứu vé
					</Link>
				</div>
			</header>

			<GuideToc sections={[...SECTIONS, { id: "hoi-dap", title: "Gặp sự cố khi thanh toán, đặt vé", steps: [] }]} />

			{SECTIONS.map((s, i) => (
				<GuideSectionView key={s.id} section={s} index={i} phone />
			))}

			<section id="hoi-dap" className="flex scroll-mt-24 flex-col gap-4">
				<h2 className="border-b border-hairline pb-3 text-headline-md">
					<span className="text-primary">{SECTIONS.length + 1}.</span> Gặp sự cố khi thanh toán, đặt vé
				</h2>
				<div className="flex flex-col divide-y divide-hairline rounded-lg border border-border">
					{FAQ.map((f) => (
						<details key={f.q} className="group px-4">
							<summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 text-label-lg [&::-webkit-details-marker]:hidden">
								{f.q}
								<span className="text-muted-foreground transition-transform duration-200 group-open:rotate-45">+</span>
							</summary>
							<p className="pb-4 text-body-md text-muted-foreground">{f.a}</p>
						</details>
					))}
				</div>
				<p className="text-body-sm text-muted-foreground">
					Vẫn cần giúp? Bấm nút <b>Hỗ trợ</b> ở góc màn hình để gọi hoặc nhắn Zalo cho tụi mình.
				</p>
			</section>
		</div>
	);
}
