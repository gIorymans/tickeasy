# Task giao diện Web App - Ban tổ chức

> Danh sách task giao diện Web App cho không gian tổ chức (Quản lý tổ chức, Người đại diện, Nhân viên quản lý sự kiện) và luồng đăng ký BTC. Không gồm màn hình người mua vé, quản lý nền tảng và app soát vé. Thiết kế: [ORGRANIZATION_DESIGN.md](ORGRANIZATION_DESIGN.md).


---

## TASK 01 - KHUNG KHÔNG GIAN TỔ CHỨC (HEADER, ĐIỀU HƯỚNG, PHÂN QUYỀN)

- [ ] **1. Header cấp tổ chức**
  - [ ] Logo Tickeasy, đường chia dọc, logo và tên hiển thị tổ chức kèm vai trò người dùng ("Quản lý tổ chức")
  - [ ] 5 mục điều hướng chữ: Sự kiện, Mẫu sơ đồ ghế, Nhân sự, Quyết toán, Tổ chức; mục đang chọn gạch chân 2px
  - [ ] Nhân viên quản lý sự kiện chỉ thấy Sự kiện, Mẫu sơ đồ ghế, Nhân sự
  - [ ] Chuông thông báo kèm số chưa đọc, menu tài khoản có lối "Chuyển sang mua vé"
  - [ ] Chuyển ngôn ngữ vi/en, giữ nguyên trang đang xem
  - [ ] Điện thoại: header thu còn logo tổ chức, tên trang hiện tại, nút menu mở bottom sheet chứa 5 mục

- [ ] **2. Khung hồ sơ sự kiện (dùng chung các tab của một sự kiện)**
  - [ ] Phần đầu `event-header`: khối ngày suất gần nhất kèm "+N suất", tên sự kiện (tối đa 2 dòng), thẻ trạng thái, dòng địa điểm · thành phố · số suất · tỷ lệ phí đã chốt (chỉ Quản lý tổ chức)
  - [ ] Một hành động chính theo trạng thái: Nháp "Gửi duyệt", Bị từ chối "Sửa và gửi lại", Đang bán "Tạm dừng bán" + "Xem trang sự kiện", Tạm dừng bán "Mở bán lại"
  - [ ] Thông báo trạng thái dưới phần đầu: thay đổi đang chờ duyệt, bị từ chối (ghi chú admin nguyên văn), đang tạm dừng bán (người, thời điểm)
  - [ ] Hàng tab dính khi cuộn: Tổng quan, Thông tin, Suất diễn, Hạng vé và sơ đồ, Khuyến mãi, Người tham dự, Thông báo, Nhân sự sự kiện, Quyết toán (chỉ Quản lý tổ chức, chỉ hiện khi đã có quyết toán)
  - [ ] Điện thoại: hàng tab cuộn ngang, tab đang chọn luôn nằm trong vùng nhìn thấy

- [ ] **3. Phân quyền hiển thị**
  - [ ] Bảo vệ route không gian tổ chức: chưa đăng nhập về Đăng nhập; chưa là thành viên tổ chức về không gian cá nhân
  - [ ] Ẩn module, cột, nút mà vai trò không bao giờ có quyền (quyết toán, phí, doanh thu ròng, hủy sự kiện với Nhân viên quản lý sự kiện)
  - [ ] Nhân viên quản lý sự kiện chỉ thấy sự kiện được gán; mở URL sự kiện không được gán hiện trang "Không có quyền truy cập"
  - [ ] Quyền bị chặn vì trạng thái dữ liệu: nút vô hiệu kèm lý do
  - [ ] Vùng chức năng riêng của Người đại diện có ghi chú "Chỉ Người đại diện"; Quản lý tổ chức khác thấy nội dung nhưng không thấy nút
  - [ ] Tổ chức bị tạm khóa: dải thông báo trên cùng kèm lý do, khóa tạo và gửi duyệt sự kiện mới
  - [ ] Bị gỡ khỏi tổ chức hoặc đổi vai trò trong phiên: thao tác kế tiếp báo mất quyền và tải lại điều hướng

