# Nghiệp vụ check-in và soát vé

> Quy tắc nghiệp vụ soát vé tại cổng trong phạm vi MVP: phạm vi hiệu lực của vé, mã QR động, khung giờ soát vé, xử lý một lượt quét, tìm vé thủ công, chế độ offline và bộ đếm realtime.

---

## 1. Nguyên tắc chung

**1.1. Một vé là một lượt vào của một suất diễn**

Mỗi vé cho phép đúng một người vào cổng đúng một lần, tại đúng suất diễn mà vé được mua. Vé của suất diễn này không dùng được ở suất diễn khác của cùng sự kiện. Hệ thống không hỗ trợ ra vào lại; nếu ban tổ chức (BTC) cho phép khán giả ra ngoài rồi quay lại thì BTC tự quản lý bằng vòng đeo tay hoặc đóng dấu ngoài hệ thống.

Check-in là thao tác một chiều. Vé đã check-in không thể trở lại trạng thái chưa check-in, không được hoàn theo yêu cầu người mua, và vẫn được tính vào hạn mức số vé mỗi tài khoản.

**1.2. Máy chủ là nguồn sự thật**

Trạng thái chính thức của vé luôn nằm trên máy chủ. App soát vé giữ một bản sao dữ liệu của suất diễn để quét được khi mất mạng; mọi quyết định offline là quyết định tạm, được đối chiếu lại khi thiết bị có mạng.

**1.3. Trạng thái vé**

| Trạng thái | Kết quả khi quét |
|---|---|
| Hợp lệ | Cho vào nếu đúng suất diễn và trong khung giờ soát vé |
| Đã check-in | Từ chối, hiển thị thời điểm đã check-in |
| Đã hoàn hoặc đã hủy | Từ chối |

Vé chưa check-in khi suất diễn kết thúc được xem là vắng mặt và không được hoàn tiền.

---

## 2. Mã QR động

**2.1. Quy tắc sinh mã**

Mã QR tĩnh dễ bị chụp màn hình rồi bán cho nhiều người. Vì vậy mã QR trong ví vé tự thay đổi sau mỗi 30 giây. Mỗi vé có một khóa bí mật riêng do máy chủ cấp, ví vé dùng khóa này kết hợp với thời gian hiện tại để sinh mã. Nội dung mã gồm định danh vé, chu kỳ thời gian và chữ ký, nên app soát vé tự xác minh được mã thật và còn hạn mà không cần hỏi máy chủ.

App soát vé chấp nhận mã của chu kỳ hiện tại và một chu kỳ liền trước, liền sau để bù sai lệch đồng hồ giữa hai thiết bị. Ảnh chụp màn hình vì thế hết hiệu lực sau khoảng 90 giây.

**2.2. Hiển thị mã**

Mã QR chỉ hiển thị cho chủ tài khoản đã đăng nhập. Ví vé lưu khóa sinh mã trên thiết bị ngay lần đầu mở vé khi có mạng, để sinh mã được khi địa điểm mất sóng. Email nhắc lịch 24 giờ trước sự kiện hướng dẫn người mua mở ví vé một lần để hoàn tất bước này.

Bên cạnh mã, ví vé hiển thị tên sự kiện, suất diễn, hạng vé, số ghế nếu có và họ tên người mua. Vé đã check-in, đã hoàn hoặc đã hủy không còn hiển thị mã.

Khi người mua mua nhiều vé cho nhóm đi cùng, người mua xuất trình lần lượt mã của từng vé và cả nhóm vào cổng cùng nhau.

---

## 3. Khung giờ và phiên soát vé

**3.1. Khung giờ soát vé**

Mỗi suất diễn có khung giờ soát vé bắt đầu từ giờ mở cổng và kết thúc tại giờ kết thúc suất diễn. Giờ mở cổng mặc định là 3 giờ trước giờ bắt đầu, BTC chỉnh được khi cấu hình suất diễn. Quét ngoài khung giờ này không ghi nhận check-in.

