# Check-in và ứng dụng soát vé

> Tài liệu mô tả nghiệp vụ soát vé, phạm vi hiệu lực của vé, xử lý đồng bộ dữ liệu offline và các kết quả phản hồi từ hệ thống khi quét vé.

---

## 1. Phạm vi hiệu lực của vé

**1.1. Mỗi vé gắn cố định với một suất diễn**

Để đảm bảo kiểm soát sức chứa và tránh gian lận, **mỗi vé chỉ hợp lệ cho đúng một suất diễn (session) duy nhất**. 
Tickeasy không hỗ trợ loại "vé gộp" (multi-day pass hay vé áp dụng cho nhiều suất). Nếu người dùng muốn tham gia nhiều suất diễn, họ phải mua các vé riêng biệt cho từng suất diễn đó.
Khi mua vé, người dùng phải chọn rõ suất diễn. Vé phát hành sẽ ghi rõ ngày giờ của suất diễn và QR code chỉ có hiệu lực trong khoảng thời gian check-in của suất diễn đó (thường mở trước giờ diễn vài tiếng và đóng sau khi sự kiện bắt đầu một khoảng thời gian theo cấu hình).

**1.2. Quy tắc 1 lần quét**

Mỗi vé chỉ được check-in thành công **đúng một lần**. Sau khi quét thành công, trạng thái vé chuyển sang "Đã sử dụng". Bất kỳ lần quét nào sau đó với cùng QR code này (dù mã QR động có thay đổi hay không) đều bị từ chối với thông báo "Vé đã được sử dụng".

---

## 2. Quét vé và xử lý kết quả

**2.1. Phân biệt các mã lỗi khi quét QR**

Khi nhân viên soát vé quét mã QR, hệ thống trả về một trong các kết quả sau:
*   **Hợp lệ (Thành công):** Vé đúng sự kiện, đúng suất diễn, chưa sử dụng, và nằm trong thời gian cho phép check-in.
*   **Vé đã sử dụng:** Vé đã được quét thành công trước đó. Trả về thời điểm check-in thành công lần đầu.
*   **Sai sự kiện:** Vé thuộc về một sự kiện khác hoàn toàn (không nằm trong sự kiện mà nhân viên đang cấu hình trên máy quét).
*   **Sai suất diễn:** Vé đúng sự kiện, nhưng khác với suất diễn đang được chọn trên máy quét (ví dụ: khách cầm vé suất tối chủ nhật đi nhầm vào suất tối thứ bảy). Được tách riêng thành một lỗi cụ thể để nhân viên dễ dàng hướng dẫn khách hàng.
*   **Vé không tồn tại / QR không hợp lệ:** Mã QR không do Tickeasy cấp phát hoặc mã QR động đã hết hạn.

**2.2. Tìm vé thủ công**

Trong trường hợp điện thoại khách hàng hết pin hoặc hỏng màn hình không thể hiển thị mã QR, nhân viên soát vé có thể tìm vé thủ công bằng cách nhập **Số điện thoại** của người mua vé (đã nhập ở bước thanh toán).
Hệ thống sẽ hiển thị danh sách các vé hợp lệ của số điện thoại đó cho suất diễn hiện tại. Nhân viên yêu cầu khách xác nhận thông tin (đối chiếu giấy tờ tùy thân nếu cần) và bấm check-in thủ công.

---

## 3. Hoạt động Offline và Đồng bộ dữ liệu

**3.1. Cơ chế Offline-first**

Ứng dụng soát vé được thiết kế để có thể hoạt động hoàn toàn offline trong trường hợp mạng tại địa điểm không ổn định.
*   Trước khi suất diễn bắt đầu, nhân viên soát vé bắt buộc phải mở app khi có mạng internet để tải toàn bộ cơ sở dữ liệu vé của suất diễn đó về máy (Download danh sách).
*   Khi thiết bị mất kết nối mạng, ứng dụng vẫn cho phép quét QR và đối chiếu với dữ liệu đã lưu cục bộ. Lịch sử quét sẽ được lưu tạm trong bộ nhớ của thiết bị.

**3.2. Xử lý xung đột khi đồng bộ (Conflict Resolution)**

Trong chế độ offline, có thể xảy ra trường hợp một người dùng chụp ảnh mã QR và đưa cho nhiều người cùng quét trên các thiết bị soát vé khác nhau.
Tickeasy sử dụng quy tắc **"Thiết bị ghi nhận sớm nhất thắng" (First-Scan Wins)** để xử lý xung đột khi các thiết bị online trở lại và đồng bộ dữ liệu lên server:
1. Mỗi lượt quét offline đều được thiết bị gắn một **dấu thời gian (timestamp)** chính xác đến mili-giây.
2. Khi các thiết bị đồng bộ lịch sử quét lên server, server sẽ sắp xếp tất cả các lượt quét theo thứ tự thời gian.
3. Chỉ có lượt quét có timestamp **sớm nhất** được công nhận là check-in hợp lệ.
4. Các lượt quét sau đó (nếu có) sẽ bị đánh dấu là không hợp lệ (vé đã sử dụng) trong hệ thống backend, dù lúc offline thiết bị có báo thành công.

*Lưu ý cho Ban tổ chức:* Để giảm thiểu rủi ro này, khuyến cáo BTC yêu cầu kiểm tra màn hình điện thoại (đảm bảo QR động có thay đổi viền hoặc màu sắc) thay vì chỉ quét, hoặc cung cấp kết nối mạng ổn định cho các thiết bị soát vé.
