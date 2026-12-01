# Task giao diện Web App - Quản lý nền tảng

> Danh sách task giao diện khu vực Quản lý nền tảng (admin) trong Web App. Không gồm màn hình người mua vé và ban tổ chức. Design system: [ADMIN_DESIGN.md](ADMIN_DESIGN.md).

---

## TASK 01 - KHUNG CHUNG (APP BAR, SIDEBAR, ĐIỀU HƯỚNG)

- [X] **1. Thanh trên cùng**

  - [X] Logo Tickeasy và nhãn môi trường "Quản trị nền tảng" luôn hiển thị
  - [X] Ô tìm kiếm toàn cục ở giữa (chi tiết ở mục 3)
  - [X] Chuyển ngôn ngữ vi/en, giữ nguyên trang đang xem
  - [X] Menu tài khoản: tên admin, Đăng xuất
- [X] **2. Thanh điều hướng trái**

  - [X] Nhóm theo công việc: Việc cần xử lý (Hồ sơ ban tổ chức, Thay đổi pháp lý, Duyệt sự kiện), Tiền (Quyết toán, Công nợ), Đối tác (Tổ chức, Người dùng), Nội dung (Danh mục, Sự kiện nổi bật, Mã giảm giá), Cấu hình (Tỷ lệ phí, Tham số hệ thống); "Tổng quan" nằm cuối
  - [X] Số việc chờ trên từng mục hàng đợi; có việc quá hạn thì đổi sang kiểu quá hạn và ghi rõ "3 quá hạn"
  - [X] 768px đến 1279px: thu thành drawer mở từ nút menu; dưới 768px: menu toàn màn hình
- [X] **3. Tìm kiếm toàn cục**

  - [X] Tìm theo email người dùng, tên hoặc mã số thuế tổ chức, tên hoặc mã sự kiện, mã đơn hàng
  - [X] Kết quả nhóm theo loại trong popover, đoạn khớp đánh dấu màu dạ quang
  - [X] Phím tắt `/` để focus, gợi ý phím tắt ngay trong ô
  - [X] Debounce khi gõ, hủy request cũ khi có request mới
- [X] **4. Đăng nhập và phân quyền**

  - [X] Route khu vực admin chỉ mở cho tài khoản Quản lý nền tảng; tài khoản khác nhận trang 403
  - [X] Chưa đăng nhập: chuyển sang Đăng nhập và quay lại đúng trang admin sau khi đăng nhập
  - [X] Phiên hết hạn hoặc bị thu hồi: đưa về Đăng nhập kèm thông báo lý do
  - [X] Trang mặc định sau đăng nhập là Việc cần xử lý, không phải Tổng quan
- [X] **5. Trang lỗi chung**

  - [X] 403: "Bạn không có quyền truy cập khu vực này"
  - [X] 404: "Không tìm thấy trang" và nút về Việc cần xử lý
  - [X] Lỗi hệ thống: thông báo kèm nút "Thử lại"; chỉ thay vùng lỗi, không thay cả trang khi một vùng lỗi

---

## TASK 02 - THÀNH PHẦN DÙNG CHUNG

- [X] **1. Bảng dữ liệu**

  - [X] Tiêu đề cột dính khi cuộn, sắp xếp bằng bấm tiêu đề, trạng thái sắp xếp qua `aria-sort`
  - [X] Chữ căn trái, số và tiền căn phải với `tnum`; cột đầu là liên kết mở chi tiết, tên dài cắt sau một dòng
  - [X] Ô trống hiển thị "-"; dòng do chính admin xử lý dùng nền dạ quang kèm chữ "Bạn đang xử lý"
  - [X] Phân trang "1-50 trong 1.284", chọn 25, 50, 100 dòng mỗi trang
  - [X] Khung xương tĩnh khi tải; rỗng: một câu và hành động; lọc rỗng: nút "Xóa bộ lọc"
  - [X] Dưới 768px chuyển thành danh sách dòng xếp chồng, tối đa bốn trường và thẻ trạng thái
  - [X] Chọn nhiều dòng chỉ để xuất dữ liệu, không có thao tác duyệt, từ chối, khóa, ghi nhận đã chi hàng loạt
  - [X] Phím `j` / `k` di chuyển dòng, `Enter` mở chi tiết
- [X] **2. Tab lọc trạng thái và bộ lọc**

  - [X] Tab theo trạng thái nghiệp vụ kèm số đếm ("Chờ duyệt 12")
  - [X] Tab, bộ lọc, sắp xếp và trang ghi lên query string để chia sẻ link
