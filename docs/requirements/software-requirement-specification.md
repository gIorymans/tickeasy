# Software Requirements Specifications V1.0.1

> Tài liệu yêu cầu phần mêm - áp dụng cho toàn bộ team và cho các coding agent (Claude Code, Codex) khi phát triển tính năng hoặc các nghiệp vụ.

---


## 1. Mô hình kinh doanh

**Tickeasy** là **marketplace đa ban tổ chức**, tương tự Ticketbox. Nhiều ban tổ chức cùng đăng và bán vé sự kiện trên một nền tảng chung.

**Lợi ích của các bên**

| Bên | Lợi ích |
|---|---|
| Ban tổ chức | Đăng sự kiện miễn phí, chỉ trả phí khi bán được vé. Không cần đội kỹ thuật, không phải tự đối soát chuyển khoản. |
| Người mua | Mua vé thật từ nguồn chính thức, thanh toán an toàn, được hoàn tiền khi sự kiện bị hủy. |
| Tickeasy | Thu phí dịch vụ trên mỗi vé bán ra. |

**Dòng tiền**

1. Người mua thanh toán qua MoMo. Tiền vào tài khoản merchant của Tickeasy.
2. Tickeasy giữ tiền cho đến khi sự kiện kết thúc, để đảm bảo luôn có tiền hoàn cho người mua nếu sự kiện bị hủy.
3. Sau sự kiện, Tickeasy quyết toán cho ban tổ chức theo công thức: **Tiền thực nhận = Doanh thu vé − Phí nền tảng − Tiền đã hoàn**.

**Phí dịch vụ** là X% trên mỗi vé. Phí giao dịch MoMo do Tickeasy chịu và đã nằm trong X%. Ví dụ với X = 5%, giá vé 500.000đ:

| Cấu hình | Người mua trả | Tickeasy thu | Ban tổ chức nhận |
|---|---|---|---|
| Ban tổ chức chịu phí | 500.000đ | 25.000đ | 475.000đ |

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
| Quản lý nền tảng | Vận hành Tickeasy: quản lý người dùng, duyệt hồ sơ BTC, duyệt sự kiện, cấu hình phí, quyết toán |
| Hệ thống bên ngoài | MoMo (thanh toán, hoàn tiền), Google Maps (bản đồ), dịch vụ Mail/SMS (OTP, thông báo) |

---


## 5. Yêu cầu chức năng

Ưu tiên: **M** = Must, **S** = Should.

Cột **Liên quan**: FR bắt buộc phải tuân theo quy tắc nghiệp vụ (BR, mục 6) hoặc phải đạt chỉ tiêu phi chức năng (NFR, mục 7) thì mới triển khai đúng.

**M1. Tài khoản & xác thực**

| ID | Yêu cầu | Ưu tiên | Liên quan |
|---|---|---|---|
| FR01 | Đăng ký và đăng nhập bằng OTP qua email/số điện thoại, hoặc tài khoản Google | M | |
| FR02 | Quản lý hồ sơ cá nhân (họ tên, số điện thoại, email) | M | |
| FR03 | Đăng ký làm ban tổ chức: nộp thông tin pháp lý và tài khoản nhận tiền | M | |
| FR04 | Quản lý tổ chức mời nhân sự và gán vai trò (nhân viên quản lý sự kiện / nhân viên soát vé) | M | |

**M2. Khám phá sự kiện**

| ID | Yêu cầu | Ưu tiên | Liên quan |
|---|---|---|---|
| FR05 | Trang chủ hiển thị sự kiện nổi bật, sắp diễn ra, theo danh mục | M | |
| FR06 | Tìm kiếm và lọc theo từ khóa, thành phố, ngày, danh mục, khoảng giá | M | |
| FR07 | Trang chi tiết sự kiện: mô tả, lịch, địa điểm kèm bản đồ, các hạng vé và tình trạng còn/hết, chính sách hoàn vé, thông tin ban tổ chức. Cho phép chia sẻ và lưu sự kiện. | M | |

**M3. Đặt vé & giữ chỗ**

