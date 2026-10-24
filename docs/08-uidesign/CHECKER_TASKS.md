# Task giao diện Scanner App - Nhân viên soát vé

> Danh sách task giao diện Scanner App (Flutter) cho nhân viên soát vé ở mức MVP, đồng thời là giao diện dùng chung của Nhân viên quản lý sự kiện và Quản lý tổ chức khi soát vé. Thiết kế theo [CHECKER_DESIGN.md](CHECKER_DESIGN.md); nghiệp vụ theo [checkin-business.md](../02-business/checkin-business.md), luồng theo [online-checkin-flow.md](../03-architecture/online-checkin-flow.md) và [offline-checkin-flow.md](../03-architecture/offline-checkin-flow.md).


---

## TASK 01 - KHUNG CHUNG

- [x] **1. Theme và điều hướng**
  - [x] Ánh xạ token của CHECKER_DESIGN.md sang `ThemeData` và `ThemeExtension`; font đóng gói trong app
  - [x] Màn hình soát vé nền tối, các màn hình còn lại nền sáng; chỉ hướng dọc
  - [x] Luồng chồng màn hình: Chọn sự kiện → Chọn suất → Soát vé; Tìm vé thủ công, Đồng bộ, Tài khoản mở từ màn hình soát vé

- [x] **2. Phiên đăng nhập**
  - [x] Lưu phiên an toàn, mở app vào thẳng danh sách sự kiện khi phiên còn hiệu lực
  - [x] Phiên hết hạn hoặc bị thu hồi: đưa về Đăng nhập kèm lý do

---

## TASK 02 - SCREEN LOGIN (ĐĂNG NHẬP)

- [x] **1. Đăng nhập**
  - [x] Đăng nhập bằng email và mật khẩu, nút "Đăng nhập" có trạng thái đang xử lý
  - [x] Báo lỗi sai thông tin, tài khoản bị khóa, mất mạng

---

## TASK 03 - SCREEN EVENT LIST (CHỌN SỰ KIỆN)

- [x] **1. Danh sách sự kiện**
  - [x] Chỉ gồm sự kiện được phép soát và còn suất chưa đóng soát vé; nhóm "Hôm nay" trên cùng
  - [x] Dòng sự kiện: khối ngày, tên sự kiện, địa điểm, số suất
  - [x] Offline: hiển thị sự kiện đã có dữ liệu vé trên máy
  - [x] Empty: "Bạn chưa được gán sự kiện nào để soát vé. Liên hệ ban tổ chức."

---

## TASK 04 - SCREEN SESSION (CHỌN SUẤT VÀ TẢI DỮ LIỆU VÉ)

- [x] **1. Chọn suất diễn**
  - [x] Danh sách suất: giờ diễn, khung giờ soát vé, trạng thái dữ liệu trên máy ("Chưa tải", "Đã tải 5.000 vé lúc 17:05")
  - [x] Ẩn suất đã hủy hoặc đã đóng soát vé

- [x] **2. Tải dữ liệu vé**
  - [x] Nút "Tải dữ liệu vé" khi chưa có dữ liệu, "Bắt đầu soát vé" khi đã tải xong
  - [x] Tải theo trang kèm tiến độ "Đã tải 3.200 / 5.000 vé"; mất mạng thì giữ phần đã tải và cho "Tải tiếp"
  - [x] Lưu khung giờ soát vé và `clockOffset` theo `serverTime`

---

## TASK 05 - SCREEN SCAN (SOÁT VÉ)

- [x] **1. Thanh trên**
  - [x] Giờ suất diễn, tên sự kiện rút gọn, chip mạng ("Online", "Offline · 12 chờ đồng bộ")
  - [x] Bộ đếm "1.284 / 5.000 đã vào": online theo server; offline cộng thêm lượt hợp lệ chưa đồng bộ

- [x] **2. Camera**
  - [x] Quét QR liên tục không cần bấm, khung ngắm ở giữa
  - [x] Gợi ý màu khung QR hiện tại ("Khung QR lúc này: Xanh lá"), đổi theo chu kỳ 30 giây cùng ánh xạ với Web App
  - [x] Xin quyền camera; bị từ chối thì báo lý do và cho dùng Tìm vé thủ công