- [ ] **4. Thành phần dùng chung**
  - [ ] Bảng số liệu: tiêu đề dính, cột số căn phải `tnum`, dòng tổng, sắp xếp theo cột, phân trang 50 dòng "1-50 trên 12.000 vé"
  - [ ] Bảng trên điện thoại: bảng đối tượng chuyển thành danh sách dòng xếp chồng; bảng nhiều cột cuộn ngang trong khung, cột đầu dính trái
  - [ ] Thẻ trạng thái 5 kiểu (positive, waiting, attention, negative, neutral) theo bảng trong thiết kế
  - [ ] Định dạng tiền VND đầy đủ, khoản trừ dùng dấu −, tỷ lệ theo quy tắc viết số
  - [ ] Hộp thoại xác nhận phá hủy: focus ban đầu vào nút "Giữ", Esc đóng, nút `button-danger` động từ cụ thể
  - [ ] Ô nhập OTP 6 ô, dán cả chuỗi, `autocomplete="one-time-code"`, đếm ngược gửi lại mã
  - [ ] Vùng tải tệp: định dạng, dung lượng, tỷ lệ khuyến nghị; tên tệp, ảnh thu nhỏ, nút "Thay tệp"
  - [ ] Trạng thái rỗng (một câu + một hành động), đang tải (khung xương tĩnh), lỗi (giữ dữ liệu đã nhập)

---

## TASK 02 - SCREEN ĐĂNG KÝ BAN TỔ CHỨC

- [ ] **1. Điều kiện trước khi đăng ký**
  - [ ] Lối vào từ "Trở thành ban tổ chức" ở footer và menu tài khoản
  - [ ] Chặn kèm lý do: đã là thành viên tổ chức khác, đang có hồ sơ được xử lý
  - [ ] Bắt buộc xác minh số điện thoại bằng OTP SMS trước khi nộp

- [ ] **2. Biểu mẫu nhiều bước có đánh số**
  - [ ] Bước 1 Thông tin pháp lý: loại hình (Cá nhân / Hộ kinh doanh hoặc Doanh nghiệp / Tổ chức), tên pháp lý, mã số thuế, giấy tờ theo loại hình (CCCD hai mặt, đăng ký hộ kinh doanh, giấy chứng nhận đăng ký doanh nghiệp)
  - [ ] Bước 2 Người đại diện: cá nhân đăng ký hoặc người đại diện pháp luật kèm CCCD hai mặt; địa chỉ, email, số điện thoại đã xác minh
  - [ ] Bước 3 Tài khoản nhận tiền: ngân hàng, số tài khoản, tên chủ tài khoản; ghi chú tên chủ tài khoản phải khớp tên pháp lý
  - [ ] Bước 4 Hiển thị: tên hiển thị bắt buộc, logo, mô tả
  - [ ] Bước 5 Hợp đồng: xem và chấp thuận hợp đồng dịch vụ BTC (giữ tiền, phí nền tảng, phí cổng thanh toán, công nợ khi hủy sự kiện), rồi nộp hồ sơ
  - [ ] Báo lỗi mã số thuế đã được dùng bởi tổ chức đang hoạt động hoặc hồ sơ đang chờ duyệt
  - [ ] Tự lưu nháp, quay lại bước trước không mất dữ liệu

- [ ] **3. Trang trạng thái hồ sơ**
  - [ ] Trạng thái: Nháp, Chờ duyệt, Đang xem xét, Cần bổ sung, Đã duyệt, Từ chối, Hết hạn
  - [ ] Hạn xử lý dự kiến (2 ngày làm việc mỗi lượt nộp)
  - [ ] Cần bổ sung: liệt kê đúng trường admin yêu cầu sửa kèm ghi chú nguyên văn, chỉ mở các trường đó, còn lại khóa; hiển thị hạn bổ sung 14 ngày
  - [ ] Từ chối: lý do và ghi chú; Từ chối hoặc Hết hạn có nút đăng ký lại
  - [ ] Đã duyệt: chuyển vào không gian tổ chức

---

## TASK 03 - SCREEN DANH SÁCH SỰ KIỆN

- [ ] **1. Tiêu đề và bộ lọc**
  - [ ] Tiêu đề "Sự kiện" và nút vàng "Tạo sự kiện" cùng một hàng
  - [ ] Chip lọc trạng thái kèm số lượng ("Đang bán 3", "Nháp 2")
  - [ ] Tìm theo tên sự kiện (đề xuất)