| ID | Yêu cầu | Ưu tiên | Liên quan |
|---|---|---|---|
| FR09 | Chọn số lượng và vị trí ghế theo hạng vé, hiển thị giá vé | M | |
| FR10 | Giữ chỗ tạm thời, nhập thông tin người mua, chọn thanh toán MoMo | M | BR01, BR02, BR03, NFR03 |
| FR11 | Thanh toán qua MoMo, xác nhận đơn và nhận kết quả vé | M | BR05, NFR05 |

**M4. Ví vé**

| ID | Yêu cầu | Ưu tiên | Liên quan |
|---|---|---|---|
| FR12 | "Vé của tôi": danh sách vé sắp tới và đã qua, xem được khi offline | M | |
| FR13 | Hiển thị QR check-in động | M | BR10 |
| **FR14** | Yêu cầu hoàn vé. Nếu đúng chính sách của ban tổ chức, hệ thống tự động tính số tiền hoàn và hoàn qua MoMo, không cần người duyệt. | S | BR06, BR07 |

**M5. Quản lý sự kiện**

| ID | Yêu cầu | Ưu tiên | Liên quan |
|---|---|---|---|
| FR15 | Tạo sự kiện theo các bước: thông tin → lịch diễn (hỗ trợ nhiều suất) → địa điểm → hạng vé → chính sách → gửi duyệt | M | BR08 |
| FR16 | Cấu hình hạng vé: giá, số lượng, thời gian mở bán, giới hạn số vé mỗi đơn và mỗi tài khoản | M | |
| **FR17** | Công cụ dựng sơ đồ ghế đơn giản (khu, hàng, ghế), có thể lưu thành mẫu để dùng lại | S | |
| FR19 | Tạm dừng bán, sửa thông tin (các thay đổi quan trọng phải duyệt lại), hủy sự kiện và hoàn tiền hàng loạt | M | BR06, BR08 |
| FR20 | Gửi thông báo đến toàn bộ người có vé (đổi giờ, hướng dẫn vào cổng) | M | |
| FR21 | Xuất danh sách người tham dự gồm họ tên, mã vé, hạng vé, trạng thái check-in. Số điện thoại và email được che một phần (ví dụ 090****123). | M | NFR07 |

**M6. Check-in (App soát vé)**

| ID | Yêu cầu | Ưu tiên | Liên quan |
|---|---|---|---|
| FR22 | Nhân viên soát vé đăng nhập và chọn sự kiện, suất diễn, **cổng** | M | |
| FR23 | Quét QR và trả kết quả rõ ràng (Hợp lệ / Đã dùng / Sai sự kiện / Vé bị hủy), kèm màu sắc, âm thanh và rung | M | BR04, NFR04 |
| FR24 | Tìm vé thủ công theo tên, số điện thoại hoặc mã đơn khi người tham dự hết pin. Kết quả hiển thị thông tin liên hệ ở dạng đã che. | M | |
| FR25 | Bộ đếm realtime: số người đã vào trên tổng số vé | M | |
| FR26 | Hoạt động offline: tải trước dữ liệu vé của suất diễn, xác thực QR ngay trên máy khi mất mạng, lưu các lượt quét và đồng bộ với máy chủ và các máy khác khi có mạng. Hiển thị rõ trạng thái Online/Offline. | M | BR04, NFR04 |

**M7. Báo cáo & quyết toán**

| ID | Yêu cầu | Ưu tiên | Liên quan |
|---|---|---|---|
| FR27 | Dashboard của ban tổ chức: doanh thu, số vé bán theo hạng và theo thời gian, tỷ lệ check-in | M | |
| FR28 | Báo cáo quyết toán sau sự kiện: doanh thu, phí nền tảng, tiền đã hoàn, số tiền thực nhận | M | BR07, BR09 |

**M8. Quản trị nền tảng**

| ID | Yêu cầu | Ưu tiên | Liên quan |
|---|---|---|---|
| FR29 | Dashboard toàn nền tảng (GMV, số ban tổ chức, số sự kiện) | M | |
| FR30 | Quản lý người dùng: khóa và mở tài khoản | M | |
| FR31 | Cấu hình phí dịch vụ (mặc định và theo từng ban tổ chức) | M | |
| FR32 | Xác nhận quyết toán: việc chuyển khoản cho ban tổ chức thực hiện ngoài hệ thống, admin ghi nhận "đã chi" trên hệ thống | M | |

