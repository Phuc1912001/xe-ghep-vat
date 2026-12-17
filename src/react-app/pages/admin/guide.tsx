/** Hướng dẫn sử dụng trang quản trị: mọi tính năng, từng bước, kèm ảnh chụp màn hình. */
import { useContext } from "react";
import { GuideSectionView, GuideToc, Mark, Tip, Ui, type GuideSection } from "@/components/guide";
import { MeContext, PageHeader } from "./shared";

const ADMIN = "Admin";
const ALL = "Admin, nhân viên bán (sale)";

const SECTIONS: GuideSection[] = [
	{
		id: "bat-dau",
		title: "Đăng nhập và các vai trò",
		roles: "Mọi người",
		intro: (
			<ul className="ml-5 list-disc">
				<li>
					<b>Admin</b>: thấy và làm được mọi thứ (concert, xếp xe, tiền, mã giảm giá, nhân sự).
				</li>
				<li>
					<b>Nhân viên bán (sale)</b>: xem đơn và doanh thu cả nhóm, xem khách của mình, lấy link giới thiệu, tạo đơn hộ khách, xử lý đổi vé cho khách của
					mình.
				</li>
				<li>
					<b>Phụ xe</b>: không cần tài khoản, chỉ dùng màn hình phụ xe bằng mã PIN (xem phần “Màn hình phụ xe”).
				</li>
			</ul>
		),
		steps: [
			{
				title: "Đăng nhập trang quản trị",
				img: "admin/01-dang-nhap",
				imgAlt: "Trang đăng nhập quản trị",
				body: (
					<>
						<p>
							Mở <b>/admin</b> trên web. Nhập <Mark n={1} /> email, <Mark n={2} /> mật khẩu rồi bấm <Ui>Đăng nhập</Ui> <Mark n={3} />. Phiên đăng nhập giữ
							7 ngày trên máy đó.
						</p>
						<Tip tone="warn">
							<p>Nhập sai 10 lần liền thì tài khoản bị khoá đăng nhập 15 phút. Quên mật khẩu: nhờ admin đặt lại trong mục Cài đặt.</p>
							<p>Khi admin đổi mật khẩu, đổi vai trò hay khoá tài khoản, mọi máy đang đăng nhập tài khoản đó sẽ bị đăng xuất ngay.</p>
						</Tip>
					</>
				),
			},
			{
				title: "Menu và phím tắt",
				img: "admin/32-phim-tat",
				imgAlt: "Bảng phím tắt",
				body: (
					<>
						<p>Menu bên trái liệt kê các mục bạn được dùng. Mục “Cần xử lý tiền” có chấm đỏ đếm số khoản tiền đang chờ admin xử lý.</p>
						<p>Trên máy tính có phím tắt để làm nhanh:</p>
						<ul>
							<li>
								Bấm <b>?</b> để mở bảng phím tắt.
							</li>
							<li>
								Bấm <b>g</b> rồi một chữ để chuyển trang: <b>g t</b> Tổng quan, <b>g d</b> Đơn hàng, <b>g o</b> Theo concert, <b>g x</b> Xếp xe, <b>g k</b> Khách hàng, <b>g h</b>{" "}
								Hướng dẫn…
							</li>
							<li>
								Bấm <b>/</b> để nhảy vào ô tìm kiếm, <b>Esc</b> để đóng hộp thoại.
							</li>
						</ul>
					</>
				),
			},
			{
				title: "Dùng trên điện thoại",
				img: "admin/44-admin-dien-thoai",
				imgAlt: "Trang quản trị trên điện thoại",
				more: [{ img: "admin/45-admin-dien-thoai-tong-quan", alt: "Tổng quan trên điện thoại" }],
				phone: true,
				body: (
					<p>
						Trên điện thoại, các mục hay dùng nằm ở thanh dưới đáy (admin: Tổng quan, Đơn hàng, Theo concert, Xếp xe, Khách; nhân viên bán: Tổng quan, Đơn
						hàng, Khách, Giới thiệu); các mục còn lại là biểu tượng trên đầu trang. Bảng rộng thì vuốt ngang để xem hết cột.
					</p>
				),
			},
		],
	},
	{
		id: "tong-quan",
		title: "Tổng quan",
		roles: ALL,
		steps: [
			{
				title: "Xem doanh thu và tình hình bán",
				img: "admin/02-tong-quan",
				imgAlt: "Trang Tổng quan",
				more: [{ img: "admin/02b-tong-quan-duoi", alt: "Biểu đồ và đơn mới nhất" }],
				body: (
					<>
						<ul>
							<li>
								<Mark n={1} /> Chọn một concert để xem riêng, hoặc <b>Tất cả concert</b>.
							</li>
							<li>
								<Mark n={3} /> Thanh vàng báo số <b>yêu cầu đổi vé</b> khách gửi mà chưa ai xử lý; bấm <Ui>Xem ngay</Ui> để mở danh sách đơn đó.
							</li>
							<li>
								Các ô số: doanh thu, số đơn đã thanh toán, số khách, ghế còn trống (cộng theo từng chặng) và tỉ lệ đã điểm danh.
							</li>
							<li>
								<b>Doanh thu theo người phụ trách</b>: chia theo Thắm, Vân Anh và “Chung” (khách không qua ai).
							</li>
							<li>
								<b>Doanh thu theo ngày</b>: 30 ngày gần nhất. Di chuột vào biểu đồ để xem số từng ngày.
							</li>
							<li>
								<b>Đơn mới nhất</b>: bấm <Ui>Xem tất cả</Ui> để sang trang Đơn hàng.
							</li>
						</ul>
					</>
				),
			},
			{
				title: "Xuất doanh thu ra Excel",
				img: "admin/03-xuat-doanh-thu",
				imgAlt: "Hộp xuất doanh thu",
				body: (
					<p>
						Bấm <Ui>Xuất doanh thu</Ui> <Mark n={2} />, chọn khoảng ngày (hoặc tick <b>Toàn bộ thời gian</b>) rồi bấm <Ui>Tải file</Ui>. File CSV mở bằng Excel,
						chia theo concert và người phụ trách, chỉ tính đơn đã thanh toán.
					</p>
				),
			},
		],
	},
	{
		id: "concert",
		title: "Concert, ca xe và điểm đón",
		roles: ADMIN,
		steps: [
			{
				title: "Danh sách concert",
				img: "admin/04-concert",
				imgAlt: "Trang Quản lý Concert",
				body: (
					<>
						<p>
							Mỗi concert hiện trạng thái (<b>Nháp</b>, <b>Chưa mở bán</b>, <b>Đang mở bán</b>, <b>Sắp hết chỗ</b>, <b>Đã đóng</b>) và số ghế đã bán. Bấm{" "}
							<Ui>Tạo concert</Ui> <Mark n={1} /> để thêm mới, hoặc bấm vào một concert <Mark n={2} /> để sửa.
						</p>
					</>
				),
			},
			{
				title: "Điền thông tin concert",
				img: "admin/05-sua-concert",
				imgAlt: "Form chi tiết concert",
				body: (
					<>
						<ul>
							<li>
								<b>Tên concert</b>, <b>Địa điểm</b>.
							</li>
							<li>
								<b>Mã concert</b>: chữ và số, viết liền (ví dụ <b>ABC27</b>). Mã nằm trong link đặt xe <code>/book/ABC27</code>, nên đặt xong đừng đổi.
							</li>
							<li>
								<b>Ngày bắt đầu / kết thúc</b> của concert.
							</li>
							<li>
								<b>Giờ mở bán</b>: trước giờ này khách thấy “Sắp mở bán”, chưa đặt được. <b>Hạn đặt xe</b>: sau giờ này đóng bán.
							</li>
							<li>
								<b>Hạn đổi vé</b>: sau giờ này khách không gửi yêu cầu đổi được nữa, nhân viên bán cũng không đổi được (admin vẫn đổi được).
							</li>
							<li>
								<b>Giữ chỗ (phút)</b>: thời gian giữ ghế chờ khách chuyển khoản, nên để 10.
							</li>
							<li>
								<b>Link ảnh</b>: ảnh bìa concert (không bắt buộc).
							</li>
							<li>
								<b>Hiện trên web</b>: bỏ tick thì concert là bản nháp, khách không thấy.
							</li>
						</ul>
						<Tip>
							<p>Giá cố định 100.000đ mỗi khách mỗi chiều, không cần nhập.</p>
						</Tip>
					</>
				),
			},
			{
				title: "Thêm ca xe và số chỗ",
				img: "admin/06-ca-xe",
				imgAlt: "Danh sách ca xe của concert",
				body: (
					<>
						<p>
							Mỗi dòng là một <b>chặng</b>: ngày thứ mấy của concert, chiều đi hay về, ca (sáng / chiều / tối), giờ chạy và <b>số chỗ</b> bán ra.
						</p>
						<ul>
							<li>
								<Ui>Tạo ca mặc định</Ui>: tạo sẵn 2 ca đi + 1 ca về cho mỗi ngày concert, rồi chỉnh giờ và số chỗ.
							</li>
							<li>
								<Ui>Thêm ca</Ui> để thêm một dòng, biểu tượng thùng rác để xoá ca.
							</li>
							<li>
								Bấm <Ui>Lưu thay đổi</Ui> ở cuối form.
							</li>
						</ul>
						<Tip tone="warn">
							<p>Số chỗ là giới hạn bán. Nên đặt bằng tổng ghế xe định thuê; thiếu xe thì thuê thêm hoặc giảm số chỗ trước khi đông khách.</p>
						</Tip>
					</>
				),
			},
			{
				title: "Quản lý điểm đón",
				img: "admin/07-diem-don",
				imgAlt: "Bảng điểm đón",
				more: [{ img: "admin/08-them-diem-don", alt: "Hộp thêm điểm đón" }],
				body: (
					<>
						<p>
							Cuối trang Concert là bảng <b>Điểm đón</b>, dùng chung cho mọi concert. Bấm <Ui>Thêm điểm đón</Ui> hoặc bấm một dòng để sửa.
						</p>
						<ul>
							<li>
								<b>Tên điểm</b>, <b>Quận</b> (khách thấy điểm gom theo quận), <b>Địa chỉ</b>.
							</li>
							<li>
								<b>Vĩ độ / Kinh độ</b>: mở Google Maps, nhấn giữ vào đúng chỗ, chép hai số hiện ra (ví dụ 21.0245, 105.8576).
							</li>
							<li>
								<b>Link Google Maps</b> để khách bấm chỉ đường; <b>Thứ tự</b> để sắp xếp.
							</li>
							<li>
								Tick <b>Đón</b> nếu xe đón khách chiều đi ở đây, <b>Trả</b> nếu trả khách chiều về ở đây.
							</li>
						</ul>
					</>
				),
			},
		],
	},
	{
		id: "don-hang",
		title: "Đơn hàng",
		roles: ALL,
		steps: [
			{
				title: "Tìm và lọc đơn",
				img: "admin/09-don-hang",
				imgAlt: "Trang Đơn hàng với các bộ lọc",
				more: [{ img: "admin/10-loc-trang-thai", alt: "Lọc theo trạng thái (chọn nhiều)" }],
				body: (
					<>
						<ul>
							<li>
								<Mark n={1} /> Tìm theo tên khách, số điện thoại (gõ 4 số cuối cũng được) hoặc mã đơn.
							</li>
							<li>
								<Mark n={2} /> Concert, <Mark n={3} /> Trạng thái, <Mark n={4} /> Người phụ trách, <Mark n={5} /> Đơn có yêu cầu đổi vé, <Mark n={6} />{" "}
								Nguồn khách (link giới thiệu, mã giảm giá, khách cũ…). Mỗi bộ lọc chọn được nhiều giá trị, bấm <Ui>Xong</Ui> để áp dụng.
							</li>
							<li>
								<Mark n={7} /> <Ui>Xuất Excel</Ui> tải đúng danh sách đang lọc.
							</li>
						</ul>
						<p className="text-muted-foreground">Các trạng thái:</p>
						<ul>
							<li>
								<b>Chờ thanh toán</b>: khách đã đặt, đang giữ chỗ chờ chuyển khoản.
							</li>
							<li>
								<b>Đã thanh toán</b>: tiền đã về, vé có hiệu lực.
							</li>
							<li>
								<b>Hết hạn</b>: quá giờ giữ chỗ mà chưa trả tiền; ghế đã được trả lại.
							</li>
							<li>
								<b>Đã huỷ</b>, <b>Đã hoàn tiền</b>.
							</li>
						</ul>
					</>
				),
			},
			{
				title: "Xem chi tiết đơn",
				img: "admin/11-chi-tiet-don",
				imgAlt: "Bảng chi tiết đơn",
				more: [{ img: "admin/12b-chi-tiet-don-3", alt: "Lịch sử thanh toán và nhật ký" }],
				body: (
					<>
						<p>Bấm vào một dòng để mở chi tiết bên phải:</p>
						<ul>
							<li>Khung vàng trên cùng: yêu cầu đổi vé khách gửi. Xử lý xong (gọi khách, đổi vé) thì bấm <Ui>Đã xử lý</Ui>.</li>
							<li>Thông tin khách: bấm số điện thoại để gọi; có email, Zalo, Facebook nếu khách điền.</li>
							<li>Các chặng, điểm đón và tiền; nút <Ui>Đổi vé</Ui> cạnh từng chặng.</li>
							<li>
								<b>Lịch sử thanh toán</b>: từng khoản tiền về (payOS hay SePay), số tiền, giờ và mã giao dịch ngân hàng.
							</li>
							<li>
								<b>Phụ trách</b> (chỉ admin): đổi người được tính doanh thu đơn này.
							</li>
							<li>
								<b>Nhật ký</b>: ai đã làm gì với đơn, lúc nào.
							</li>
						</ul>
					</>
				),
			},
			{
				title: "Đổi vé cho khách",
				img: "admin/13-doi-ve",
				imgAlt: "Hộp đổi vé",
				body: (
					<>
						<p>
							Bấm <Ui>Đổi vé</Ui> cạnh chặng cần đổi, chọn <b>Ca xe</b> khác (cùng ngày, cùng chiều) và/hoặc <b>Điểm đón</b> khác, rồi bấm <Ui>Lưu</Ui>.
						</p>
						<ul>
							<li>Nếu khách đã được xếp xe, đổi vé sẽ gỡ khách khỏi xe đó để xếp lại.</li>
							<li>Ca mới phải còn đủ chỗ cho số khách của đơn.</li>
							<li>Nhân viên bán chỉ đổi được đơn của khách mình và trước hạn đổi vé; admin đổi được mọi lúc.</li>
						</ul>
					</>
				),
			},
			{
				title: "Đã nhận tiền, huỷ đơn, hoàn tiền (admin)",
				img: "admin/14-xac-nhan-huy",
				imgAlt: "Hộp xác nhận huỷ đơn",
				body: (
					<>
						<ul>
							<li>
								<Ui>Đã nhận tiền</Ui> (đơn chờ thanh toán hoặc hết hạn): dùng khi khách trả tiền mặt hoặc chuyển khoản mà hệ thống không tự nhận ra. Đơn chuyển
								sang đã thanh toán và giữ ghế.
							</li>
							<li>
								<Ui>Huỷ đơn</Ui>: trả ghế lại, gỡ khách khỏi xe, huỷ link thanh toán.
							</li>
							<li>
								<Ui>Hoàn tiền</Ui> (đơn đã thanh toán): đánh dấu đã hoàn sau khi bạn chuyển trả tiền cho khách. Hệ thống không tự chuyển tiền.
							</li>
						</ul>
						<p>Mỗi thao tác đều hỏi lại trước khi làm; các việc không hoàn tác được có hộp cảnh báo màu đỏ.</p>
					</>
				),
			},
		],
	},
	{
		id: "theo-concert",
		title: "Theo concert: xem xe và khách",
		roles: ADMIN,
		intro: "Xem nhanh mỗi concert có bao nhiêu xe, mỗi xe chở ai. Trang này chỉ để xem; muốn chuyển khách sang xe khác thì vào mục Xếp xe.",
		steps: [
			{
				title: "Chọn concert",
				img: "admin/16a-theo-concert",
				imgAlt: "Danh sách concert trong mục Theo concert",
				body: (
					<>
						<p>
							Vào mục <Ui>Theo concert</Ui> ở menu. Mỗi thẻ là một concert, ghi tổng số <b>khách</b> và <b>đơn</b> đã thanh toán, và số <b>xe</b> đã thêm.
							Concert sắp diễn ra nằm trước, concert đã qua bị làm mờ và xếp cuối.
						</p>
						<p>
							Thẻ có nhãn vàng “… lượt chưa xếp xe” nghĩa là còn khách đã trả tiền nhưng chưa có xe. <Mark n={1} /> Bấm vào thẻ để xem các xe của concert đó.
						</p>
					</>
				),
			},
			{
				title: "Xem các xe của concert",
				img: "admin/16b-theo-concert-xe",
				imgAlt: "Các xe của một concert, chia theo từng chặng",
				body: (
					<>
						<p>4 ô trên cùng là tổng của cả concert: lượt khách (mỗi chiều tính một lượt), số xe, số khách đã điểm danh, số lượt chưa xếp xe.</p>
						<p>Bên dưới chia theo từng chặng (ngày, chiều đi/về, ca). Mỗi thẻ xe ghi biển số, loại xe, nhà xe, tài xế, số khách trên số ghế, số khách đã lên xe và các quận đón.</p>
						<ul>
							<li>
								<Mark n={1} /> Bấm vào một xe để xem danh sách khách trên xe đó.
							</li>
							<li>
								<Mark n={2} /> Thẻ vàng <Ui>Chưa xếp xe</Ui>: những khách của chặng chưa có xe. Bấm vào để xem họ là ai, rồi vào mục Xếp xe để đưa lên xe.
							</li>
						</ul>
						<p>
							Bấm <Ui>Làm mới</Ui> để tải lại số liệu mới nhất (ví dụ khi phụ xe đang điểm danh). Bấm <Ui>Tất cả concert</Ui> hoặc nút quay lại của trình
							duyệt để về danh sách concert.
						</p>
					</>
				),
			},
			{
				title: "Xem khách trên một xe",
				img: "admin/16c-theo-concert-khach",
				imgAlt: "Danh sách khách trên một xe",
				body: (
					<>
						<p>Trên cùng là số khách trên xe, số đã lên xe, số ghế còn trống, tên và số điện thoại tài xế (bấm số để gọi).</p>
						<ul>
							<li>
								Mỗi dòng là một đơn: tên người đặt, số người đi, tên người đi cùng (nếu khách có nhập), số điện thoại (bấm để gọi), điểm đón và mã đơn (bấm
								để mở đơn).
							</li>
							<li>
								<Mark n={3} /> <Ui>Đã lên xe</Ui> (xanh) hay <Ui>Chưa điểm danh</Ui> (xám) cho biết khách đã điểm danh chưa.
							</li>
							<li>
								<Mark n={2} /> Xe nhiều khách thì gõ tên, số điện thoại, mã đơn hay điểm đón vào ô tìm kiếm để lọc.
							</li>
							<li>
								<Mark n={1} /> <Ui>Mở màn hình phụ xe</Ui>: mở đúng màn hình phụ xe của xe này (cần PIN).
							</li>
						</ul>
						<Tip>Gửi link trang đang xem cho admin khác thì họ mở ra đúng concert, đúng xe đó (cần đăng nhập).</Tip>
					</>
				),
			},
		],
	},
	{
		id: "xep-xe",
		title: "Xếp xe",
		roles: ADMIN,
		intro: "Mỗi chặng (một ca, một chiều, một ngày) xếp riêng. Chỉ đơn đã thanh toán mới hiện ở đây.",
		steps: [
			{
				title: "Chọn chặng và xem gợi ý số xe",
				img: "admin/15-xep-xe",
				imgAlt: "Bảng xếp xe",
				body: (
					<>
						<p>
							<Mark n={1} /> Chọn chặng cần xếp. Dòng hồng bên dưới cho biết số khách đã thanh toán và <b>gợi ý</b> cần mấy xe loại nào (ví dụ 6 xe 45 chỗ + 1
							xe 29 chỗ).
						</p>
						<ul>
							<li>
								Cột <b>Chưa xếp xe</b>: các đơn chưa có xe, ghi số khách và điểm đón.
							</li>
							<li>
								Mỗi cột còn lại là một xe: biển số, loại xe, nhà xe, tài xế, mã xe và số ghế đã xếp (ví dụ 7/45).
							</li>
						</ul>
					</>
				),
			},
			{
				title: "Thêm xe thuê",
				img: "admin/16-them-xe",
				imgAlt: "Hộp thêm xe thuê",
				body: (
					<>
						<p>
							Bấm <Ui>Thêm xe thuê</Ui> <Mark n={2} />, nhập nhà xe, loại xe (16 / 29 / 45 chỗ), biển số, giá thuê, tên và số điện thoại tài xế hoặc phụ xe,
							rồi bấm <Ui>Lưu xe</Ui>.
						</p>
						<p>
							Lưu xong hệ thống hiện <b>mã PIN</b> của xe (chỉ hiện một lần). Chép gửi cho phụ xe ngay (xem bước 5).
						</p>
					</>
				),
			},
			{
				title: "Chia khách vào xe",
				img: "admin/19-tu-dong-chia",
				imgAlt: "Bảng xếp xe sau khi chia",
				body: (
					<>
						<ul>
							<li>
								<Ui>Tự động chia xe</Ui> <Mark n={3} />: hệ thống xếp các đơn chưa có xe vào xe còn chỗ, theo thứ tự:
								<ol className="mt-1 flex flex-col gap-1 [&>li]:list-decimal!">
									<li>
										<b>Mỗi quận một xe</b>: quận đông khách được xếp trước, lấy xe vừa cỡ nhất (ví dụ quận có 14 khách thì lấy xe 16 chỗ, không lấy xe 45
										chỗ nếu còn xe nhỏ).
									</li>
									<li>Quận đông hơn một xe thì lấp đầy xe đầu rồi mới sang xe tiếp theo.</li>
									<li>
										<b>Thiếu xe</b> (hết xe trống): khách còn lại được ghép vào xe của <b>quận gần nhất</b> còn chỗ, ví dụ Long Biên ghép với Hoàn Kiếm, Hà
										Đông ghép với Cầu Giấy. Khoảng cách tính theo vị trí các điểm đón trên bản đồ.
									</li>
								</ol>
								Đơn nhiều khách luôn đi chung một xe. Khách đã xếp trước đó giữ nguyên xe.
							</li>
							<li>
								<b>Kéo thả</b> thẻ đơn giữa các cột để chỉnh tay. Trên điện thoại, dùng ô <Ui>Chuyển sang…</Ui> trên thẻ đơn.
							</li>
						</ul>
						<Tip tone="warn">
							<p>
								Tự chia bỏ qua những đơn không vừa xe nào; thêm xe rồi bấm lại. Muốn mỗi quận đi riêng một xe thì thuê đủ xe trước khi bấm. Khi kéo tay, để ý
								số ghế trên đầu cột đừng vượt loại xe.
							</p>
						</Tip>
					</>
				),
			},
			{
				title: "In danh sách và mã QR điểm danh",
				img: "admin/17-qr-diem-danh",
				imgAlt: "Mã QR điểm danh của xe",
				body: (
					<>
						<p>Dưới mỗi xe có ba nút:</p>
						<ul>
							<li>
								<Ui>In</Ui>: in danh sách khách của xe (tên, số điện thoại, số khách, điểm đón, mã đơn, cột tick có mặt) để phụ xe giữ bản giấy.
							</li>
							<li>
								<Ui>QR</Ui>: mã QR điểm danh của xe. Bấm <Ui>Tải QR để in</Ui>, in ra dán ở cửa xe. Khách quét mã này rồi nhập số điện thoại để điểm danh.
							</li>
							<li>
								<Ui>PIN</Ui>: tạo PIN mới cho màn hình phụ xe (bước sau).
							</li>
						</ul>
						<p>
							Xe chưa có khách nào thì có thêm nút <Ui>Xoá xe</Ui>.
						</p>
					</>
				),
			},
			{
				title: "Gửi PIN cho phụ xe",
				img: "admin/18-pin",
				imgAlt: "Mã PIN phụ xe",
				more: [{ img: "admin/18a-xac-nhan-pin", alt: "Hỏi lại trước khi tạo PIN mới" }],
				body: (
					<>
						<p>
							Bấm <Ui>PIN</Ui> rồi <Ui>Tạo PIN mới</Ui>. PIN và link màn hình phụ xe hiện ra; bấm <Ui>Sao chép để gửi</Ui> rồi dán vào Zalo gửi phụ xe.
						</p>
						<Tip tone="warn">
							<p>PIN chỉ hiện một lần. Tạo PIN mới thì PIN cũ hết hiệu lực và máy phụ xe đang mở sẽ phải nhập PIN mới. Dùng khi lỡ gửi nhầm người.</p>
						</Tip>
					</>
				),
			},
		],
	},
	{
		id: "phu-xe",
		title: "Màn hình phụ xe",
		roles: "Phụ xe (admin gửi hướng dẫn này cho phụ xe)",
		phone: true,
		steps: [
			{
				title: "Mở link và nhập PIN",
				img: "admin/40-phu-xe-pin",
				imgAlt: "Nhập mã PIN phụ xe",
				body: (
					<p>
						Phụ xe mở link admin gửi (dạng <b>/phu-xe/MÃXE</b>), nhập mã PIN 4 số rồi bấm <Ui>Xác nhận</Ui>. Máy nhớ đăng nhập cả ngày, đủ cho chiều đi và
						chiều về.
					</p>
				),
			},
			{
				title: "Theo dõi khách và điểm danh hộ",
				img: "admin/41-phu-xe-danh-sach",
				imgAlt: "Danh sách khách trên xe",
				more: [{ img: "admin/42-phu-xe-da-diem-danh", alt: "Tab đã điểm danh" }],
				body: (
					<>
						<p>Vòng tròn trên cùng là số khách đã điểm danh / tổng khách của xe, tự cập nhật khi khách quét QR.</p>
						<ul>
							<li>
								<Mark n={1} /> Tab <b>Chưa điểm danh</b> và <b>Đã điểm danh</b>.
							</li>
							<li>
								<Mark n={2} /> Nút điện thoại để gọi khách chưa tới.
							</li>
							<li>
								<Mark n={3} /> <Ui>Điểm danh hộ</Ui> cho khách không tự quét được (điện thoại hết pin, không có mạng…).
							</li>
						</ul>
						<p>Đủ người, màn hình báo “Đủ người rồi, xe chạy được!”.</p>
					</>
				),
			},
			{
				title: "Cho khách quét mã trên điện thoại phụ xe",
				img: "admin/43-phu-xe-qr",
				imgAlt: "Mã QR điểm danh trên máy phụ xe",
				body: (
					<p>
						Chưa in được QR dán xe? Bấm <Ui>Hiện mã QR điểm danh</Ui> và đưa màn hình cho khách quét bằng camera điện thoại của họ.
					</p>
				),
			},
		],
	},
	{
		id: "diem-danh",
		title: "Điểm danh trực tiếp",
		roles: ALL,
		steps: [
			{
				title: "Theo dõi mọi xe của một chặng",
				img: "admin/23-diem-danh",
				imgAlt: "Màn hình điểm danh trực tiếp",
				body: (
					<>
						<p>
							<Mark n={1} /> Chọn chặng. Trang hiện tổng số khách đã điểm danh, thời gian còn lại tới giờ chạy, và từng xe với số đã điểm danh / tổng. Xe đủ
							người chuyển màu xanh. Trang tự làm mới mỗi 15 giây.
						</p>
						<p>
							<Mark n={2} /> <Ui>Mở màn hình phụ xe</Ui> để xem danh sách khách của xe đó (cần PIN).
						</p>
					</>
				),
			},
		],
	},
	{
		id: "tien",
		title: "Cần xử lý tiền",
		roles: ADMIN,
		intro:
			"Hệ thống tự xác nhận đơn khi khách chuyển đủ tiền đúng nội dung, kể cả khi mạng chập chờn hay webhook đến muộn. Trang này chỉ gom những khoản tiền mà máy không tự quyết được. Chấm đỏ trên menu là số khoản còn chờ.",
		steps: [
			{
				title: "Đọc từng khoản và làm theo gợi ý",
				img: "admin/20-xu-ly-tien",
				imgAlt: "Trang Cần xử lý tiền",
				body: (
					<>
						<p>Mỗi thẻ có nhãn loại vấn đề, đơn liên quan, số tiền đã nhận / phải trả, các giao dịch ngân hàng và gợi ý cách làm:</p>
						<ul>
							<li>
								<b>Chuyển thiếu</b>: nhắn khách chuyển nốt phần còn lại với đúng nội dung (đủ tiền là đơn tự xác nhận), hoặc hoàn lại số đã nhận.
							</li>
							<li>
								<b>Chuyển dư</b>: thường do khách chuyển hai lần. Hoàn phần dư cho khách.
							</li>
							<li>
								<b>Tiền về muộn, hết chỗ</b>: khách trả đủ nhưng sau giờ giữ chỗ, lúc đó chặng đã đầy. Thêm xe hoặc tăng số chỗ rồi bấm{" "}
								<Ui>Thử xác nhận lại</Ui>; không được thì gọi khách đổi chuyến hoặc hoàn tiền.
							</li>
							<li>
								<b>Tiền về đơn đã huỷ</b>: hoàn tiền cho khách.
							</li>
							<li>
								<b>Chưa khớp đơn</b>: tiền về mà không có mã đơn trong nội dung. Tìm đơn theo số tiền, giờ chuyển, tên người chuyển rồi bấm{" "}
								<Ui>Gắn vào đơn</Ui>.
							</li>
						</ul>
						<p>
							Bấm <Ui>Mở đơn</Ui> để xem đơn trong trang Đơn hàng.
						</p>
					</>
				),
			},
			{
				title: "Gắn khoản tiền chưa khớp vào đơn",
				img: "admin/22-gan-vao-don",
				imgAlt: "Hộp gắn khoản tiền vào đơn",
				body: (
					<p>
						Nhập mã đơn (VATxxxxx) rồi bấm <Ui>Gắn vào đơn</Ui>. Đơn đủ tiền sẽ tự chuyển sang đã thanh toán.
					</p>
				),
			},
			{
				title: "Đánh dấu đã xử lý",
				img: "admin/21-da-xu-ly",
				imgAlt: "Hộp đánh dấu đã xử lý",
				body: (
					<>
						<p>
							Xử lý xong (đã hoàn tiền, đã gọi khách…) thì bấm <Ui>Đã xử lý</Ui>, ghi rõ đã làm gì rồi bấm <Ui>Đánh dấu đã xử lý</Ui>. Khoản đó rời khỏi
							danh sách; ghi chú được lưu vào nhật ký.
						</p>
						<Tip>
							<p>Ghi chú nên có số tiền, ngân hàng, giờ và mã giao dịch hoàn, ví dụ: “Đã hoàn 100.000đ qua MB lúc 14:20, mã GD 1234”.</p>
						</Tip>
					</>
				),
			},
		],
	},
	{
		id: "khach-hang",
		title: "Khách hàng",
		roles: `${ALL} (sale chỉ thấy khách của mình)`,
		steps: [
			{
				title: "Danh sách khách",
				img: "admin/24-khach-hang",
				imgAlt: "Trang Khách hàng",
				body: (
					<>
						<p>
							Mỗi khách là một số điện thoại, kèm người phụ trách, số đơn đã trả, tổng chi và lần đặt gần nhất. <Mark n={1} /> Tìm theo tên hoặc số điện
							thoại; <Mark n={2} /> lọc theo người phụ trách (admin).
						</p>
						<Tip>
							<p>
								Khách thuộc về người có link giới thiệu khách bấm <b>sau cùng</b> (trong 30 ngày) hoặc người giữ mã giảm giá khách nhập. Khách quay lại đặt
								không qua link vẫn tính cho người đang giữ khách.
							</p>
						</Tip>
					</>
				),
			},
			{
				title: "Chi tiết khách",
				img: "admin/25-chi-tiet-khach",
				imgAlt: "Chi tiết một khách",
				body: (
					<p>
						Bấm vào khách để xem lịch sử đặt xe, bấm <Ui>Gọi</Ui> hoặc <Ui>Nhắn Zalo</Ui>. Admin đổi được <b>nhân viên phụ trách</b> khách ở đây; các đơn sau
						sẽ tính cho người mới, đơn cũ giữ nguyên.
					</p>
				),
			},
		],
	},
	{
		id: "gioi-thieu",
		title: "Link giới thiệu và tạo đơn hộ khách",
		roles: ALL,
		steps: [
			{
				title: "Lần đầu: tạo link của bạn",
				img: "admin/33a-tao-link-gioi-thieu",
				imgAlt: "Ô tạo mã giới thiệu",
				body: (
					<>
						<p>
							Link giới thiệu cần một <b>mã giới thiệu</b> riêng cho mỗi người (ví dụ <b>tham</b> thì link là …/?ref=tham). Tài khoản chưa có mã thì trang
							này chưa có link:
						</p>
						<ul>
							<li>
								<b>Admin</b>: trang hiện ô <Ui>Tạo link giới thiệu của bạn</Ui>. Gõ mã ngắn (chữ thường không dấu và số, 2–20 ký tự) rồi bấm <Ui>Tạo link</Ui>.
							</li>
							<li>
								<b>Nhân viên bán</b>: nhờ admin đặt mã cho mình trong mục Cài đặt (sửa nhân sự, ô Mã giới thiệu).
							</li>
						</ul>
					</>
				),
			},
			{
				title: "Lấy link và mã QR của bạn",
				img: "admin/33-link-gioi-thieu",
				imgAlt: "Trang Link giới thiệu",
				body: (
					<>
						<ul>
							<li>
								<Mark n={1} /> <Ui>Sao chép link</Ui> rồi gửi cho khách qua Zalo, Facebook. Khách bấm link rồi đặt xe trong 30 ngày sẽ được tính cho bạn.
							</li>
							<li>
								<Mark n={2} /> <Ui>Tải mã QR</Ui> để in hoặc đăng lên mạng.
							</li>
							<li>
								<b>Link theo concert</b>: link mở thẳng trang đặt xe của concert đó, vẫn tính cho bạn.
							</li>
							<li>
								<Mark n={3} /> <Ui>Tạo đơn hộ khách</Ui>: mở trang đặt xe có sẵn mã của bạn để đặt giúp khách qua điện thoại. Nhập số điện thoại của khách
								(không phải của bạn) vì khách dùng số đó để điểm danh.
							</li>
						</ul>
					</>
				),
			},
			{
				title: "Mã giảm giá, doanh thu tháng và khách của bạn",
				img: "admin/34-link-gioi-thieu-2",
				imgAlt: "Mã giảm giá và khách của bạn",
				body: (
					<ul>
						<li>
							<b>Mã giảm giá của bạn</b>: khách nhập mã này cũng được tính cho bạn (nếu khách chưa có người phụ trách).
						</li>
						<li>
							<b>Doanh thu tháng này</b> của cả nhóm, xếp hạng.
						</li>
						<li>
							<b>Khách của tôi</b>: bấm <Ui>Zalo</Ui> để nhắn nhanh.
						</li>
					</ul>
				),
			},
		],
	},
	{
		id: "ma-giam-gia",
		title: "Mã giảm giá",
		roles: ADMIN,
		steps: [
			{
				title: "Danh sách mã",
				img: "admin/26-ma-giam-gia",
				imgAlt: "Trang Mã giảm giá",
				body: (
					<p>
						Bảng hiện mã, mức giảm, nhân viên giữ mã, số lượt đã dùng / tối đa, ngày hết hạn và trạng thái (<b>Đang dùng</b>, <b>Hết lượt</b>,{" "}
						<b>Hết hạn</b>). Bấm một dòng để sửa.
					</p>
				),
			},
			{
				title: "Tạo mã mới",
				img: "admin/27-them-ma",
				imgAlt: "Hộp thêm mã giảm giá",
				body: (
					<ul>
						<li>
							<b>Mã</b>: chữ và số viết liền, ví dụ THAM10.
						</li>
						<li>
							<b>Kiểu giảm</b>: số tiền (đồng) hoặc phần trăm.
						</li>
						<li>
							<b>Nhân viên giữ mã</b>: khách dùng mã sẽ tính cho người này; chọn “Không ai” cho mã chung.
						</li>
						<li>
							<b>Số lượt tối đa</b> và <b>Hết hạn</b>: để trống là không giới hạn.
						</li>
					</ul>
				),
			},
		],
	},
	{
		id: "nhan-su",
		title: "Cài đặt nhân sự",
		roles: ADMIN,
		steps: [
			{
				title: "Danh sách nhân sự",
				img: "admin/28-nhan-su",
				imgAlt: "Trang Cài đặt nhân sự",
				body: (
					<p>
						<Mark n={1} /> <Ui>Thêm nhân sự</Ui>; bấm một dòng để sửa; <Mark n={2} /> <Ui>Mật khẩu</Ui> để đặt lại mật khẩu cho người quên.
					</p>
				),
			},
			{
				title: "Thêm người mới",
				img: "admin/29-them-nhan-su",
				imgAlt: "Hộp thêm nhân sự",
				body: (
					<>
						<ul>
							<li>
								<b>Vai trò</b>: Quản trị viên, Nhân viên bán, hoặc Phụ xe (phụ xe không cần email, mật khẩu).
							</li>
							<li>
								<b>Email đăng nhập</b> và <b>Mật khẩu</b> (tối thiểu 8 ký tự; hệ thống gợi ý sẵn một mật khẩu ngẫu nhiên, nhớ chép lại trước khi lưu).
							</li>
							<li>
								<b>Mã giới thiệu</b>: chữ thường và số, ví dụ <b>tham</b>; tạo ra link <code>?ref=tham</code>.
							</li>
						</ul>
						<Tip tone="warn">
							<p>Dùng mật khẩu dài, khó đoán cho tài khoản admin. Không gửi mật khẩu qua nhóm chat chung.</p>
						</Tip>
					</>
				),
			},
			{
				title: "Sửa, khoá tài khoản, đặt lại mật khẩu",
				img: "admin/31-sua-nhan-su",
				imgAlt: "Hộp sửa nhân sự",
				more: [{ img: "admin/30-doi-mat-khau", alt: "Đặt mật khẩu mới" }],
				body: (
					<ul>
						<li>
							Bỏ tick <b>Đang hoạt động</b> để khoá người đã nghỉ: họ bị đăng xuất ngay trên mọi máy, khách và đơn cũ giữ nguyên.
						</li>
						<li>Đổi vai trò hay đặt lại mật khẩu cũng đăng xuất người đó trên mọi máy.</li>
						<li>Bạn không tự khoá hay tự hạ quyền tài khoản của chính mình được.</li>
					</ul>
				),
			},
		],
	},
	{
		id: "ngay-concert",
		title: "Việc cần làm theo từng mốc",
		roles: ADMIN,
		steps: [
			{
				title: "Trước khi mở bán",
				body: (
					<ul>
						<li>Tạo concert, ca xe, số chỗ; kiểm tra giờ mở bán, hạn đặt, hạn đổi vé.</li>
						<li>Kiểm tra danh sách điểm đón (đón / trả đúng chưa).</li>
						<li>Tạo mã giảm giá nếu có; nhắc nhân viên bán lấy link giới thiệu.</li>
						<li>
							Tick <b>Hiện trên web</b> rồi mở trang chủ kiểm tra lại như một khách.
						</li>
					</ul>
				),
			},
			{
				title: "Trong thời gian bán",
				body: (
					<ul>
						<li>
							Mỗi ngày xem <b>Cần xử lý tiền</b> (chấm đỏ trên menu) và các <b>yêu cầu đổi vé</b> ở Tổng quan.
						</li>
						<li>Theo dõi ghế còn trống; chặng sắp đầy thì thuê thêm xe và tăng số chỗ.</li>
					</ul>
				),
			},
			{
				title: "1–2 ngày trước concert",
				body: (
					<ul>
						<li>
							Thêm xe thuê cho từng chặng, bấm <b>Tự động chia xe</b>, kéo thả chỉnh lại.
						</li>
						<li>In QR điểm danh dán xe, in danh sách khách cho phụ xe.</li>
						<li>Gửi link màn hình phụ xe và PIN cho từng phụ xe.</li>
						<li>Khi đã xếp xe, khách tự thấy biển số và tài xế trong mục Tra cứu vé.</li>
					</ul>
				),
			},
			{
				title: "Ngày concert",
				body: (
					<ul>
						<li>
							Mở <b>Điểm danh trực tiếp</b> để xem xe nào còn thiếu người. Cần biết một xe cụ thể còn ai chưa lên: vào <b>Theo concert</b>, bấm concert rồi
							bấm xe đó.
						</li>
						<li>Phụ xe gọi khách chưa tới, điểm danh hộ khi cần.</li>
						<li>
							Đơn mới đặt sát giờ (đã thanh toán) chưa có xe: vào <b>Xếp xe</b> kéo vào xe còn chỗ.
						</li>
					</ul>
				),
			},
		],
	},
];

export default function AdminGuide() {
	const me = useContext(MeContext);
	const sections = me?.me.role === "admin" ? SECTIONS : SECTIONS.filter((s) => s.roles !== ADMIN);
	return (
		<div className="mx-auto flex max-w-[1000px] flex-col gap-10">
			<PageHeader title="Hướng dẫn sử dụng" />
			<p className="-mt-6 text-body-md text-muted-foreground">
				Từng tính năng của trang quản trị, kèm ảnh chụp màn hình. Số tròn màu cam <Mark n={1} /> khớp với ô được đánh dấu trên ảnh. Bấm vào ảnh để xem cỡ lớn.
				Dữ liệu trong ảnh là ví dụ.
			</p>
			<GuideToc sections={sections} />
			{sections.map((s, i) => (
				<GuideSectionView key={s.id} section={s} index={i} />
			))}
		</div>
	);
}