**3.2. Phiên soát vé**

Người được phép soát vé theo ma trận quyền đăng nhập app, chọn sự kiện và suất diễn. Mọi lượt quét trong phiên được gắn với người soát, thiết bị và suất diễn.

Khi mở phiên, app tải về dữ liệu soát vé của suất diễn gồm danh sách vé, hạng vé, ghế, trạng thái, họ tên người mua, thông tin liên hệ đã che, và dữ liệu để xác minh mã QR. Dữ liệu được mã hóa trên thiết bị, liên tục cập nhật khi có mạng, và bị xóa khi suất diễn kết thúc hoặc khi người soát bị gỡ khỏi sự kiện.

---

## 4. Xử lý một lượt quét

**4.1. Thứ tự kiểm tra**

Mỗi lượt quét đi qua các bước kiểm tra theo thứ tự cố định và dừng ở bước đầu tiên không đạt.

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
    %% Thành phần
    Scan("Quét mã QR")
    Sign{"Mã đúng định dạng<br/>và chữ ký hợp lệ"}
    Show{"Vé thuộc suất diễn<br/>đang soát"}
    Fresh{"Mã còn trong<br/>chu kỳ hợp lệ"}
    Status{"Trạng thái vé"}
    Window{"Trong khung giờ<br/>soát vé"}
    Admit("Xanh: Cho vào<br/>ghi nhận check-in")

    Invalid("Đỏ: Mã không hợp lệ")
    WrongShow("Vàng: Sai suất diễn<br/>hiển thị suất đúng")
    Expired("Vàng: Mã đã hết hạn<br/>yêu cầu mở lại ví vé")
    Used("Đỏ: Đã check-in<br/>hiển thị thời điểm")
    Refunded("Đỏ: Vé đã hoàn hoặc đã hủy")
    OutOfWindow("Vàng: Ngoài khung giờ soát vé")

    %% Tương tác
    Scan --> Sign
    Sign -->|Không| Invalid
    Sign -->|Có| Show
    Show -->|Không| WrongShow
    Show -->|Có| Fresh
    Fresh -->|Không| Expired
    Fresh -->|Có| Status
    Status -->|Đã hoàn, đã hủy| Refunded
    Status -->|Đã check-in| Used
    Status -->|Hợp lệ| Window
    Window -->|Không| OutOfWindow
    Window -->|Có| Admit

    %% Màu nền nhạt, viền rõ
    classDef client fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px,color:#01579b;
    classDef gateway fill:#fff3e0,stroke:#ff9800,stroke-width:2px,color:#e65100;
    classDef service fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef warn fill:#fffde7,stroke:#fbc02d,stroke-width:2px,color:#8d6e00;
    classDef reject fill:#ffebee,stroke:#e53935,stroke-width:2px,color:#b71c1c;

    class Scan client;
    class Sign,Show,Fresh,Status,Window gateway;
    class Admit service;
    class WrongShow,Expired,OutOfWindow warn;
    class Invalid,Used,Refunded reject;