- [X] **3. Hiển thị dữ liệu**

  - [X] Thẻ trạng thái năm tông (info, warning, success, danger, neutral), tên trạng thái lấy theo tài liệu nghiệp vụ
  - [X] Ô tiền định dạng theo ngôn ngữ; số trừ luôn có dấu "−" và màu danger
  - [X] Ô mã (`code-md`) kèm nút sao chép khi hover hoặc focus dòng
  - [X] Hạn SLA theo ngày làm việc: "Còn 2 ngày", "Còn 5 giờ" (sắp hết), "Quá hạn 1 ngày" (quá hạn); ngưỡng lấy từ tham số hệ thống
  - [X] Ngày giờ theo `Asia/Ho_Chi_Minh`, có năm: "17/10/2026 14:05"
- [X] **4. Panel quyết định (trang duyệt)**

  - [X] Rộng 360px, dính theo cuộn; dưới 1280px chuyển xuống dưới nội dung; dưới 768px thu thành thanh dính đáy
  - [X] Trạng thái hiện tại và người xử lý; chưa ai nhận thì chỉ có nút "Nhận xử lý"
  - [X] Checklist tiêu chí; nút Duyệt chỉ bật khi đủ tiêu chí, kèm lý do khi vô hiệu
  - [X] Thứ tự nút: Duyệt, Yêu cầu bổ sung, Từ chối, Trả về hàng đợi
  - [X] Yêu cầu bổ sung: chọn trường cần sửa theo nhóm và ghi chú bắt buộc ngay trong panel
  - [X] Từ chối: hộp thoại chọn lý do từ danh mục, ghi chú bắt buộc, nêu hệ quả
- [X] **5. So sánh thay đổi**

  - [X] Hai cột "Đang hiển thị" và "Đề xuất", trường đã đổi đánh dấu dạ quang kèm nhãn "Đã đổi"
  - [X] Công tắc "Chỉ hiện trường đã đổi", bật sẵn khi có trên 10 trường
  - [X] Số tiền và số lượng hiển thị chênh lệch ("Giá: 500.000 ₫ → 650.000 ₫, +30%")
- [X] **6. Hộp thoại xác nhận**

  - [X] Tiêu đề là hành động và đối tượng; nội dung nêu hệ quả bằng số liệu thật
  - [X] Ô lý do bắt buộc khi nghiệp vụ yêu cầu
  - [X] Nút Hủy bên trái, nút xác nhận bên phải; focus ban đầu ở Hủy; không đóng khi bấm ra ngoài lúc đã nhập lý do
  - [X] Trạng thái đang xử lý bằng động từ tiếp diễn ("Đang duyệt..."), chống bấm lặp
- [X] **7. Khung xem giấy tờ**

  - [X] Chỉ tải khi bấm "Xem giấy tờ", không có ảnh thu nhỏ trong danh sách
  - [X] Phóng to, xoay 90 độ, xem từng mặt
  - [X] Ghi chú trên khung: mỗi lượt mở giấy tờ được ghi vào nhật ký thao tác
- [X] **8. Nhật ký thao tác và drawer**

  - [X] Nhật ký ở cuối mọi trang chi tiết: thời điểm, người thực hiện ("Hệ thống" với thao tác tự động), hành động, lý do; mới nhất lên đầu
  - [X] Drawer 480px xem nhanh bản ghi từ bảng, có liên kết "Mở trang chi tiết"; `Esc` đóng

---

## TASK 03 - SCREEN VIỆC CẦN XỬ LÝ (TRANG MẶC ĐỊNH)

- [X] **1. Ba bảng ngắn xếp dọc**

  - [X] Hồ sơ ban tổ chức và thay đổi pháp lý chờ duyệt
  - [X] Sự kiện mới và thay đổi quan trọng chờ duyệt
  - [X] Quyết toán cần xử lý: đã tính chưa duyệt chốt, gần hạn giải ngân D+15
  - [X] Mỗi bảng tối đa 10 dòng, sắp quá hạn lên đầu, liên kết "Xem tất cả 27"
  - [X] Bảng rỗng: một câu ("Không còn hồ sơ chờ duyệt")
- [X] **2. Nội dung**

  - [X] Không lời chào, không biểu đồ, không thẻ chỉ số

---

