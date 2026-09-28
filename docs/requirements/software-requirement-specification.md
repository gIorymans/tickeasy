# Software Requirements Specifications V1.0.1

> Tài liệu yêu cầu phần mêm - áp dụng cho toàn bộ team và cho các coding agent (Claude Code, Codex) khi phát triển tính năng hoặc các nghiệp vụ.

---


## 1. Mô hình kinh doanh

**Tickeasy** là **marketplace đa ban tổ chức**, tương tự Ticketbox. Nhiều ban tổ chức cùng đăng và bán vé sự kiện trên một nền tảng chung.

**Lợi ích của các bên**

| Bên | Lợi ích |
|---|---|
| Ban tổ chức | Đăng sự kiện miễn phí, chỉ trả phí khi bán được vé. Không cần đội kỹ thuật, không phải tự đối soát chuyển khoản. |
| Người mua | Mua vé thật từ nguồn chính thức, thanh toán an toàn, chỉ trả đúng giá vé, được hoàn 100% khi sự kiện bị hủy. |
| Tickeasy | Thu phí nền tảng trên mỗi vé bán ra. |

**Dòng tiền**

1. Người mua thanh toán đúng giá vé qua MoMo. Tiền vào tài khoản merchant của Tickeasy.
2. Tickeasy giữ 100% tiền bán vé cho đến khi sự kiện kết thúc, để luôn có tiền hoàn cho người mua khi họ yêu cầu hoàn vé hoặc khi sự kiện bị hủy.
3. Sau sự kiện, Tickeasy quyết toán và giải ngân doanh thu ròng cho ban tổ chức trong khoảng D+3 đến D+15 ngày làm việc (BR14).

**Phí** gồm hai khoản, đều do ban tổ chức chịu và được trừ vào doanh thu khi quyết toán:

- Phí nền tảng: tỷ lệ $R_{pf}$ trên giá vé, một mức chung cho toàn nền tảng (BR09).
- Phí cổng thanh toán $F_{gw}$: đúng số tiền phí thực tế MoMo thu trên giao dịch (BR11). Ngoại lệ: nền tảng tự chịu phí khi hệ thống tự động hoàn tiền do thanh toán về trễ (BR05).

Doanh thu ròng của một vé không bị hoàn là $P - P \times R_{pf} - F_{gw}$. Ví dụ với giá vé 500.000đ, $R_{pf}$ = 5%, MoMo thu 10.000đ:

| Người mua trả | Phí nền tảng | Phí cổng thanh toán | Ban tổ chức nhận |
|---|---|---|---|
| 500.000đ | 25.000đ | 10.000đ | 465.000đ |

Doanh thu ròng khi quyết toán bằng tổng doanh thu ròng của các vé không bị hoàn, cộng phần ban tổ chức được hưởng từ tiền phạt của các vé bị hoàn (BR12).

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
| FR01 | Đăng ký bằng email/số điện thoại kèm mật khẩu, kích hoạt qua OTP; hoặc bằng tài khoản Google. Đăng nhập bằng mật khẩu hoặc Google. OTP dùng cho đăng ký, đặt lại mật khẩu, đổi email/số điện thoại và thao tác nhạy cảm | M | |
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
| FR11 | Thanh toán qua MoMo, xác nhận đơn và nhận kết quả vé | M | BR05, BR11, NFR05 |

**M4. Ví vé**

| ID | Yêu cầu | Ưu tiên | Liên quan |
|---|---|---|---|
| FR12 | "Vé của tôi": danh sách vé sắp tới và đã qua, xem được khi offline | M | |
| FR13 | Hiển thị QR check-in động | M | BR10 |
| FR14 | Yêu cầu huỷ vé. Nếu đúng chính sách của ban tổ chức, hệ thống tự động tính số tiền hoàn và hoàn qua MoMo từ tài khoản tạm giữ, không cần người duyệt. | M | BR06, BR11, BR12 |

**M5. Quản lý sự kiện**

| ID | Yêu cầu | Ưu tiên | Liên quan |
|---|---|---|---|
| FR15 | Tạo sự kiện theo các bước: thông tin → lịch diễn (hỗ trợ nhiều suất) → địa điểm → hạng vé → chính sách → gửi duyệt | M | BR06, BR08 |
| FR16 | Cấu hình hạng vé: giá, số lượng, thời gian mở bán, giới hạn số vé mỗi đơn và mỗi tài khoản | M | |
| FR17 | Công cụ dựng sơ đồ ghế đơn giản (khu, hàng, ghế), có thể lưu thành mẫu để dùng lại | M | |
| FR19 | Tạm dừng bán, sửa thông tin (các thay đổi quan trọng phải duyệt lại), hủy sự kiện hoặc hủy một suất diễn. | M | BR06, BR08, BR11, BR13 |
| FR20 | Gửi thông báo đến toàn bộ người có vé (đổi giờ, hướng dẫn vào cổng) | M | |
| FR21 | Xuất danh sách người tham dự gồm họ tên, mã vé, hạng vé, trạng thái check-in. Số điện thoại và email được che một phần (ví dụ 090****123). | M | NFR07 |