- [x] **3. Thanh dưới và phiên soát vé**
  - [x] Nút "Tìm vé thủ công" và lối vào Đồng bộ kèm số lượt chờ
  - [x] Ngoài khung giờ soát vé: thay camera bằng thông báo "Chưa mở soát vé..." hoặc "Đã đóng soát vé..."
  - [x] Giữ màn hình luôn sáng; thoát phải xác nhận ("Dừng soát suất 19:30?")

---

## TASK 06 - KẾT QUẢ QUÉT

- [x] **1. Khối kết quả**
  - [x] Phủ vùng camera, giữ thanh trên; gồm biểu tượng, tiêu đề, dòng chi tiết
  - [x] Hợp lệ (xanh lá): hạng vé · ghế, tên đã che; tự quay lại camera sau 1,5 giây
  - [x] Vé đã sử dụng (đỏ): kèm giờ vào lần đầu
  - [x] Vé không hợp lệ (đỏ): mời khách mở lại vé
  - [x] Sai suất diễn, Sai sự kiện (xanh dương): kèm suất của vé khi có dữ liệu
  - [x] Kết quả chặn và hướng dẫn chờ nhân viên bấm "Quét vé tiếp"
  - [x] Âm thanh và rung riêng cho ba nhóm: cho vào, chặn, hướng dẫn

- [x] **2. Gửi lượt quét**
  - [x] Sinh `scanId` và `scannedAt` (thời gian thiết bị + `clockOffset`) cho mỗi lượt
  - [x] Sau 300ms hiện "Đang kiểm tra..."; quá 1 giây tự chuyển sang kiểm tra trên máy
  - [x] Bỏ qua cùng vé trong 10 giây sau lượt hợp lệ trên chính máy này

---

## TASK 07 - SOÁT VÉ OFFLINE

- [x] **1. Dữ liệu trên máy**
  - [x] SQLite mã hóa lưu vé, `qr_secret_hash`, thông tin đã che và hash số điện thoại; không lưu số điện thoại gốc
  - [x] Xóa dữ liệu khi đăng xuất, bị thu hồi quyền hoặc suất đã đóng soát vé (sau khi đồng bộ hết)

- [x] **2. Xác thực trên máy**
  - [x] Kiểm tra chữ ký QR (HMAC, lệch ±1 bước) và xác định kết quả theo cùng thứ tự với server
  - [x] Hợp lệ: chuyển vé sang đã check-in và đưa lượt quét vào hàng đợi đồng bộ trong cùng transaction
  - [x] Khối kết quả có dòng "Kiểm tra trên máy · chưa đồng bộ"
  - [x] Dưới 1 giây mỗi vé (NFR04)

---

## TASK 08 - SCREEN MANUAL LOOKUP (TÌM VÉ THỦ CÔNG)

- [x] **1. Tìm và check-in**
  - [x] Tìm theo số điện thoại (dùng được cả offline); tên và mã đơn chỉ khi online
  - [x] Danh sách vé hợp lệ của suất đang soát: hạng vé, ghế, tên và số điện thoại đã che; chọn được nhiều vé
  - [x] Nút "Check-in N vé", chống bấm lặp; offline đưa vào hàng đợi với `method = MANUAL`
  - [x] Không tìm thấy: "Không có vé hợp lệ của 0901234567 ở suất 19:30."

---

## TASK 09 - SCREEN SYNC (ĐỒNG BỘ)

- [x] **1. Đồng bộ**
  - [x] Tự đồng bộ khi có mạng trở lại, theo lô và gửi lại an toàn bằng `scanId`
  - [x] Hiển thị số lượt chờ, thời điểm đồng bộ gần nhất, nút "Đồng bộ ngay"
  - [x] Danh sách lượt bị bác bỏ khi đồng bộ: giờ quét, hạng vé · ghế, kết quả server

---

## TASK 10 - THU HỒI QUYỀN VÀ TÀI KHOẢN

- [x] **1. Thu hồi quyền**
  - [x] Nhận `CHECKIN_ACCESS_DENIED` hoặc `accessRevoked`: đồng bộ nốt lượt chờ, xóa dữ liệu vé, thay màn hình bằng thông báo và nút "Về danh sách sự kiện"

- [x] **2. Tài khoản**
  - [x] Tên, email, tổ chức
  - [x] Đăng xuất xóa dữ liệu trên máy; vô hiệu kèm lý do khi còn lượt chưa đồng bộ