- [ ] **2. Danh sách theo việc cần làm**
  - [ ] Nhóm "Cần xử lý" (bị từ chối, thay đổi bị từ chối, quyết toán tạm giữ) luôn trên cùng khi có
  - [ ] Nhóm "Đang bán và sắp diễn" xếp theo suất diễn gần nhất
  - [ ] Nhóm "Nháp và chờ duyệt"
  - [ ] Nhóm "Đã kết thúc" và "Đã hủy" thu gọn

- [ ] **3. Dòng sự kiện**
  - [ ] Khối ngày, banner 16:9, tên sự kiện tối đa 2 dòng, thẻ trạng thái
  - [ ] Cột số: vé đã bán / tổng phát hành kèm thanh tiến độ, doanh thu gộp (chỉ vai trò có quyền)
  - [ ] Dòng việc tiếp theo bằng chữ: "Admin yêu cầu sửa 2 mục", "Còn thiếu chính sách hoàn vé", "Quyết toán sẵn sàng"
  - [ ] Cả dòng là liên kết sang tab Tổng quan, không có menu ba chấm
  - [ ] Điện thoại: cột số xuống dưới tên sự kiện

- [ ] **4. Trạng thái rỗng**
  - [ ] Chưa có sự kiện: "Chưa có sự kiện nào" và nút "Tạo sự kiện"
  - [ ] Nhân viên quản lý sự kiện chưa được gán sự kiện nào: giải thích và hướng dẫn liên hệ Quản lý tổ chức

---

## TASK 04 - SCREEN TẠO SỰ KIỆN BƯỚC 1 - THÔNG TIN

- [ ] **1. Khung trình tạo sự kiện (dùng chung bước 1 đến 5)**
  - [ ] Hàng bước: 1 Thông tin, 2 Suất diễn, 3 Sơ đồ và hạng vé, 4 Chính sách bán và hoàn vé, 5 Xem lại và gửi duyệt; điện thoại hiện "Bước 3/5 · Sơ đồ và hạng vé" và thanh tiến độ mảnh
  - [ ] Biểu mẫu 720px bên trái; cột phải 4/12 "Xem trước trên trang người mua" dùng component phía người mua; điện thoại mở xem trước toàn màn hình
  - [ ] Tự lưu nháp khi rời trường, dòng "Đã lưu nháp lúc 14:02"
  - [ ] Quay lại bước trước không mất dữ liệu; nút "Tiếp tục" vô hiệu kèm danh sách lỗi khi bước hiện tại còn lỗi

- [ ] **2. Thông tin sự kiện**
  - [ ] Tên sự kiện (vi, en), danh mục
  - [ ] Banner tải lên, khung cắt 16:9 đúng như phía người mua
  - [ ] Mô tả chi tiết (vi, en) bằng trình soạn văn bản có định dạng
  - [ ] Quy định sự kiện (vi, en)
  - [ ] FAQ: thêm, sửa, xóa, sắp xếp câu hỏi và câu trả lời (vi, en)

- [ ] **3. Địa điểm**
  - [ ] Tên địa điểm, thành phố, địa chỉ (vi, en)
  - [ ] Chọn vị trí trên bản đồ để lấy tọa độ
  - [ ] Sức chứa tối đa của địa điểm, dùng làm ràng buộc cho tổng vé và sơ đồ ghế

---

## TASK 05 - SCREEN TẠO SỰ KIỆN BƯỚC 2 - SUẤT DIỄN

- [ ] **1. Danh sách suất diễn**
  - [ ] Thêm, sửa, xóa suất diễn: giờ bắt đầu, giờ kết thúc
  - [ ] Giờ mở và đóng soát vé của từng suất, có giá trị mặc định theo giờ bắt đầu
  - [ ] Trường ngày giờ ghi rõ múi giờ địa điểm ("Giờ Việt Nam, GMT+7")
  - [ ] Validate: kết thúc sau bắt đầu, khung soát vé hợp lệ, cảnh báo suất trùng giờ
  - [ ] Nhân bản suất diễn để tạo nhanh nhiều suất (đề xuất)
  - [ ] Nhiều hơn 6 suất thì nhóm theo tháng

---

## TASK 06 - SCREEN TẠO SỰ KIỆN BƯỚC 3 - SƠ ĐỒ VÀ HẠNG VÉ

