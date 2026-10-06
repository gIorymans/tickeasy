# Quản lý sự kiện và quy trình duyệt

> Tài liệu mô tả quy trình tạo, duyệt sự kiện, quy tắc cấu trúc hạng vé, sơ đồ ghế theo suất diễn và tác động của các trạng thái tạm dừng bán đến người dùng.

---

## 1. Quy trình duyệt và thay đổi thông tin sự kiện

**1.1. Các thay đổi bắt buộc phải duyệt lại**

Để đảm bảo tính minh bạch và quyền lợi của người mua vé, bất kỳ thay đổi nào thuộc các trường thông tin sau đều được xem là **thay đổi quan trọng** và bắt buộc phải qua Quản lý nền tảng duyệt lại, bất kể sự kiện đang ở trạng thái nào (sắp mở bán, đang mở bán):

*   **Thông tin cơ bản:** Tên sự kiện, địa điểm tổ chức.
*   **Lịch diễn:** Thay đổi ngày, giờ của bất kỳ suất diễn nào, hoặc hủy suất diễn.
*   **Hạng vé và giá:** Tăng giá vé, giảm số lượng vé tổng (nhỏ hơn số lượng vé đã bán), thêm hạng vé mới.
*   **Chính sách:** Thay đổi chính sách hoàn vé.

Khi có thay đổi quan trọng, phiên bản đang hiển thị (nếu đã được duyệt trước đó) vẫn tiếp tục hiển thị và bán bình thường (nếu chưa bị tạm dừng). Quản lý nền tảng sẽ xem xét và duyệt phiên bản cập nhật. Nếu được duyệt, phiên bản mới sẽ thay thế phiên bản cũ. 

**1.2. Các thay đổi không cần duyệt lại**

Quản lý tổ chức có thể tự sửa các thông tin sau và có hiệu lực ngay lập tức:
*   Mô tả chi tiết sự kiện, hình ảnh banner (trừ trường hợp vi phạm tiêu chuẩn cộng đồng, admin có quyền gỡ).
*   Thêm/bớt FAQ (Câu hỏi thường gặp).
*   Tăng số lượng vé tối đa (nằm trong giới hạn sức chứa của địa điểm).

---

## 2. Cấu trúc hạng vé và sơ đồ ghế

**2.1. Kết hợp vé có ghế và vé không đánh số**

Một sự kiện **được phép** kết hợp cả vé có ghế (chọn ghế trên sơ đồ) và vé không đánh số (General Admission - GA, chỉ chọn số lượng) trong cùng một sự kiện. 
Hệ thống cho phép ban tổ chức cấu hình các khu vực bán vé linh hoạt, trong đó một số khu vực yêu cầu chọn ghế (ví dụ: VIP, VVIP) và các khu vực khác chỉ quản lý tồn kho theo số lượng (ví dụ: Standing, Fanzone). Ràng buộc duy nhất là vé không đánh số không được gán trực tiếp vào các ghế cụ thể trên sơ đồ mà phải quản lý tồn kho theo số lượng độc lập ở một khu vực (zone) riêng biệt trên giao diện mua vé.

**2.2. Sơ đồ ghế và tồn kho theo từng suất diễn**

Với sự kiện có nhiều suất diễn, **mỗi suất diễn sử dụng một sơ đồ ghế và tồn kho độc lập**. 
Khi tạo sự kiện, ban tổ chức chọn một mẫu sơ đồ ghế (đã tạo trước đó). Hệ thống sẽ nhân bản sơ đồ này cho từng suất diễn. 
Người mua vé cho suất diễn nào thì ghế ở suất diễn đó sẽ bị khóa/bán, không ảnh hưởng đến các suất diễn khác. Điều này cho phép một ghế có thể được bán nhiều lần cho nhiều suất diễn khác nhau trong cùng một sự kiện.

---

## 3. Quản lý trạng thái sự kiện

**3.1. Tác động của việc Tạm dừng bán**

Khi ban tổ chức chủ động **Tạm dừng bán vé** (ví dụ để điều chỉnh kỹ thuật, kiểm tra tồn kho), hệ thống sẽ:
*   Chặn mọi luồng tạo mới giữ chỗ (checkout) từ người dùng.
*   **KHÔNG hủy** các phiên giữ chỗ đang có hiệu lực. Những người dùng đã qua bước giữ chỗ và đang ở trang chờ thanh toán (trong vòng 10 phút) vẫn được phép thanh toán và nhận vé bình thường.
*   Sau khi hết 10 phút, nếu giao dịch không thành công, số vé đó sẽ được thu hồi vào tồn kho nhưng không được bán lại cho đến khi sự kiện được Mở bán trở lại.

**3.2. Hủy sự kiện hoặc hủy suất diễn**

Chỉ Quản lý tổ chức mới có quyền hủy sự kiện hoặc hủy suất diễn (phải xác thực OTP).
*   Khi hủy, hệ thống tự động kích hoạt luồng hoàn tiền 100% cho tất cả các vé đã bán thuộc sự kiện/suất diễn đó.
*   Sự kiện/suất diễn bị hủy không thể khôi phục.