**M6. Check-in (App soát vé)**

| ID | Yêu cầu | Ưu tiên | Liên quan |
|---|---|---|---|
| FR22 | Nhân viên soát vé đăng nhập và chọn sự kiện, suất diễn | M | |
| FR23 | Quét QR và trả kết quả rõ ràng (Hợp lệ / Đã dùng / Sai sự kiện / Vé bị hủy), kèm màu sắc, âm thanh và rung | M | BR04, NFR04 |
| FR24 | Tìm vé thủ công theo tên, số điện thoại hoặc mã đơn khi người tham dự hết pin. Kết quả hiển thị thông tin liên hệ ở dạng đã che. | M | |
| FR25 | Bộ đếm realtime: số người đã vào trên tổng số vé | M | |
| FR26 | Hoạt động offline: tải trước dữ liệu vé của suất diễn, xác thực QR ngay trên máy khi mất mạng, lưu các lượt quét và đồng bộ với máy chủ và các máy khác khi có mạng. Hiển thị rõ trạng thái Online/Offline. | M | BR04, NFR04 |

**M7. Báo cáo & quyết toán**

| ID | Yêu cầu | Ưu tiên | Liên quan |
|---|---|---|---|
| FR27 | Dashboard của ban tổ chức: doanh thu, số vé bán theo hạng và theo thời gian, tỷ lệ check-in | M | |
| FR28 | Báo cáo quyết toán được hệ thống tự động tạo tại D+3: doanh thu gộp, tổng phí nền tảng, tổng phí cổng thanh toán, tổng tiền đã hoàn, phần ban tổ chức hưởng từ tiền phạt hoàn vé, công nợ (nếu có) và doanh thu ròng | M | BR09, BR11, BR12, BR13, BR14 |

**M8. Quản trị nền tảng**

| ID | Yêu cầu | Ưu tiên | Liên quan |
|---|---|---|---|
| FR29 | Dashboard toàn nền tảng (GMV, số ban tổ chức, số sự kiện) | M | |
| FR30 | Quản lý người dùng: khóa và mở tài khoản | M | |
| FR31 | Cấu hình tỷ lệ phí nền tảng chung cho toàn nền tảng. Mức mới chỉ áp dụng cho các sự kiện được duyệt sau thời điểm thay đổi. | M | BR09 |
| FR32 | Xác nhận quyết toán: admin giải ngân chậm nhất D+15, việc chuyển khoản cho ban tổ chức thực hiện ngoài hệ thống, admin ghi nhận "đã chi" trên hệ thống | M | BR14 |

**M9. Thông báo**

| ID | Yêu cầu | Ưu tiên | Liên quan |
|---|---|---|---|
| FR33 | Email xác nhận đơn hàng và vé | M | |
| FR34 | Thông báo khi hoàn tiền và khi sự kiện thay đổi. Thông báo cho admin khi báo cáo quyết toán sẵn sàng. | M | BR14 |
| FR35 | Nhắc lịch trước sự kiện 24 giờ, kèm hướng dẫn vào cổng | M | |


---


## 6. Quy tắc nghiệp vụ