- [ ] **1. Chọn sơ đồ ghế**
  - [ ] Chọn mẫu sơ đồ ghế có sẵn của tổ chức, xem trước sơ đồ và danh sách phân khu
  - [ ] Lối tạo mẫu mới mở trình dựng sơ đồ ghế (TASK 09), quay lại đúng bước này
  - [ ] Sự kiện chỉ có vé không đánh số: cho phép tạo phân khu không đánh số không cần sơ đồ ghế
  - [ ] Ghi chú: hệ thống nhân bản sơ đồ cho từng suất diễn, tồn kho mỗi suất độc lập

- [ ] **2. Bảng hạng vé**
  - [ ] Cột: tên (vi, en), loại (Có ghế / Không đánh số), phân khu áp dụng (ô màu kèm tên), giá, tổng số vé, tối đa mỗi đơn, thời gian bán
  - [ ] Thêm, sửa, xóa hạng vé; kết hợp hạng có ghế và không đánh số trong cùng sự kiện
  - [ ] Hạng không đánh số không gán ghế cụ thể, chỉ quản lý theo số lượng ở phân khu riêng
  - [ ] Ràng buộc cạnh trường: tổng sức chứa không vượt sức chứa địa điểm, thời gian bán nằm trong thời gian mở bán sự kiện
  - [ ] Trường tiền có hậu tố "₫", tự định dạng hàng nghìn khi rời trường

- [ ] **3. Giá ưu đãi theo giai đoạn hoặc số lượng**
  - [ ] Dòng con thụt vào dưới hạng vé: giá ưu đãi kèm điều kiện thời gian ("đến 20/10/2026") hoặc số lượng ("cho 100 vé đầu")
  - [ ] Validate giá ưu đãi thấp hơn giá chuẩn, số lượng không vượt tổng vé của hạng

- [ ] **4. Tóm tắt**
  - [ ] Số phân khu, tổng ghế, sức chứa không đánh số, tổng vé phát hành
  - [ ] Cảnh báo khi tổng sức chứa vượt sức chứa địa điểm

---

## TASK 07 - SCREEN TẠO SỰ KIỆN BƯỚC 4 - CHÍNH SÁCH BÁN VÀ HOÀN VÉ

- [ ] **1. Chính sách bán**
  - [ ] Thời điểm mở bán và kết thúc bán của sự kiện
  - [ ] Giới hạn số vé mỗi tài khoản cho sự kiện (đề xuất)
  - [ ] Bật phòng chờ ảo cho sự kiện đông người (đề xuất)
  - [ ] Yêu cầu CCCD người nhận vé để kiểm soát danh tính (đề xuất)

- [ ] **2. Chính sách hoàn vé**
  - [ ] Chọn mẫu: Không hoàn hoặc Hoàn có điều kiện thời gian
  - [ ] Hoàn có điều kiện: bảng mốc (trước N ngày so với giờ diễn) và tỷ lệ hoàn; thêm, xóa mốc
  - [ ] Ràng buộc tỷ lệ không vượt mức trần do admin cấu hình ("Tối đa 80% giá vé"), các mốc giảm dần theo thời gian
  - [ ] Ghi chú cố định: sự kiện hoặc suất bị hủy luôn hoàn 100% cho người mua, bất kể chính sách
  - [ ] Xem trước câu chữ chính sách như người mua thấy

- [ ] **3. Phí**
  - [ ] Hiển thị tỷ lệ phí nền tảng dự kiến và ghi chú tỷ lệ sẽ chốt khi sự kiện được duyệt lần đầu (chỉ Quản lý tổ chức)
  - [ ] Ví dụ trên một vé: giá vé, phí nền tảng, phí cổng thanh toán ước tính, doanh thu ròng (đề xuất)

---

## TASK 08 - SCREEN TẠO SỰ KIỆN BƯỚC 5 - XEM LẠI VÀ GỬI DUYỆT

- [ ] **1. Xem lại**
  - [ ] Liệt kê từng vùng (Thông tin, Suất diễn, Sơ đồ và hạng vé, Chính sách) kèm liên kết "Sửa" về đúng bước
  - [ ] Mục còn thiếu hoặc lỗi ghi thành danh sách chữ đỏ ở đầu trang, mỗi mục có liên kết tới trường

- [ ] **2. Gửi duyệt**
  - [ ] Nút vàng "Gửi duyệt", trạng thái "Đang gửi duyệt...", chống bấm lặp
  - [ ] Thành công: sự kiện chuyển Chờ duyệt, về hồ sơ sự kiện kèm thông báo đang chờ admin
  - [ ] Tổ chức bị tạm khóa: vô hiệu nút kèm lý do