## TASK 04 - SCREEN HÀNG ĐỢI HỒ SƠ BAN TỔ CHỨC

- [X] **1. Tab và bộ lọc**

  - [X] Tab: Chờ duyệt, Đang xem xét, Cần bổ sung, Đã duyệt, Từ chối, Hết hạn
  - [X] Dòng mô tả số liệu dưới tiêu đề ("12 hồ sơ chờ, 3 quá hạn")
  - [X] Lọc theo tên pháp lý, mã số thuế, loại (Cá nhân / Doanh nghiệp), khoảng ngày nộp, người xử lý
- [X] **2. Bảng**

  - [X] Cột: tên pháp lý, loại, mã số thuế, ngày nộp, hạn SLA, người xử lý, trạng thái
  - [X] Mặc định sắp theo hạn SLA tăng dần
  - [X] Nút "Nhận xử lý" cuối dòng của hồ sơ chưa có người nhận
  - [X] Hồ sơ nộp lại sau bổ sung ghi rõ lần nộp và admin xử lý trước đó (đề xuất)

---

## TASK 05 - SCREEN DUYỆT HỒ SƠ BAN TỔ CHỨC

- [X] **1. Cột nội dung**

  - [X] Thông tin pháp lý theo loại hồ sơ: tên pháp lý, mã số thuế, người đại diện
  - [X] Liên hệ: địa chỉ, email, số điện thoại đã xác minh
  - [X] Tài khoản nhận tiền: ngân hàng, số tài khoản (`code-md`), tên chủ tài khoản
  - [X] Thông tin hiển thị: tên hiển thị, logo, mô tả
  - [X] Giấy tờ: CCCD hai mặt, đăng ký hộ kinh doanh hoặc giấy chứng nhận đăng ký doanh nghiệp, qua khung xem giấy tờ
  - [X] Phiên bản và thời điểm chấp thuận hợp đồng dịch vụ BTC
  - [X] Lịch sử các lần nộp, yêu cầu bổ sung trước đó và ghi chú; nhật ký thao tác
- [X] **2. Panel quyết định**

  - [X] Bốn tiêu chí duyệt dạng checklist: đủ thông tin và giấy tờ hợp lệ; tên pháp lý, mã số thuế, người đại diện khớp giấy tờ và dữ liệu thuế; tên chủ tài khoản khớp tên pháp lý và đúng loại tài khoản; không liên quan tổ chức bị khóa hoặc mạo danh
  - [X] Nhận xử lý, Trả về hàng đợi
  - [X] Duyệt: thông báo kết quả "Hồ sơ đã được duyệt. Tổ chức được kích hoạt."
  - [X] Yêu cầu bổ sung: chọn trường hoặc giấy tờ cần sửa, ghi chú bắt buộc, nêu thời hạn bổ sung 14 ngày
  - [X] Từ chối: lý do từ danh mục, ghi chú bắt buộc
  - [X] Báo lỗi khi máy chủ từ chối duyệt: người nộp đã gia nhập tổ chức khác, mã số thuế trùng tổ chức đang hoạt động
  - [X] Hồ sơ đã có admin khác nhận: chỉ xem, ẩn các nút quyết định

---

## TASK 06 - SCREEN THAY ĐỔI PHÁP LÝ VÀ TÀI KHOẢN NHẬN TIỀN

- [X] **1. Hàng đợi**

  - [X] Tab theo trạng thái; cột: tổ chức, loại thay đổi (pháp lý, tài khoản nhận tiền, người đại diện pháp luật), ngày gửi, hạn SLA, người xử lý, trạng thái
  - [X] Nhận xử lý, mặc định sắp theo hạn SLA
- [X] **2. Trang duyệt**

  - [X] So sánh hai cột "Đang hiệu lực" và "Đề xuất", kèm giấy tờ mới
  - [X] Ghi rõ "Thông tin cũ vẫn có hiệu lực trong thời gian chờ duyệt"
  - [X] Cảnh báo khi tổ chức có kỳ quyết toán chờ chi: không ghi nhận đã chi được cho tới khi yêu cầu này được xử lý
  - [X] Panel quyết định dùng lại bốn tiêu chí của hồ sơ ban tổ chức; Duyệt, Yêu cầu bổ sung, Từ chối
  - [X] Hiển thị mã số thuế ở chế độ chỉ đọc (không được đổi)

---

## TASK 07 - SCREEN HÀNG ĐỢI DUYỆT SỰ KIỆN

