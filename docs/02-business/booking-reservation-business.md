# Nghiệp vụ đặt vé, giữ chỗ và thanh toán sự kiện

> Tài liệu đặc tả chi tiết mô hình vòng đời vé, quy trình giữ chỗ tạm thời (Seat Holding), cơ chế phòng chống xung đột chọn ghế đồng thời (Race Condition), quy trình thanh toán qua cổng điện tử MoMo/VNPAY và giải pháp xử lý các tình huống biên ngoại lệ trên hệ thống Tickeasy.

---

## 1. Mô hình vòng đời vé và trạng thái ghế

Vòng đời của một vé hoặc vị trí ghế ngồi trên hệ thống trải qua 6 trạng thái cơ bản, được điều phối chặt chẽ nhằm bảo đảm tính toàn vẹn tồn kho và chống bán trùng vé (Double Booking).

**1.1. Sơ đồ chuyển đổi trạng thái vé (State Machine)**

```mermaid
---
config:
  layout: dagre
  theme: neutral
  look: classic
  flowchart:
    nodeSpacing: 100
    rankSpacing: 80
    curve: basis
    diagramPadding: 20
    wrappingWidth: 180
---
flowchart TD
    %% Trạng thái
    Available("Còn trống<br/>Sẵn sàng bán")
    Holding("Tạm giữ<br/>Giữ chỗ trong 10 phút")
    Paying("Đang thanh toán<br/>Đang chuyển sang cổng thanh toán")
    Booked("Đã bán<br/>Thanh toán thành công, đã cấp vé")
    CheckedIn("Đã soát vé<br/>Đã soát vé tại cửa sự kiện")
    Refunded("Đã hoàn tiền<br/>Vé đã được hoàn tiền")

    %% Chuyển trạng thái
    Available -->|Khách chọn ghế / số lượng| Holding
    Holding -->|Bấm Tiếp tục thanh toán| Paying
    Holding -->|Hết hạn 10 phút / Hủy phiên| Available
    Paying -->|Cổng thanh toán báo Thành công| Booked
    Paying -->|Thanh toán thất bại / Hết hạn| Available
    Booked -->|Quét mã QR tại cổng kiểm soát| CheckedIn
    Booked -->|Yêu cầu hoàn vé được chấp thuận| Refunded
    Refunded -->|Giải phóng slot bán lại| Available

    %% Màu nền nhạt, viền rõ
    classDef stateAvailable fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef statePending fill:#fff3e0,stroke:#ff9800,stroke-width:2px,color:#e65100;
    classDef stateSold fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px,color:#01579b;
    classDef stateDone fill:#f3e5f5,stroke:#9c27b0,stroke-width:2px,color:#4a148c;
    classDef stateCancel fill:#ffebee,stroke:#f44336,stroke-width:2px,color:#b71c1c;

    class Available stateAvailable;
    class Holding,Paying statePending;
    class Booked stateSold;
    class CheckedIn stateDone;
    class Refunded stateCancel;
```

**1.2. Định nghĩa chi tiết các trạng thái vé**

- Còn trống: Ghế hoặc số lượng vé trong kho sẵn sàng để người mua chọn và giữ chỗ.
- Tạm giữ: Ghế hoặc vé bị khóa cho một phiên người dùng xác định trong tối đa 10 phút. Không người dùng nào khác có thể chọn hoặc can thiệp vào vị trí này.
- Đang thanh toán: Người dùng đã xác nhận đơn hàng và được chuyển hướng sang cổng thanh toán; hệ thống giữ trạng thái chờ thông báo kết quả từ cổng thanh toán.
- Đã bán: Giao dịch thanh toán thành công, mã vé định danh duy nhất (QR bảo mật) được tạo và lưu trữ cho người mua.
- Đã soát vé: Vé đã được quét thành công tại cổng soát vé sự kiện; mã QR của vé lập tức hết hiệu lực cho các lần quét sau.
- Đã hoàn tiền: Vé bị thu hồi quyền tham dự theo chính sách hoàn vé; ghế hoặc số lượng vé có thể được mở lại thành trạng thái còn trống để bán cho khán giả khác.

---

## 2. Quy trình nghiệp vụ chi tiết đầu cuối (End-to-End Workflow)

Quy trình đặt vé trải qua 5 giai đoạn nối tiếp nhau từ lúc người mua chọn suất diễn đến khi nhận vé điện tử.