- [ ] **3. Nháp và bị từ chối**
  - [ ] Xóa nháp chưa từng được duyệt: lối "Xóa nháp" ở vùng "Thao tác khác", hộp thoại xác nhận
  - [ ] Bị từ chối: hiển thị ghi chú admin nguyên văn, "Sửa và gửi lại" mở lại trình tạo

---

## TASK 09 - SCREEN MẪU SƠ ĐỒ GHẾ

- [ ] **1. Danh sách mẫu**
  - [ ] Bảng mẫu: tên, số phân khu, tổng ghế, sức chứa không đánh số, số sự kiện đang dùng, trạng thái khóa
  - [ ] Nút vàng "Tạo mẫu sơ đồ"; nhân bản mẫu có sẵn (đề xuất)
  - [ ] Empty: "Chưa có mẫu sơ đồ ghế nào" và nút tạo mẫu

- [ ] **2. Trình dựng sơ đồ (desktop từ 1024px)**
  - [ ] Thanh công cụ trên, khung dựng giữa (phóng to, kéo, không quán tính), `inspector-panel` 320px bên phải
  - [ ] Công cụ: tạo phân khu, thêm dãy ghế (số hàng, số ghế mỗi hàng, cách đánh số), chọn nhiều ghế, xóa ghế, đổi nhãn; nút luôn có nhãn chữ
  - [ ] Inspector: tên, loại (Có ghế / Không đánh số), màu (7 màu gợi ý và ô nhập hex), sức chứa hoặc số ghế
  - [ ] Cảnh báo bằng chữ khi màu tự chọn tương phản thấp, vẫn cho lưu
  - [ ] Phần tử đang chọn có viền 2px `info`; ghế tối thiểu 20px, nhãn ghế hiện từ mức phóng 100%
  - [ ] Chế độ "Xem như người mua" tô thử ghế không chọn được cạnh màu phân khu
  - [ ] Thao tác bàn phím: chọn, di chuyển bằng phím mũi tên, xóa
  - [ ] Bảng tóm tắt dưới khung: số phân khu, tổng ghế, sức chứa không đánh số
  - [ ] Hoàn tác / làm lại (đề xuất)

- [ ] **3. Trạng thái khóa và màn hình nhỏ**
  - [ ] Sơ đồ gắn với suất đang bán: ẩn công cụ, hiện "Sơ đồ đã khóa vì suất diễn đã mở bán. Tạo mẫu mới để dùng cho sự kiện khác."
  - [ ] Dưới 1024px: chỉ xem sơ đồ và danh sách phân khu, kèm câu "Mở trên máy tính để dựng hoặc sửa sơ đồ ghế"

---

## TASK 10 - SCREEN TỔNG QUAN SỰ KIỆN

- [ ] **1. Dải chỉ số**
  - [ ] Tối đa 4 ô trong một khối: vé đã bán / tổng phát hành, doanh thu gộp, vé đã hoàn, tỷ lệ vào cổng (chỉ hiện từ khi mở soát vé suất đầu)
  - [ ] Không mũi tên tăng giảm, không sparkline; điện thoại lưới 2 x 2
  - [ ] Dòng "Số liệu cập nhật lúc 14:05" theo read-model

- [ ] **2. Bảng hạng vé**
  - [ ] Mỗi hạng: đã bán / tổng kèm thanh tiến độ, doanh thu gộp; thẻ "Sắp hết" khi dưới 10% còn lại, "Hết vé" khi hết
  - [ ] Lọc theo suất diễn
  - [ ] Dòng tổng

- [ ] **3. Biểu đồ vé bán theo ngày**
  - [ ] Cột theo ngày (vé bán, doanh thu gộp), nhiều hạng dùng thang 4 sắc mực theo giá giảm dần, quá 4 hạng gộp "Hạng khác"
  - [ ] Ngày chưa có dữ liệu hiển thị giá trị 0; popover ngày, số vé, doanh thu khi rê chuột hoặc focus
  - [ ] Nút "Xem dạng bảng"
  - [ ] Chưa bán được vé: "Chưa có vé nào được bán. Biểu đồ sẽ hiển thị từ ngày mở bán ..."

- [ ] **4. Bảng suất diễn**
  - [ ] Ngày giờ, trạng thái, vé đã bán / tổng, tỷ lệ vào cổng theo suất

