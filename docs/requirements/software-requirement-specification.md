# Software Requirements Specifications V1.0.1

> Tài liệu yêu cầu phần mêm - áp dụng cho toàn bộ team và cho các coding agent (Claude Code, Codex) khi phát triển tính năng hoặc các nghiệp vụ.

---


## 1. Mô hình kinh doanh

**Tickeasy** là **marketplace đa ban tổ chức**. Nhiều ban tổ chức cùng đăng và bán vé sự kiện trên một nền tảng chung.


| Bên | Lợi ích |
|---|---|
| Ban tổ chức | Đăng sự kiện miễn phí, chỉ trả phí khi bán được vé. Không cần đội kỹ thuật, không phải tự đối soát chuyển khoản. |
| Người mua | Mua vé thật từ nguồn chính thức, thanh toán an toàn, chỉ trả đúng giá vé, được hoàn 100% khi sự kiện bị hủy. |
| Tickeasy | Thu phí nền tảng trên mỗi vé bán ra. |

---

## 2. Phân khúc mục tiêu

Sự kiện quy mô từ **50 đến 50.000 người**: concert, đêm ca nhạc, sự kiện quốc gia.


---


## 3. Người dùng và nền tảng

| Nền tảng | Người dùng |
|---|---|
| **Web** | Khách, người mua vé, ban tổ chức, quản lý nền tảng |
| **App di động** | Nhân viên soát vé |

---


## 4. Tác nhân

| Tác nhân | Mô tả |
|---|---|
| Guest | Người chưa đăng nhập: xem và tìm kiếm sự kiện |
| Người mua vé | Có tài khoản: mua vé, quản lý vé, yêu cầu hoàn vé |
| Ban tổ chức | Gồm Quản lý tổ chức, Nhân viên quản lý sự kiện, Nhân viên soát vé: Tạo, soát vé và xem báo cáo |
| Quản lý nền tảng | Vận hành Tickeasy: quản lý người dùng, duyệt hồ sơ BTC, duyệt sự kiện |
| Hệ thống bên ngoài | MoMo (thanh toán, hoàn tiền), Google Maps (bản đồ), dịch vụ Mail/SMS (OTP, thông báo) |

---


## 5. Yêu cầu chức năng



**M1. Tài khoản & xác thực**

| ID | Yêu cầu | Ưu tiên | Liên quan |
|---|---|---|---|
| FR01 | Đăng ký, đăng nhập, Quên mật khẩu / đặt lại mật khẩu, Xác thực OTP, xoá tài khoản | M | |
| FR02 | Quản lý hồ sơ cá nhân | M | |
| FR03 | Đăng ký làm ban tổ chức: nộp thông tin pháp lý và tài khoản nhận tiền,... | M | |
| FR04 | Quản lý tổ chức mời nhân sự và gán vai trò (nhân viên quản lý sự kiện / nhân viên soát vé) | M | |
| FR05 | Cập nhật hồ sơ tổ chức | M | |

**M2. Quản trị nền tảng**

| ID | Yêu cầu | Ưu tiên | Liên quan |
|---|---|---|---|
| FR06 | Dashboard toàn nền tảng (GMV, số ban tổ chức, số sự kiện) | M | |
| FR07 | Quản lý người dùng: khóa và mở tài khoản | M | |
| FR08 | Cấu hình danh mục, sự kiện nổi bật | M | |
| FR09 | Duyệt hồ sơ ban tổ chức | M | |
| FR10 | Duyệt sự kiện và các thay đổi quan trọng | M | |
| FR11 | Cấu hình tỷ lệ phí | M | |
| FR12 | Xem báo cáo & xác nhận quyết toán | M | |

**M3. BTC - Quản lý sự kiện**