```

**4.2. Phân loại kết quả**

Kết quả được chia thành ba nhóm, mỗi nhóm có màu nền toàn màn hình, âm thanh và kiểu rung riêng để nhân viên phân biệt được ngay trong môi trường ồn và đông người.

| Nhóm | Ý nghĩa | Tín hiệu | Hành động của nhân viên |
|---|---|---|---|
| Xanh | Vé hợp lệ, đã ghi nhận check-in | Một tiếng bíp ngắn, rung một lần | Cho vào |
| Vàng | Vé thật nhưng chưa vào được lúc này | Hai tiếng bíp, rung hai lần | Không cho vào, hướng dẫn theo lý do hiển thị |
| Đỏ | Không được vào | Một tiếng còi dài, rung dài | Từ chối |

Nhóm Vàng tách riêng khỏi nhóm Đỏ vì người tham dự có vé thật và tự khắc phục được, ví dụ nhầm suất diễn, đến sớm hoặc điện thoại hiển thị mã cũ. Mọi kết quả đều kèm lý do cụ thể; kết quả Xanh hiển thị thêm hạng vé, số ghế và họ tên người mua.

**4.3. Tốc độ**

Mỗi lượt quét phải trả kết quả trong dưới 1 giây, kể cả khi offline. Khi có mạng, máy chủ quyết định và ghi nhận check-in. Nếu máy chủ không phản hồi kịp, app tự quyết định dựa trên dữ liệu cục bộ và đánh dấu lượt quét là offline (mục 6).

---

## 5. Tìm vé thủ công

Tìm vé thủ công dùng khi người tham dự không xuất trình được mã QR, ví dụ điện thoại hết pin. Nhân viên tìm theo tên, số điện thoại hoặc mã đơn hàng. Kết quả chỉ hiển thị họ tên, hạng vé, ghế, trạng thái và thông tin liên hệ đã che một phần (ví dụ 090****123).

Để tránh việc người khác chỉ cần biết tên người mua là vào được, nhân viên phải đối chiếu giấy tờ tùy thân có họ tên trùng với họ tên người mua trên đơn trước khi check-in. Lượt check-in thủ công được ghi nhận riêng kèm người soát để BTC kiểm tra khi cần.

---

## 6. Chế độ offline

**6.1. Quét và đồng bộ**

Khi mất mạng, app quét dựa trên dữ liệu soát vé đã tải và những lượt chính thiết bị đó đã quét. Mỗi lượt quét offline được lưu trên thiết bị kèm thời điểm quét, và được gửi lên máy chủ ngay khi có mạng. Lượt quét không bao giờ bị mất, kể cả khi phiên đã đóng hay người soát đã bị gỡ khỏi sự kiện, vì chúng phản ánh việc người tham dự đã thực sự vào cổng. Gửi lại nhiều lần do mạng chập chờn không tạo ra check-in trùng.

**6.2. Xung đột giữa hai thiết bị**

Khi hai thiết bị cùng offline và cùng cho vào một vé, máy chủ ghi nhận lượt quét sớm hơn là check-in chính thức, lượt còn lại được đánh dấu là lượt vào trùng để BTC xem trên báo cáo. Hệ thống không xử lý tự động vì người thứ hai đã ở bên trong.

**6.3. Chặn hủy vé trước giờ mở cổng**

Để thiết bị offline không cho vào một vé vừa được hoàn tiền, hệ thống ngừng nhận yêu cầu hủy vé của người mua từ 24 giờ trước giờ mở cổng, bất kể chính sách hoàn vé BTC đã chọn. Quy tắc này được hiển thị trên trang sự kiện trước khi người mua thanh toán.

Nếu suất diễn bị hủy khi cổng đã mở, mọi thiết bị dừng quét khi nhận được thay đổi, và toàn bộ người mua được hoàn 100% theo nghiệp vụ dòng tiền, kể cả người đã check-in.

---

## 7. Bộ đếm realtime

Bộ đếm hiển thị số người đã vào trên tổng số vé hợp lệ của suất diễn, không tính vé đã hoàn và vé đã hủy, chia theo hạng vé. Lượt quét offline chỉ được cộng khi đã đồng bộ. Bộ đếm hiển thị trên app soát vé và web của BTC theo ma trận quyền; tỷ lệ check-in sau suất diễn được đưa vào dashboard của BTC.

---

## 8. Tham số mặc định

Các giá trị dưới đây là mặc định, được lưu dưới dạng tham số hệ thống để admin điều chỉnh mà không cần thay đổi mã nguồn.

| Tham số | Giá trị mặc định |
|---|---|
| Chu kỳ đổi mã QR | 30 giây, chấp nhận lệch một chu kỳ |
| Giờ mở cổng | 3 giờ trước giờ bắt đầu suất diễn |
| Thời điểm chặn hủy vé | 24 giờ trước giờ mở cổng |