- [ ] **5. Cột phải "Việc cần làm" và phí**
  - [ ] Các mục đang chờ xử lý kèm liên kết đến chỗ sửa; điện thoại đưa lên đầu trang
  - [ ] Phí nền tảng đã chốt kèm ngày chốt (chỉ Quản lý tổ chức)

- [ ] **6. Ngày diễn**
  - [ ] Suất đang trong khung soát vé: khối vào cổng thời gian thực lên đầu, số đã vào trên tổng vé, thanh tiến độ, "Cập nhật lúc 19:42:10"
  - [ ] Lối tắt "Gửi thông báo cho người có vé"
  - [ ] Số đổi ngay không chạy số; `aria-live` ở các mốc 25%, 50%, 75%, 90%
  - [ ] Thiết kế cho điện thoại trước

---

## TASK 11 - SCREEN SỬA SỰ KIỆN ĐÃ DUYỆT (THÔNG TIN, SUẤT DIỄN, HẠNG VÉ VÀ SƠ ĐỒ)

- [ ] **1. Biểu mẫu theo vùng**
  - [ ] Tab Thông tin, Suất diễn, Hạng vé và sơ đồ là biểu mẫu từng vùng, không đánh số bước
  - [ ] Nhãn "Cần duyệt lại" ngay sau nhãn trường thuộc nhóm thay đổi quan trọng: tên sự kiện, địa điểm, ngày giờ suất diễn, tăng giá, giảm tổng số vé, thêm hạng vé, chính sách hoàn vé
  - [ ] Thay đổi không cần duyệt (mô tả, banner, FAQ, tăng số vé trong sức chứa) lưu và có hiệu lực ngay
  - [ ] Ràng buộc cạnh trường: "Không nhỏ hơn 1.284 vé đã bán", "Sức chứa địa điểm: 15.000"
  - [ ] Sơ đồ đã khóa khi suất đang bán: vô hiệu kèm lý do

- [ ] **2. Gửi duyệt thay đổi**
  - [ ] Hộp thoại `change-diff`: tên trường, giá trị cũ gạch ngang, giá trị mới đậm
  - [ ] Ô "Lý do thay đổi" bắt buộc, câu "Trang bán vé tiếp tục hiển thị thông tin cũ đến khi admin duyệt"
  - [ ] Nút vàng "Gửi duyệt thay đổi"
  - [ ] Thay đổi đang chờ duyệt: thông báo trên hồ sơ sự kiện; bị từ chối: ghi chú admin nguyên văn

- [ ] **3. Thông tin ảnh hưởng người mua**
  - [ ] Đổi giờ hoặc địa điểm của suất đã bán: nói trước số vé bị ảnh hưởng và gợi ý gửi thông báo sau khi được duyệt (đề xuất)

---

## TASK 12 - SCREEN TẠM DỪNG BÁN, HỦY SỰ KIỆN, HỦY SUẤT DIỄN

- [ ] **1. Tạm dừng bán và mở bán lại**
  - [ ] Hộp thoại nền cảnh báo: chặn giữ chỗ mới, người đang giữ chỗ vẫn thanh toán được trong 10 phút, mã giảm giá gắn sự kiện tạm dừng theo
  - [ ] Sau khi tạm dừng: thông báo "Đã tạm dừng bán lúc 10:15 bởi Nguyễn An..." trên hồ sơ sự kiện
  - [ ] Nút vàng "Mở bán lại", xác nhận trước khi mở

- [ ] **2. Hủy suất diễn (chỉ Quản lý tổ chức)**
  - [ ] Lối vào là nút chữ đỏ ở vùng "Thao tác khác" của tab Suất diễn
  - [ ] Tiêu đề nói đúng việc: "Hủy suất diễn 19:30, T7 18/10/2026?"
  - [ ] `impact-summary`: số vé bị ảnh hưởng, tổng tiền hoàn 100%, phí cổng thanh toán ước tính thành công nợ, "Không thể khôi phục sau khi hủy"
  - [ ] Ô nội dung thông báo gửi người mua (bắt buộc, có mẫu sẵn)
  - [ ] Bước OTP email hoặc SMS
  - [ ] Nút "Hủy suất diễn và hoàn tiền", nút phụ "Giữ suất diễn"
  - [ ] Hủy suất cuối cùng: ghi chú mốc quyết toán tính lại theo suất cuối không bị hủy