| ID | Yêu cầu | Ưu tiên | Liên quan |
|---|---|---|---|
| FR13 | Tạo sự kiện, Cấu hình hạng vé, Sơ đồ ghế, Chính sách bán vé, Gửi duyệt | M | |
| FR14 | Tạm dừng bán, sửa thông tin, hủy sự kiện hoặc hủy một suất diễn. | M | |
| FR15 | Gửi thông báo đến toàn bộ người có vé (đổi giờ, hướng dẫn vào cổng) | M | |
| FR16 | Xuất danh sách người tham dự. Số điện thoại và email được che một phần (ví dụ 090****123). | M | |

**M4. Khám phá sự kiện**

| ID | Yêu cầu | Ưu tiên | Liên quan |
|---|---|---|---|
| FR17 | Trang chủ hiển thị sự kiện nổi bật, sắp diễn ra | M | |
| FR18 | Tìm kiếm và lọc theo từ khóa, thành phố, ngày, danh mục | M | |
| FR19 | Trang chi tiết sự kiện | M | |

**M5. Đặt vé & giữ chỗ**

| ID | Yêu cầu | Ưu tiên | Liên quan |
|---|---|---|---|
| FR20 | Chọn số lượng và vị trí ghế theo hạng vé, hiển thị giá vé | M | |
| FR21 | Giữ chỗ tạm thời, nhập thông tin người mua, chọn phương thức thanh toán | M | |
| FR22 | Thanh toán, xác nhận đơn | M | |

**M6. Ví vé**

| ID | Yêu cầu | Ưu tiên | Liên quan |
|---|---|---|---|
| FR23 | Vé của tôi: danh sách vé sắp tới và đã qua | M | |
| FR24 | Lịch sử và chi tiết đơn hàng | M | |
| FR25 | Hiển thị QR check-in động | M | |
| FR26 | Yêu cầu huỷ vé | M | |

**M7. Check-in (App soát vé)**

| ID | Yêu cầu | Ưu tiên | Liên quan |
|---|---|---|---|
| FR27 | Đăng nhập, chọn sự kiện và suất diễn | M | |
| FR28 | Quét QR và trả kết quả, kèm màu sắc, âm thanh và rung | M | |
| FR29 | Tìm vé thủ công theo tên, số điện thoại hoặc mã đơn khi người tham dự hết pin. Kết quả hiển thị thông tin liên hệ ở dạng đã che. | M | |
| FR30 | Bộ đếm realtime: số người đã vào trên tổng số vé | M | |

**M8. Thông báo**

| ID | Yêu cầu | Ưu tiên | Liên quan |
|---|---|---|---|
| FR31 | Email xác nhận đơn hàng và vé | M | |
| FR32 | Thông báo khi hoàn tiền và khi sự kiện thay đổi. Thông báo cho admin khi báo cáo quyết toán sẵn sàng. | M | |
| FR33 | Nhắc lịch trước sự kiện 24 giờ, kèm hướng dẫn vào cổng | M | |

**M9. Báo cáo & quyết toán**

| ID | Yêu cầu | Ưu tiên | Liên quan |
|---|---|---|---|
| FR34 | Dashboard của ban tổ chức: doanh thu, số vé bán theo hạng và theo thời gian, tỷ lệ check-in | M | |
| FR35 | Xem báo cáo quyết toán | M | |

---


## 7. Yêu cầu phi chức năng

| ID | Nhóm | Yêu cầu |
|---|---|---|
| NFR01 | Hiệu năng | Thời gian phản hồi p95 < 500ms với 1000 người dùng đồng thời |
| NFR03 | Toàn vẹn dữ liệu | Không bán vượt khi có ≥ 1.000 request đặt vé đồng thời (kiểm chứng bằng load test) |
| NFR04 | Check-in | Tốc độ quét < 1 giây mỗi vé, kể cả khi offline |
| NFR05 | Tin cậy thanh toán | Kết quả từ cổng thanh toán được xử lý idempotent (nhận trùng không phát vé hai lần). |
| NFR06 | Bảo mật | Phân quyền theo vai trò, rate limit, CAPTCHA chỉ bật khi phát hiện dấu hiệu bot |
| NFR07 | Ngôn ngữ | Giao diện tiếng Việt và tiếng Anh |