- [X] **1. Tab và bộ lọc**

  - [X] Tab: Sự kiện mới chờ duyệt, Thay đổi quan trọng chờ duyệt, Đã duyệt, Từ chối
  - [X] Lọc theo tên hoặc mã sự kiện, tổ chức, danh mục, thành phố, khoảng ngày gửi
- [X] **2. Bảng**

  - [X] Cột: tên sự kiện, ban tổ chức, loại yêu cầu (mới / thay đổi), ngày gửi, suất diễn gần nhất, người xử lý, trạng thái
  - [X] Sắp theo suất diễn gần nhất hoặc ngày gửi; sự kiện sắp mở bán lên đầu (đề xuất)

---

## TASK 08 - SCREEN DUYỆT SỰ KIỆN MỚI

- [X] **1. Bản xem trước có cấu trúc**

  - [X] Thông tin: tên, ban tổ chức, danh mục, địa điểm, thành phố, sức chứa, thời gian mở và kết thúc bán
  - [X] Banner 16:9, mô tả (HTML đã làm sạch), quy định, FAQ
  - [X] Suất diễn: ngày giờ bắt đầu, kết thúc, giờ mở và đóng soát vé
  - [X] Hạng vé và giá: tên, loại (có ghế / không đánh số), phân khu, giá, tổng số vé, giới hạn mỗi đơn, thời gian bán
  - [X] Sơ đồ ghế đã chọn (chỉ xem)
  - [X] Chính sách hoàn vé: Không hoàn hoặc bảng mốc thời gian và tỷ lệ; cảnh báo nếu mức nào vượt tỷ lệ hoàn tối đa
  - [X] Ưu đãi do BTC cấu hình: giá theo giai đoạn, ưu đãi nhóm, mã giảm giá
  - [X] Tỷ lệ phí sẽ được chốt khi duyệt kèm nguồn (theo sự kiện, theo ban tổ chức, mức chung)
- [X] **2. Panel quyết định**

  - [X] Nhận xử lý, Trả về hàng đợi
  - [X] Duyệt: nêu hệ quả "Tỷ lệ phí 5% được chốt cho toàn bộ vé của sự kiện"
  - [X] Từ chối: ghi chú lý do bắt buộc
  - [X] Cảnh báo khi tổ chức đang bị tạm khóa

---

## TASK 09 - SCREEN DUYỆT THAY ĐỔI QUAN TRỌNG

- [X] **1. So sánh thay đổi**

  - [X] Hai cột "Đang hiển thị" và "Đề xuất"; chỉ đánh dấu các trường thuộc nhóm phải duyệt lại: tên, địa điểm, lịch suất diễn, hủy suất diễn, tăng giá, giảm tổng số vé, thêm hạng vé, chính sách hoàn vé
  - [X] Lý do thay đổi BTC đã nhập
  - [X] Số liệu ảnh hưởng: số vé đã bán của suất hoặc hạng vé bị thay đổi
  - [X] Ghi rõ "Phiên bản đang hiển thị vẫn bán bình thường trong lúc chờ duyệt"
  - [X] Ghi rõ tỷ lệ phí đã chốt không đổi
- [X] **2. Panel quyết định**

  - [X] Duyệt: phiên bản mới thay thế phiên bản cũ; nêu số người có vé sẽ nhận thông báo thay đổi (đề xuất)
  - [X] Từ chối: ghi chú lý do bắt buộc, phiên bản đang hiển thị giữ nguyên
- [X] **3. Tra cứu sự kiện và gỡ nội dung vi phạm**

  - [X] Trang chi tiết sự kiện chỉ đọc, mở từ tìm kiếm toàn cục và trang tổ chức: trạng thái, tạm dừng bán, tỷ lệ phí đã chốt, lịch sử duyệt
  - [X] Gỡ mô tả hoặc banner vi phạm: hộp thoại xác nhận, lý do bắt buộc, ghi nhật ký
  - [X] Không có thao tác sửa, tạm dừng hay hủy sự kiện thay BTC

---

## TASK 10 - SCREEN DANH SÁCH QUYẾT TOÁN

- [X] **1. Tab và bộ lọc**

  - [X] Tab: Đã tính, Tạm giữ giải ngân, Đã duyệt, Đã chi một phần, Đã chi, Đã hủy
  - [X] Lọc theo sự kiện, tổ chức, khoảng mốc D, sắp đến hạn giải ngân