**2.1. Giai đoạn 1: Đặt vé (Chọn chỗ & kiểm tra hợp lệ)**

1. Duyệt sự kiện & Chọn suất diễn: Người mua duyệt thông tin sự kiện, chọn khung giờ/suất diễn mong muốn.
2. Thao tác chọn vé:
   - Với vé chọn chỗ ngồi (Seated): Người mua bấm chọn trực tiếp từng ghế cụ thể trên sơ đồ mặt bằng SVG.
   - Với vé đứng/khu vực chung (GA): Người mua chọn số lượng vé mong muốn theo từng hạng vé.
3. Xác thực quy tắc nghiệp vụ:
   - Giới hạn số vé: Kiểm tra tổng số vé chọn không vượt hạn mức tài khoản cho mỗi sự kiện (mặc định 2 đến 4 vé tùy cấu hình).
   - Kiểm tra ghế trống đơn lẻ (Orphan Seat): Với vé Seated, thuật toán kiểm tra không cho phép người mua bỏ lại 1 ghế trống duy nhất giữa các ghế đã bán hoặc giữa ghế chọn và mép lối đi.

**2.2. Giai đoạn 2: Giữ chỗ tạm thời (Seat Holding / Locking)**

1. Khởi tạo phiên giữ chỗ:
   - Ghế Seated được chuyển sang trạng thái tạm giữ, gắn với người dùng và phiên đặt vé hiện tại.
   - Vé GA được trừ tức thì khỏi số lượng vé còn bán và chuyển sang số lượng vé đang được giữ.
2. Kích hoạt đồng hồ đếm ngược:
   - Thời gian giữ chỗ tiêu chuẩn là 10 phút.
   - Việc giữ chỗ tự động hết hạn khi hết thời gian này.
3. Phản hồi giao diện:
   - Trình duyệt của người mua hiển thị đồng hồ đếm ngược thời gian thực.
   - Trên màn hình của các người dùng khác, ghế đó chuyển sang màu xám và vô hiệu hóa thao tác click.
4. Xử lý quá hạn giữ chỗ: Nếu hết 10 phút mà người mua chưa hoàn tất thanh toán, hệ thống tự động giải phóng ghế về trạng thái còn trống.

**2.3. Giai đoạn 3: Tính toán đơn hàng & thông tin đặt vé**

1. Thu thập thông tin người nhận vé: Họ và tên, Email, Số điện thoại, Số CCCD/Định danh (đối với sự kiện yêu cầu kiểm soát danh tính nghiêm ngặt).
2. Áp dụng mã ưu đãi (nếu có): Kiểm tra điều kiện mã giảm giá, giới hạn số lượt sử dụng và trừ 1 lượt sử dụng của mã một cách chính xác, tránh dùng vượt giới hạn khi nhiều người áp dụng cùng lúc.
3. Tính toán tổng tiền:
   $$\text{Tổng thanh toán} = \text{Tổng tiền vé} + \text{Phí tiện ích} - \text{Mức giảm giá}$$
4. Khởi tạo đơn hàng ở trạng thái chờ thanh toán với mã đơn hàng duy nhất.

**2.4. Giai đoạn 4: Thanh toán (Payment Execution)**

1. Điều hướng cổng thanh toán:
   - Người mua chọn phương thức thanh toán: Ví điện tử MoMo, Cổng VNPAY.
   - Hệ thống tạo yêu cầu giao dịch và chuyển hướng người mua sang trang thanh toán bảo mật.
2. Xử lý kết quả giao dịch (Hai kênh song song):
   - Kênh Frontend Redirect: Người mua chuyển hướng về trang thông báo của Tickeasy sau khi thanh toán.
   - Kênh thông báo từ cổng thanh toán: Cổng thanh toán gửi thông báo ngầm độc lập, có xác thực, sang hệ thống Tickeasy. Đây là căn cứ duy nhất để xác nhận hoàn tất đơn hàng và phát hành vé.

**2.5. Giai đoạn 5: Xuất vé & hậu thanh toán (Post-Payment)**

1. Chốt dữ liệu vĩnh viễn:
   - Xóa bỏ việc giữ chỗ tạm thời.
   - Chuyển trạng thái ghế và đơn hàng từ tạm giữ sang đã bán.