| ID | Quy tắc |
|---|---|
| BR01 | Giữ chỗ trong 10 phút. Trong thời gian này, không ai khác mua được ghế/vé đang được giữ. |
| BR02 | Tuyệt đối không bán vượt số lượng vé, kể cả khi hàng nghìn người mua cùng lúc. |
| BR03 | Giới hạn số vé mỗi tài khoản cho mỗi sự kiện do ban tổ chức đặt, mặc định là 4. |
| BR04 | Mỗi vé chỉ được check-in thành công một lần cho mỗi suất diễn. |
| BR05 | Nếu kết quả thanh toán về sau khi giữ chỗ đã hết hạn: (a) với vé có ghế, còn đúng ghế đã chọn thì phát vé, ghế đã có người khác giữ thì tự động hoàn 100% và gửi email thông báo; hệ thống không tự đổi sang ghế khác. (b) Với vé không đánh số ghế, còn đủ số lượng trong hạng vé thì phát vé, không đủ thì tự động hoàn 100%. Phiên thanh toán MoMo được đặt hết hạn đúng bằng thời gian giữ chỗ còn lại, để hạn chế tối đa tình huống này. Với các giao dịch bị tự động hoàn 100% theo quy tắc này, nền tảng tự chịu toàn bộ phí cổng thanh toán (thanh toán và hoàn tiền); ban tổ chức không ghi nhận doanh thu, phí hay công nợ. |
| BR06 | Chính sách hoàn vé do ban tổ chức chọn từ các mẫu có sẵn: (a) Không hoàn; (b) Hoàn có điều kiện thời gian, tỷ lệ hoàn theo nhiều mức tùy thời điểm yêu cầu so với giờ diễn. Tỷ lệ hoàn ở mọi mức không vượt quá 80% giá vé. Yêu cầu hoàn đúng chính sách được hệ thống tự động xử lý. Nếu ban tổ chức hủy sự kiện thì bắt buộc hoàn 100%, bất kể chính sách đã chọn. |
| BR07 | Người mua chỉ trả đúng giá vé do ban tổ chức thiết lập (đã gồm thuế GTGT). Nền tảng không cộng thêm bất kỳ khoản phí nào vào tiền người mua phải trả. |
| BR08 | Sự kiện chỉ được mở bán sau khi admin duyệt. Thay đổi giờ, địa điểm hoặc giá phải được duyệt lại và thông báo cho người đã mua. |
| BR09 | Phí nền tảng bằng $P \times R_{pf}$ mỗi vé, luôn do ban tổ chức chịu. Admin thiết lập một tỷ lệ chung cho toàn nền tảng. Tỷ lệ được chốt khi sự kiện được duyệt lần đầu và áp dụng cho toàn bộ vé của sự kiện đó, giữ nguyên kể cả khi sự kiện phải duyệt lại theo BR08. Vé 0đ không tính phí. |
| BR10 | Mã QR đổi mỗi 30 giây. QR chỉ hiển thị trong khoảng 48 giờ trước giờ diễn; trước đó người dùng chỉ thấy thông tin vé. |
| BR11 | Phí cổng thanh toán do ban tổ chức chịu hoàn toàn, trừ trường hợp hoàn tiền tự động do thanh toán về trễ (BR05). Hệ thống không tự tính mà ghi nhận đúng số phí thực tế MoMo thu (`gateway_fee_amount`) cho cả giao dịch thanh toán và giao dịch hoàn tiền. Nền tảng không cộng lãi trên khoản phí này. |
| BR12 | Khi người mua tự hủy vé, phần tiền không hoàn (tiền phạt, tối thiểu 20% giá vé) được phân chia theo thứ tự: (1) phí cổng thanh toán thực tế của lần thanh toán và lần hoàn; (2) phí nền tảng $P \times R_{pf}$ tính trên giá vé ban đầu; (3) phần còn lại ghi nhận vào doanh thu của ban tổ chức. |
| BR13 | Khi ban tổ chức hủy sự kiện hoặc hủy một suất diễn, quy tắc này áp dụng cho toàn bộ vé bị hủy (vé của các suất còn lại không bị ảnh hưởng): đóng băng toàn bộ tiền đang giữ của các vé bị hủy, ban tổ chức bắt buộc ra thông báo chính thức, người mua được hoàn 100% giá vé qua MoMo. Nền tảng miễn phí nền tảng cho toàn bộ vé. Toàn bộ phí cổng thanh toán (thanh toán và hoàn tiền) được ghi nhận thành công nợ của ban tổ chức; việc thu hồi thực hiện ngoài hệ thống theo hợp đồng. |
| BR14 | Mốc D là ngày kết thúc suất diễn cuối cùng không bị hủy của sự kiện, các mốc sau D tính theo ngày làm việc. Tại D+3, hệ thống tự động tạo báo cáo quyết toán và thông báo cho admin. Admin giải ngân cho ban tổ chức chậm nhất D+15. |


---


## 7. Yêu cầu phi chức năng

| ID | Nhóm | Yêu cầu |
|---|---|---|
| NFR01 | Hiệu năng | Thời gian phản hồi p95 < 500ms với 1000 người dùng đồng thời |
| NFR03 | Toàn vẹn dữ liệu | Không bán vượt khi có ≥ 1.000 request đặt vé đồng thời (kiểm chứng bằng load test) |
| NFR04 | Check-in | Tốc độ quét < 1 giây mỗi vé, kể cả khi offline |
| NFR05 | Tin cậy thanh toán | Kết quả từ cổng thanh toán được xử lý idempotent (nhận trùng không phát vé hai lần). Đối soát định kỳ với sao kê MoMo để phát hiện giao dịch lệch, gồm cả số tiền phí cổng thanh toán đã ghi nhận. |
| NFR06 | Bảo mật | Phân quyền theo vai trò, rate limit, CAPTCHA chỉ bật khi phát hiện dấu hiệu bot |
| NFR07 | Dữ liệu cá nhân | Tuân thủ Nghị định 13/2023/NĐ-CP và Luật Bảo vệ dữ liệu cá nhân: xin đồng ý xử lý dữ liệu, cho phép xóa tài khoản, che một phần số điện thoại và email khi hiển thị cho ban tổ chức |
| NFR08 | Ngôn ngữ | Giao diện tiếng Việt và tiếng Anh |