- [X] **2. Bảng**

  - [X] Cột: sự kiện, ban tổ chức, mốc D, hạn giải ngân D+15, doanh thu ròng, công nợ, trạng thái
  - [X] Hạn giải ngân hiển thị như hạn SLA (sắp đến hạn, quá hạn)
  - [X] Xuất CSV, toast khi xuất xong

---

## TASK 11 - SCREEN CHI TIẾT QUYẾT TOÁN

- [X] **1. Đầu trang**

  - [X] Tên sự kiện, ban tổ chức, thẻ trạng thái, mốc D, thời điểm lập, hạn giải ngân
  - [X] Doanh thu ròng hiển thị cỡ lớn
- [X] **2. Bảng kê dạng sổ**

  - [X] Doanh thu gộp, trừ giảm giá do BTC tài trợ, bù ngân sách sàn tài trợ, trừ phí nền tảng, trừ phí cổng thanh toán (thu và hoàn), trừ tiền hoàn cho người mua, cộng phần BTC hưởng từ vé hoàn, công nợ hủy sự kiện, điều chỉnh
  - [X] Dòng tổng doanh thu ròng có gạch đôi; số tiền đầy đủ đến đồng
  - [X] Chi tiết theo hạng vé: số lượng, đơn giá, thành tiền
  - [X] Dưới 768px giữ dạng bảng, cuộn ngang trong khung, cột đầu dính trái
- [X] **3. Tài khoản nhận tiền**

  - [X] Ngân hàng, số tài khoản, tên chủ tài khoản sẽ nhận
  - [X] Cảnh báo khi có yêu cầu đổi tài khoản nhận tiền đang chờ, kèm liên kết tới yêu cầu
- [X] **4. Hành động**

  - [X] Duyệt chốt số liệu (từ Đã tính hoặc Tạm giữ)
  - [X] Tạm giữ giải ngân: lý do bắt buộc; mở lại khi đã xử lý xong
  - [X] Xác nhận đã chi: tài khoản nhận, số tiền, mã tham chiếu chuyển khoản, thời điểm chuyển, chứng từ (đề xuất); hỗ trợ chi nhiều lần cho tới khi đủ
  - [X] Không cho xác nhận đã chi khi có yêu cầu đổi tài khoản nhận tiền đang chờ, nêu lý do
  - [X] Ghi chú của kế toán
- [X] **5. Lịch sử**

  - [X] Các lần chi: số tiền, tài khoản thực nhận tại thời điểm chi, mã tham chiếu, người ghi nhận
  - [X] Nhật ký thao tác

---

## TASK 12 - SCREEN CÔNG NỢ

- [X] **1. Danh sách**

  - [X] Tab: Chưa trả, Đã trả một phần, Đã trả, Đã hủy
  - [X] Cột: ban tổ chức, sự kiện, lý do (đền bù phí cổng do hủy sự kiện, điều chỉnh), số tiền, đã trả, còn lại, ngày phát sinh, trạng thái
  - [X] Tổng công nợ chưa thu theo bộ lọc
- [X] **2. Chi tiết và ghi nhận thanh toán**

  - [X] Liên kết tới kỳ quyết toán và sự kiện liên quan
  - [X] Ghi nhận BTC trả nợ: số tiền, mã tham chiếu, thời điểm, ghi chú; hộp thoại xác nhận
  - [X] Lịch sử các lần trả và nhật ký thao tác

---

## TASK 13 - SCREEN TỔ CHỨC

- [X] **1. Danh sách**

  - [X] Tìm theo tên pháp lý, tên hiển thị, mã số thuế
  - [X] Tab: Hoạt động, Tạm khóa
  - [X] Cột: tên pháp lý, mã số thuế, Người đại diện, số sự kiện đang bán, tỷ lệ phí riêng, công nợ chưa trả, trạng thái
  - [X] Xem nhanh bằng drawer
- [X] **2. Chi tiết tổ chức**

  - [X] Thông tin pháp lý, liên hệ, tài khoản nhận tiền, thông tin hiển thị (logo 24px cạnh tên)
  - [X] Thành viên: tên, email, vai trò, Người đại diện
  - [X] Sự kiện của tổ chức kèm trạng thái; kỳ quyết toán và công nợ
  - [X] Tỷ lệ phí riêng và liên kết sang Tỷ lệ phí
  - [X] Lịch sử khóa và mở kèm lý do; nhật ký thao tác