**M9. Thông báo**

| ID | Yêu cầu | Ưu tiên | Liên quan |
|---|---|---|---|
| FR33 | Email xác nhận đơn hàng và vé | M | |
| FR34 | Thông báo khi hoàn tiền và khi sự kiện thay đổi | M | |
| FR35 | Nhắc lịch trước sự kiện 24 giờ, kèm hướng dẫn vào cổng | M | |


---


## 6. Quy tắc nghiệp vụ

| ID | Quy tắc |
|---|---|
| BR01 | Giữ chỗ trong 10 phút. Trong thời gian này, không ai khác mua được ghế/vé đang được giữ. |
| BR02 | Tuyệt đối không bán vượt số lượng vé, kể cả khi hàng nghìn người mua cùng lúc. |
| BR03 | Giới hạn số vé mỗi tài khoản cho mỗi sự kiện do ban tổ chức đặt, mặc định là 4. |
| BR04 | Mỗi vé chỉ được check-in thành công một lần cho mỗi suất diễn. |
| BR05 | Nếu kết quả thanh toán về sau khi giữ chỗ đã hết hạn: (a) với vé có ghế, còn đúng ghế đã chọn thì phát vé, ghế đã có người khác giữ thì tự động hoàn 100% và gửi email thông báo; hệ thống không tự đổi sang ghế khác. (b) Với vé không đánh số ghế, còn đủ số lượng trong hạng vé thì phát vé, không đủ thì tự động hoàn 100%. Phiên thanh toán MoMo được đặt hết hạn đúng bằng thời gian giữ chỗ còn lại, để hạn chế tối đa tình huống này. |
| BR06 | Chính sách hoàn vé do ban tổ chức chọn từ các mẫu có sẵn (không hoàn / hoàn trước N ngày, có hoặc không mất phí). Yêu cầu hoàn đúng chính sách được hệ thống tự động xử lý. Nếu ban tổ chức hủy sự kiện thì bắt buộc hoàn 100%. |
| BR07 | Phí dịch vụ nền tảng luôn được hoàn đầy đủ trong mọi trường hợp hoàn vé, kể cả khi người mua tự yêu cầu hoàn. |
| BR08 | Sự kiện chỉ được mở bán sau khi admin duyệt. Thay đổi giờ, địa điểm hoặc giá phải được duyệt lại và thông báo cho người đã mua. |
| BR09 | Phí dịch vụ là X% mỗi vé, người mua hoặc ban tổ chức chịu tùy cấu hình. Vé 0đ không tính phí. |
| BR10 | Mã QR đổi mỗi 30 giây. QR chỉ hiển thị trong khoảng 48 giờ trước giờ diễn; trước đó người dùng chỉ thấy thông tin vé. |


---


## 7. Yêu cầu phi chức năng

| ID | Nhóm | Yêu cầu |
|---|---|---|
| NFR01 | Hiệu năng | Thời gian phản hồi p95 < 500ms với 1000 người dùng đồng thời |
| NFR03 | Toàn vẹn dữ liệu | Không bán vượt khi có ≥ 1.000 request đặt vé đồng thời (kiểm chứng bằng load test) |
| NFR04 | Check-in | Tốc độ quét < 1 giây mỗi vé, kể cả khi offline |
| NFR05 | Tin cậy thanh toán | Kết quả từ cổng thanh toán được xử lý idempotent (nhận trùng không phát vé hai lần). Đối soát định kỳ để phát hiện giao dịch lệch. |
| NFR06 | Bảo mật | Phân quyền theo vai trò, rate limit, CAPTCHA chỉ bật khi phát hiện dấu hiệu bot |
| NFR07 | Dữ liệu cá nhân | Tuân thủ Nghị định 13/2023/NĐ-CP và Luật Bảo vệ dữ liệu cá nhân: xin đồng ý xử lý dữ liệu, cho phép xóa tài khoản, che một phần số điện thoại và email khi hiển thị cho ban tổ chức |
| NFR08 | Ngôn ngữ | Giao diện tiếng Việt và tiếng Anh |