- [ ] **3. Hủy sự kiện (chỉ Quản lý tổ chức)**
  - [ ] Cùng cấu trúc hộp thoại hủy suất, áp dụng toàn bộ suất diễn
  - [ ] Sau khi hủy: sự kiện chuyển Đã hủy, theo dõi tiến độ hoàn tiền (đề xuất)

---

## TASK 13 - SCREEN KHUYẾN MÃI

- [ ] **1. Bảng mã giảm giá**
  - [ ] Cột: mã, loại giảm (phần trăm kèm mức tối đa hoặc số tiền cố định), phạm vi (toàn sự kiện hoặc hạng vé), đã dùng / tối đa kèm thanh tiến độ, hiệu lực, trạng thái
  - [ ] Trạng thái: Bản nháp, Hoạt động, Tạm dừng, Hết lượt, Hết hạn
  - [ ] Tạm dừng, kích hoạt lại mã trong dòng

- [ ] **2. Tạo và sửa mã (trang riêng)**
  - [ ] Mã, loại giảm, giá trị, mức giảm tối đa (bắt buộc với phần trăm)
  - [ ] Hiệu lực từ đến, tổng lượt dùng tối đa, lượt mỗi tài khoản (mặc định 1), giá trị đơn tối thiểu
  - [ ] Phạm vi: toàn sự kiện hoặc chọn hạng vé
  - [ ] Tùy chọn "Không áp dụng đồng thời với chương trình ưu đãi thời gian/số lượng"
  - [ ] Vùng "Ví dụ trên một đơn" tự tính: giá vé gốc, số tiền giảm, người mua trả, phí nền tảng trên số thực thu
  - [ ] Báo lỗi mã trùng

- [ ] **3. Giá ưu đãi và ưu đãi nhóm**
  - [ ] Danh sách chương trình giá ưu đãi theo giai đoạn hoặc số lượng của các hạng vé, liên kết sang chỗ sửa trong Hạng vé và sơ đồ
  - [ ] Ưu đãi mua theo nhóm: số vé tối thiểu cùng hạng, mức giảm phần trăm hoặc số tiền

---

## TASK 14 - SCREEN NGƯỜI THAM DỰ

- [ ] **1. Bảng vé**
  - [ ] Chọn suất diễn; lọc theo hạng vé và trạng thái vé; tìm theo mã đơn
  - [ ] Cột: mã vé, mã đơn, tên người nhận, số điện thoại và email đã che, hạng, phân khu, ghế, trạng thái, thời điểm vào cổng
  - [ ] Không có nút hiện đầy đủ thông tin liên hệ
  - [ ] Phân trang 50 dòng

- [ ] **2. Xuất danh sách**
  - [ ] Nút "Xuất danh sách" kèm dòng nói rõ số điện thoại và email đã được che
  - [ ] Xuất theo bộ lọc đang chọn (CSV), trạng thái đang xuất với danh sách lớn

---

## TASK 15 - SCREEN THÔNG BÁO CHO NGƯỜI CÓ VÉ

- [ ] **1. Lịch sử gửi**
  - [ ] Bảng: tiêu đề, phạm vi, kênh, thời điểm gửi hoặc hẹn giờ, đã gửi / thất bại trên tổng, trạng thái
  - [ ] Hủy thông báo đã hẹn giờ chưa gửi (đề xuất)
  - [ ] Empty kèm nút "Soạn thông báo"

- [ ] **2. Soạn thông báo**
  - [ ] Phạm vi: toàn sự kiện hoặc một suất diễn; kênh Email, SMS
  - [ ] Tiêu đề, nội dung; SMS hiển thị số ký tự và số tin
  - [ ] Gửi ngay hoặc hẹn giờ
  - [ ] Bên phải: bản xem trước email và số người nhận dự kiến theo phạm vi
  - [ ] Nút vàng "Gửi thông báo" mở hộp thoại xác nhận nhắc lại số người nhận

---

## TASK 16 - SCREEN NHÂN SỰ (TỔ CHỨC VÀ SỰ KIỆN)

- [ ] **1. Nhân sự tổ chức**
  - [ ] Bảng thành viên: ảnh đại diện chữ cái đầu, tên, email, vai trò, sự kiện được gán (2 tên rồi "+N sự kiện"), ghi chú "Người đại diện"
  - [ ] Nhân viên quản lý sự kiện chỉ xem, không có thao tác
  - [ ] Đổi vai trò, gỡ nhân viên (Quản lý tổ chức); hạ vai trò, gỡ Quản lý tổ chức khác (chỉ Người đại diện); hộp thoại xác nhận nêu hệ quả
  - [ ] Thành viên tự rời tổ chức; Người đại diện phải chuyển tư cách trước