- [X] **3. Hành động**

  - [X] Tạm khóa tổ chức: lý do bắt buộc, hệ quả bằng số liệu thật ("4 sự kiện đang bán sẽ tạm dừng. Vé đã bán vẫn có hiệu lực. Không thể tạo hoặc gửi duyệt sự kiện mới.")
  - [X] Mở khóa tổ chức: lý do bắt buộc
  - [X] Chỉ định lại Người đại diện: chọn trong số Quản lý tổ chức hiện có, ghi chú văn bản xác nhận ngoài hệ thống
  - [X] Gỡ thông tin hiển thị vi phạm (tên hiển thị, logo, mô tả): lý do bắt buộc

---

## TASK 14 - SCREEN NGƯỜI DÙNG

- [X] **1. Danh sách**

  - [X] Tìm theo email, tên
  - [X] Tab: Hoạt động, Đã khóa
  - [X] Cột: tên, email, phương thức đăng nhập, tổ chức và vai trò (nếu có), ngày tạo, trạng thái
  - [X] Xem nhanh bằng drawer
- [X] **2. Chi tiết người dùng**

  - [X] Hồ sơ cơ bản, tư cách thành viên tổ chức
  - [X] Số đơn hàng, số vé hợp lệ (chỉ xem, không sửa vé hay đơn)
  - [X] Lịch sử khóa và mở kèm lý do; nhật ký thao tác
- [X] **3. Khóa và mở tài khoản**

  - [X] Khóa: lý do bắt buộc, hệ quả "Tài khoản không đăng nhập được, các phiên hiện tại bị thu hồi, tư cách thành viên tổ chức bị vô hiệu hóa. Vé đã mua vẫn có hiệu lực."
  - [X] Tài khoản là Người đại diện: cảnh báo và gợi ý tạm khóa tổ chức hoặc chỉ định lại Người đại diện, kèm liên kết
  - [X] Mở khóa: lý do bắt buộc
  - [X] Không có thao tác khóa với tài khoản Quản lý nền tảng

---

## TASK 15 - SCREEN DANH MỤC

- [X] **1. Danh sách có thứ tự**

  - [X] Cột: tên tiếng Việt, tên tiếng Anh, slug, số sự kiện, bật/tắt
  - [X] Sắp xếp bằng nút Lên / Xuống; kéo thả là phương án phụ (đề xuất)
- [X] **2. Tạo và sửa**

  - [X] Tên vi, tên en bắt buộc; slug tự sinh, sửa được, kiểm tra trùng
  - [X] Tắt danh mục: nêu số sự kiện đang thuộc danh mục và hệ quả trên trang người mua

---

## TASK 16 - SCREEN SỰ KIỆN NỔI BẬT

- [X] **1. Danh sách đang ghim**

  - [X] Banner nhỏ 16:9 rộng 96px, tên sự kiện, ban tổ chức, suất gần nhất, trạng thái bán hiện tại
  - [X] Cảnh báo sự kiện đã hủy, đã kết thúc, tạm dừng bán hoặc hết vé đang được ghim
  - [X] Sắp thứ tự bằng nút Lên / Xuống; gỡ khỏi nổi bật
- [X] **2. Thêm sự kiện**

  - [X] Tìm sự kiện đã duyệt theo tên hoặc mã; không chọn được sự kiện đã hủy hoặc đã kết thúc
  - [X] Thiếu banner hiển thị khung "Chưa có banner"

---

## TASK 17 - SCREEN MÃ GIẢM GIÁ SÀN

- [X] **1. Danh sách**

  - [X] Tab: Hoạt động, Tạm dừng, Hết lượt, Hết hạn, Nháp
  - [X] Cột: mã, loại giảm, mức giảm và mức trần, phạm vi, đã dùng trên tổng lượt, hiệu lực, trạng thái
- [X] **2. Tạo và sửa mã**

  - [X] Ghi rõ "Do Tickeasy tài trợ, ban tổ chức nhận đủ doanh thu theo giá niêm yết"
  - [X] Mã (duy nhất), loại giảm (phần trăm hoặc số tiền cố định), mức giảm; mức giảm tối đa bắt buộc khi giảm theo phần trăm
  - [X] Phạm vi: toàn sàn, theo danh mục hoặc theo sự kiện
  - [X] Thời gian hiệu lực, tổng lượt dùng, lượt dùng mỗi tài khoản (mặc định 1), giá trị đơn hàng tối thiểu
  - [X] Validate: mã trùng, ngày kết thúc trước ngày bắt đầu, mức giảm không hợp lệ