2. Phát hành vé điện tử (E-Ticket):
   - Sinh mã định danh vé duy nhất kèm chữ ký xác thực.
   - Tạo mã QR động hoặc mã QR có xác thực chống chụp ảnh màn hình chuyển tiếp gian lận.
3. Gửi thông báo:
   - Gửi Email xác nhận đính kèm file vé PDF và mã QR check-in.
   - Gửi tin nhắn SMS / Zalo ZNS thông báo mã giao dịch thành công.
   - Đồng bộ vé vào mục "Vé của tôi" trong tài khoản người mua.

## 3. Các tình huống ngoại lệ cần xử lý (Edge Cases)

**3.1. Bảng phân tích rủi ro và giải pháp**

| Trường hợp ngoại lệ | Rủi ro phát sinh | Giải pháp nghiệp vụ chuẩn |
|---|---|---|
| Khách thanh toán phút cuối (Timer còn dưới 10s mới quét QR thanh toán) | Tiền đã bị trừ trong ví người mua nhưng timer hệ thống hết hạn trước khi Webhook kịp gửi về. Ghế bị nhả cho người khác. | Khi timer 10 phút hết hạn, hệ thống không nhả ghế ngay mà đưa đơn hàng vào thời gian ân hạn từ 2 đến 3 phút. Hệ thống chủ động truy vấn trạng thái giao dịch sang cổng MoMo/VNPAY trước khi hủy đơn. Khi nhận được thông báo thanh toán thành công từ cổng thanh toán, nếu ghế còn trống thì hoàn tất đặt vé cho người dùng, nếu ghế đã có người khác đặt thì hoàn tiền. |
| Giao dịch thanh toán thất bại hoặc người mua chủ động hủy giao dịch | Ghế hoặc số lượng vé bị treo vô ích suốt 10 phút, người khác không mua được. | Nhận tín hiệu hủy từ cổng thanh toán, hệ thống thực hiện giải phóng việc giữ ghế lập tức, chuyển ghế về lại trạng thái còn trống ngay tại thời điểm đó. |
| Thanh toán thành công nhưng gửi vé qua email/SMS bị lỗi mạng | Người mua bị trừ tiền nhưng không nhận được vé, gây hoang mang khiếu nại. | Hệ thống ghi nhận đơn hàng ở trạng thái đã thanh toán nhưng chưa gửi được vé, và tự động thử gửi lại theo khoảng cách tăng dần (30 giây, 1 phút, 5 phút), đồng thời vé luôn có sẵn trong mục "Vé của tôi" trên ứng dụng. |
| Bot tự động và phe vé gom hàng (Scalping) | Toàn bộ vé bị các phần mềm tự động quét sạch trong vài giây và đem bán lại với giá chợ đen. | Bắt buộc đăng nhập tài khoản định danh, áp dụng giới hạn cứng từ 2 đến 4 vé/tài khoản cho mỗi sự kiện, áp dụng xác minh chống truy cập tự động và chỉ hiển thị mã QR check-in trong vòng 24 giờ trước giờ diễn. |

---

## 4. Phòng chờ ảo khi mở bán

Với sự kiện có bật phòng chờ, người mua đến trước giờ mở bán được xếp hàng trước và được bốc thứ tự ngẫu nhiên đúng lúc mở bán. Nhờ vậy, ai đến trước giờ mở bán cũng có cơ hội như nhau, không phụ thuộc người nào gửi yêu cầu nhanh hơn ở đúng giây mở bán, và lượng truy cập lúc mở bán được dàn đều thay vì dồn vào một thời điểm.

**4.1. Phạm vi áp dụng**

* Chỉ áp dụng cho sự kiện mà ban tổ chức bật phòng chờ trong chính sách bán. Phòng chờ bật tự động khi hệ thống quá tải, hoặc do Quản lý nền tảng bật cho một suất, không có hàng chờ trước giờ mở bán.
* Hàng chờ tính riêng cho từng suất diễn. Mọi suất của một sự kiện dùng chung giờ mở bán của sự kiện.

**4.2. Các mốc thời gian**

Gọi T là giờ mở bán vé của sự kiện.