- [ ] **2. Mời nhân sự**
  - [ ] Nút vàng "Mời nhân sự": email, vai trò (Quản lý tổ chức, Nhân viên quản lý sự kiện, Nhân viên soát vé), gán sự kiện (đề xuất)
  - [ ] Báo lỗi: tài khoản đã thuộc tổ chức, đang bị khóa, là Quản lý nền tảng
  - [ ] Bảng lời mời đang chờ: hạn còn lại ("Hết hạn sau 5 ngày"), gửi lại khi hết hạn, thu hồi (chọn nhiều để thu hồi hàng loạt)

- [ ] **3. Nhân sự sự kiện (tab trong hồ sơ sự kiện)**
  - [ ] Danh sách nhân viên được gán sự kiện, theo vai trò
  - [ ] Quản lý tổ chức gán và bỏ gán mọi nhân viên; Nhân viên quản lý sự kiện chỉ gán Nhân viên soát vé

- [ ] **4. Chấp nhận lời mời (phía người được mời)**
  - [ ] Trang lời mời: tên tổ chức, vai trò, người mời, hạn
  - [ ] Chưa có tài khoản: đăng ký bằng đúng email được mời rồi quay lại trang lời mời
  - [ ] Chấp nhận hoặc từ chối; báo lỗi lời mời hết hạn, đã thu hồi, đang thuộc tổ chức khác

---

## TASK 17 - SCREEN QUYẾT TOÁN (CHỈ QUẢN LÝ TỔ CHỨC)

- [ ] **1. Danh sách kỳ quyết toán**
  - [ ] Bảng theo sự kiện: ngày kết thúc suất cuối, doanh thu gộp, doanh thu ròng, trạng thái (đang lập, đã chốt, tạm giữ, đã chi một phần, đã chi)
  - [ ] Dòng tổng công nợ chưa trả nếu có

- [ ] **2. Bản kê một kỳ**
  - [ ] Đầu trang: tên sự kiện, trạng thái, các mốc D, lập quyết toán, hạn giải ngân
  - [ ] Khoản mục thứ tự cố định: Doanh thu bán vé theo hạng, Giảm giá do BTC tài trợ, Phí nền tảng (kèm tỷ lệ), Phí cổng thanh toán, Hoàn tiền cho người mua, Phần BTC được hưởng từ vé hoàn, Điều chỉnh
  - [ ] Dòng tổng "Doanh thu ròng của BTC" và công thức bằng chữ ngay dưới
  - [ ] Dòng chú thích giảm giá do Tickeasy tài trợ không trừ vào doanh thu BTC
  - [ ] Lịch sử giải ngân: ngày, số tiền, tài khoản nhận đã che, mã tham chiếu
  - [ ] Vùng công nợ riêng: lý do, số tiền, trạng thái, đã trả, còn lại
  - [ ] Nút "Tải bản kê" (PDF hoặc CSV); trang giới hạn 960px

---

## TASK 18 - SCREEN HỒ SƠ TỔ CHỨC

- [ ] **1. Thông tin hiển thị**
  - [ ] Tên hiển thị, logo, mô tả, email và số điện thoại liên hệ; Quản lý tổ chức sửa, hiệu lực ngay

- [ ] **2. Pháp lý và tài khoản nhận tiền**
  - [ ] Chỉ đọc với Quản lý tổ chức; mã số thuế không bao giờ sửa được
  - [ ] Giấy tờ pháp lý chỉ Người đại diện xem, mở trong khung xem riêng
  - [ ] Yêu cầu thay đổi (chỉ Người đại diện): biểu mẫu, xác thực OTP, trạng thái yêu cầu đang chờ; thông tin cũ còn hiệu lực đến khi duyệt

- [ ] **3. Quyền riêng của Người đại diện**
  - [ ] Chuyển Người đại diện cho một Quản lý tổ chức hiện có: OTP hai phía, người nhận chấp thuận hợp đồng
  - [ ] Yêu cầu đóng tổ chức: liệt kê điều kiện còn thiếu (sự kiện chưa kết thúc, quyết toán chưa chi, công nợ chưa xử lý)