- [X] **3. Chi tiết và thao tác**

  - [X] Tạm dừng và mở lại; nêu số lượt đã dùng
  - [X] Lịch sử sử dụng: đơn hàng, sự kiện, số tiền giảm, thời điểm
  - [X] Tổng ngân sách đã chi cho mã (đề xuất)

---

## TASK 18 - SCREEN TỶ LỆ PHÍ

- [X] **1. Ba vùng theo thứ tự ưu tiên áp dụng**

  - [X] Theo sự kiện: tìm sự kiện chưa duyệt lần đầu, đặt tỷ lệ riêng; sự kiện đã chốt phí chỉ hiển thị tỷ lệ đã chốt
  - [X] Theo ban tổ chức: tìm tổ chức, đặt tỷ lệ riêng và ghi chú thỏa thuận; xóa để quay về mức chung
  - [X] Mức chung toàn nền tảng
  - [X] Mỗi mức ghi thời điểm hiệu lực và người cập nhật
- [X] **2. Lưu**

  - [X] Trường tỷ lệ có hậu tố "%" và giới hạn hợp lệ dưới trường
  - [X] Câu cố định trên nút Lưu: "Mức mới chỉ áp dụng cho sự kiện được duyệt sau khi lưu. Sự kiện đã duyệt giữ nguyên tỷ lệ đã chốt."
  - [X] Trạng thái "Có thay đổi chưa lưu" và cảnh báo khi rời trang
  - [X] Lịch sử thay đổi tỷ lệ phí

---

## TASK 19 - SCREEN THAM SỐ HỆ THỐNG

- [X] **1. Duyệt hồ sơ và nhân sự** (Identity — `/api/v1/admin/system-parameters/review`)

  - [X] SLA xử lý hồ sơ (mặc định 2 ngày làm việc)
  - [X] Thời hạn bổ sung hồ sơ (14 ngày) và số ngày nhắc trước (3 ngày)
  - [X] Thời hạn lời mời nhân sự (7 ngày)
- [X] **2. Tài chính** (Catalog — `/api/v1/admin/system-parameters/finance`)

  - [X] Tỷ lệ hoàn tối đa trong chính sách hoàn vé (mặc định 80%)
- [X] **3. Quyết toán** (Analytics — `/api/v1/admin/system-parameters/settlement`)

  - [X] Số ngày làm việc sau mốc D nhắc xử lý quyết toán (D+3) và hạn giải ngân (D+15)
- [X] **4. Vận hành** (Catalog — `/api/v1/admin/system-parameters/operations`)

  - [X] Thời gian giữ chỗ (900 giây), số vé tối đa/đơn (10), ngưỡng bật phòng chờ ảo (5000), cửa sổ check-in trước/sau giờ diễn (120/60 phút), SLA duyệt sự kiện (2 ngày làm việc)
- [X] **5. Lưu**

  - [X] Mỗi nhóm có giải thích ngắn hệ quả và nút Lưu riêng
  - [X] Ghi rõ hiệu lực: SLA duyệt hồ sơ & sự kiện áp dụng ngay cho hàng đợi đang chờ; hạn bổ sung, lời mời, trần hoàn (snapshot khi duyệt) và quyết toán chỉ áp dụng cho bản ghi mới
  - [X] Người và thời điểm cập nhật gần nhất; nhật ký thay đổi

---

## TASK 20 - SCREEN TỔNG QUAN (DASHBOARD)

- [X] **1. Chỉ số**

  - [X] Một hàng trong một panel: GMV, số ban tổ chức đang hoạt động, số sự kiện đang bán, số vé bán
  - [X] Bộ chọn kỳ (7 ngày, 30 ngày, tháng này, tùy chọn); dòng so sánh kỳ trước bằng chữ
  - [X] Số tiền lớn rút gọn ("12,4 tỷ ₫"), hover hiện số đầy đủ
  - [X] Doanh thu phí nền tảng, số vé hoàn (đề xuất)
- [X] **2. Biểu đồ và bảng**

  - [X] Biểu đồ đường GMV theo thời gian, chuỗi so sánh kỳ trước; nút "Xem dạng bảng"
  - [X] Bảng top sự kiện theo GMV
  - [X] Không biểu đồ tròn, không lưới thẻ, không sparkline