| Mốc | Điều xảy ra |
|---|---|
| Trước T − 30 phút | Chưa nhận người vào hàng chờ; trang sự kiện chỉ hiển thị giờ mở bán. |
| Từ T − 30 phút đến T | Người mua vào hàng chờ trước giờ mở bán. Chưa có vị trí. |
| T | Bốc thứ tự ngẫu nhiên một lần cho toàn bộ người trong hàng chờ trước giờ mở bán, rồi bắt đầu cho vào theo đợt. |
| Sau T | Người mới đến xếp sau toàn bộ nhóm trước giờ mở bán, theo thứ tự đến. |

**4.3. Điều kiện vào hàng chờ**

* Người mua phải đăng nhập bằng tài khoản đã xác thực email. Theo mục 2.1 của [account-authorization-business.md](account-authorization-business.md), mọi tài khoản đăng nhập được đều đã xác thực email.
* Mỗi tài khoản chỉ có một lượt cho mỗi suất diễn. Tải lại trang, mở thêm tab hoặc đổi thiết bị đều giữ nguyên lượt đang có.

**4.4. Bốc thứ tự ngẫu nhiên**

* Mọi lượt trong hàng chờ trước giờ mở bán có cơ hội nhận mỗi vị trí như nhau; đến sớm hơn không được ưu tiên.
* Thứ tự được bốc một lần duy nhất tại T và giữ cố định sau đó.

**4.5. Yêu cầu có mặt trong hàng chờ**

* Người mua phải giữ trang phòng chờ mở (tab có thể chạy nền). Trang tự báo cho hệ thống người mua còn có mặt.
* Mất tín hiệu quá 2 phút thì lượt bị hủy; quay lại phải xếp hàng mới.
  * Trước T: người mua vào lại trước T vẫn được bốc thứ tự như mọi người khác.
  * Sau T: lượt mới xếp ở cuối hàng. Đến lượt một người đã bị hủy thì hệ thống bỏ qua và cho người kế tiếp vào.
* Khi đã đến lượt và nhận thẻ thông hành, người mua không cần giữ trang phòng chờ nữa.

**4.6. Đến lượt và cho vào theo đợt**

* Hệ thống cho vào theo đợt, mỗi đợt một số lượng giới hạn người để bảo vệ hệ thống đặt vé.
* Người đến lượt nhận thẻ thông hành có hiệu lực 5 phút để vào bước chọn vé và giữ chỗ.
  * Giữ chỗ thành công thì thẻ hết hiệu lực; lần giữ chỗ sau phải xếp hàng lại nếu phòng chờ vẫn bật.
  * Giữ chỗ thất bại (ví dụ ghế vừa bị người khác giữ) thì thẻ vẫn dùng được đến hết 5 phút để chọn lại.
  * Hết 5 phút chưa giữ chỗ thì mất lượt.
* Khi vé bán hết, mọi người đang chờ nhận thông báo hết vé và hàng chờ đóng.

**4.7. Hiển thị cho người mua**

| Giai đoạn | Nội dung |
|---|---|
| Trước T | Đồng hồ đếm ngược đến giờ mở bán, kèm thông báo thứ tự sẽ được bốc ngẫu nhiên lúc mở bán và vào sớm hơn không được ưu tiên; nhắc giữ trang mở, rời trang quá 2 phút sẽ mất lượt. |
| Sau T | Vị trí trong hàng, thời gian chờ ước tính, số vé còn lại. |
| Đến lượt | Thông báo đã đến lượt, tự chuyển sang bước chọn vé, hiển thị thời gian còn lại của thẻ thông hành. |

**4.8. Tình huống ngoại lệ**

| Tình huống | Xử lý |
|---|---|
| Ban tổ chức lùi giờ mở bán sau khi hàng chờ đã mở | Giữ nguyên các lượt đang có; bốc thứ tự tại giờ mở bán mới. |
| Sự kiện đang tạm dừng bán tại T | Vẫn bốc thứ tự tại T nhưng chưa cho ai vào; người mua thấy vị trí của mình kèm thông báo sự kiện đang tạm dừng bán. Khi mở bán trở lại, hệ thống cho vào từ đầu hàng. Người mua vẫn phải giữ trang mở trong thời gian tạm dừng. |
| Hủy suất diễn | Đóng hàng chờ và thông báo suất đã hủy cho mọi người đang chờ. |
| Quản lý nền tảng tắt phòng chờ của suất trước T | Không nhận thêm người vào hàng chờ trước giờ mở bán; các lượt đã có vẫn được bốc thứ tự và cho vào theo đợt tại T. |
