# Báo cáo luồng đặt vé và thanh toán

> Diễn giải cách Tickeasy đưa người mua từ lúc vào trang mua vé đến lúc nhận vé điện tử, và cách hệ thống xử lý các tình huống lệch khỏi luồng chuẩn. Nguồn thiết kế: [ticket-reservation-flow.md](../03-architecture/ticket-reservation-flow.md).

---

## 1. Tổng quan

**1.1. Mục tiêu**

Bán vé an toàn khi lượng truy cập rất lớn (flash-sale): không bán trùng ghế, không làm quá tải cơ sở dữ liệu, không phát hành vé khi chưa chắc chắn đã nhận tiền.

**1.2. Thành phần tham gia**

| Thành phần         | Vai trò trong luồng                                                                    |
| -------------------- | ---------------------------------------------------------------------------------------- |
| Web App              | Giao diện chọn vé, phòng chờ, nhập thông tin, thanh toán                         |
| API Gateway          | Xác thực, giới hạn tốc độ, vận hành phòng chờ ảo                             |
| Booking Service      | Giữ chỗ, tạo đơn hàng, chốt đơn, nhả chỗ                                      |
| Catalog Service      | Cung cấp chính sách sự kiện (giới hạn vé mỗi tài khoản, quy tắc ghế trống) |
| Payment Service      | Tạo phiên thanh toán MoMo, nhận và xác thực kết quả, hoàn tiền                |
| Ticketing Service    | Phát hành vé điện tử                                                               |
| Notification Service | Gửi email, SMS cho người mua                                                          |
| Redis                | Hàng đợi phòng chờ, khóa ghế, tồn kho tạm thời                                 |
| PostgreSQL           | Lưu đơn hàng, giao dịch, vé chính thức                                           |
| Kafka                | Truyền sự kiện bất đồng bộ giữa các service                                     |
| SigNoz               | Theo dõi tải hệ thống và tự bật phòng chờ                                       |

**1.3. Ý tưởng cốt lõi: chia thành bốn chặng**

1. **Phòng chờ ảo:** điều tiết số người được vào chọn vé cùng lúc.
2. **Pha 1 – Giữ chỗ:** khóa ghế 10 phút, chỉ thao tác trên Redis để phản hồi nhanh và không tạo đơn rác.
3. **Pha 2 – Tạo đơn:** chỉ ghi đơn hàng vào PostgreSQL khi người mua thực sự xác nhận.
4. **Thanh toán và phát hành vé:** chỉ tin vào thông báo IPN từ MoMo, sau đó các service phối hợp qua Kafka.

---

## 2. Luồng chính

Luồng chính là trường hợp thuận lợi nhất: hệ thống không quá tải, người mua chọn được ghế, nhập thông tin hợp lệ và thanh toán thành công trong thời hạn.

```mermaid
---
config:
  theme: neutral
  look: classic
  sequence:
    mirrorActors: false
---
sequenceDiagram
    autonumber
    actor Buyer as Người mua
    participant Web as Web App
    participant GW as API Gateway
    participant BK as Booking Service
    participant RD as Redis
    participant DB as PostgreSQL
    participant PM as Payment Service
    participant MoMo as MoMo
    participant KF as Kafka
    participant TK as Ticketing Service
    participant NT as Notification Service

    Buyer->>Web: Vào trang chọn vé
    Web->>GW: Xin vào phòng chờ
    GW->>RD: Kiểm tra phòng chờ đang tắt, cấp thẻ thông hành passId 5 phút
    GW-->>Web: passId, vào thẳng màn hình chọn vé

    Buyer->>Web: Chọn ghế hoặc số lượng vé
    Web->>GW: POST /bookings kèm passId
    GW->>BK: Chuyển tiếp kèm buyerAccountId
    BK->>BK: Kiểm tra giới hạn vé mỗi tài khoản và quy tắc ghế trống đơn lẻ
    BK->>RD: Lua script khóa ghế hoặc trừ tồn kho, TTL 10 phút
    BK->>RD: Hủy passId
    BK-->>Web: bookingId, đếm ngược 10 phút

    Buyer->>Web: Nhập thông tin người nhận, mã giảm giá và xác nhận
    Web->>GW: POST /orders
    GW->>BK: Chuyển tiếp
    BK->>RD: Đọc phiên giữ chỗ
    BK->>BK: Kiểm tra voucher và tính payable_amount
    BK->>DB: Tạo order PENDING_PAYMENT
    BK-->>Web: orderId, số tiền phải trả

    Web->>PM: Tạo phiên thanh toán qua Gateway
    PM->>DB: Tạo payment_transactions PENDING
    PM->>MoMo: Tạo giao dịch
    MoMo-->>Web: payUrl hoặc mã QR
    Buyer->>MoMo: Thanh toán trên ứng dụng MoMo

    MoMo->>PM: Gửi IPN qua Gateway
    PM->>PM: Xác thực chữ ký HMAC-SHA256
    PM->>DB: Giao dịch PENDING thành SUCCESS
    PM-)KF: PAYMENT_SUCCEEDED
    KF-)BK: PAYMENT_SUCCEEDED
    BK->>DB: Order PENDING_PAYMENT thành PAID, ghi nhận voucher
    BK->>RD: Xóa khóa giữ chỗ
    BK-)KF: ORDER_PAID
    KF-)TK: ORDER_PAID
    TK->>DB: Sinh vé VALID kèm khóa QR cho từng item
    TK-)KF: TICKETS_ISSUED
    KF-)NT: TICKETS_ISSUED
    NT-->>Buyer: Email kèm vé PDF và SMS mã đặt chỗ
    Web-->>Buyer: Đặt vé thành công, vé có trong mục Vé của tôi
```

**Diễn giải từng bước**

1. **Vào phòng chờ.** Web App gọi `POST /api/v1/waiting-room/join`. Gateway đọc cờ `waiting_room:enabled:{sessionId}` trên Redis. Khi cờ tắt, Gateway cấp ngay thẻ thông hành `passId` có hạn 5 phút và người mua vào thẳng màn hình chọn vé.
2. **Giữ chỗ (Pha 1).** Web App gọi `POST /api/v1/bookings` với header `X-Queue-Pass`. Booking Service thực hiện ba kiểm tra:

   - Giới hạn vé mỗi tài khoản: lấy `maxTicketsPerAccount` từ Catalog (gRPC `GetEventPolicy`), cộng số vé đã `PAID`, số vé trong đơn `PENDING_PAYMENT` và số vé đang giữ trên Redis.
   - Với vé có chọn chỗ: không được để lại một ghế trống lẻ.
   - Khóa nguyên tử bằng Lua script trên Redis: vé có ghế dùng `SET seat_lock:{sessionId}:{seatId} bookingId NX EX 600`, vé đứng (GA) kiểm tra rồi trừ `inventory_ga:{sessionId}:{classId}`. Thông tin giữ chỗ lưu tại `booking:{bookingId}`.

   Khi khóa thành công, `passId` bị hủy và người mua có 10 phút để hoàn tất. Pha này không ghi gì vào PostgreSQL.
3. **Tạo đơn (Pha 2).** Người mua nhập thông tin và có thể nhập mã giảm giá, sau đó gọi `POST /api/v1/orders`. Booking đọc lại `booking:{bookingId}` trên Redis, kiểm tra voucher, tính `payable_amount = subtotal_amount − discount_amount`, rồi ghi `orders` (trạng thái `PENDING_PAYMENT`, `expires_at` bằng hạn giữ chỗ) và `order_items` kèm snapshot giá, phí.
4. **Tạo phiên thanh toán.** Payment Service ghi `payment_transactions` ở trạng thái `PENDING`, gọi MoMo để lấy `payUrl` hoặc mã QR, rồi Web App chuyển người mua sang MoMo.
5. **Nhận kết quả thanh toán.** MoMo gọi webhook IPN `POST /api/v1/payments/webhook/momo`. Payment lưu payload gốc vào `payment_webhooks` và xác thực chữ ký HMAC-SHA256. Sau đó Payment chạy `UPDATE ... SET status = SUCCESS WHERE status = PENDING` và chỉ khi câu lệnh này cập nhật được dòng mới phát `PAYMENT_SUCCEEDED`.
6. **Chốt đơn.** Booking nhận `PAYMENT_SUCCEEDED`, chuyển order từ `PENDING_PAYMENT` sang `PAID`, xóa khóa giữ chỗ và ghi nhận lượt dùng voucher (`used_count` và `voucher_usages`). Sau đó Booking phát `ORDER_PAID`.
7. **Phát hành vé.** Ticketing nhận `ORDER_PAID` và sinh từng vé với `ticketId` (UUID) cùng `qr_secret_hash`, ở trạng thái `VALID`, rồi phát `TICKETS_ISSUED`.
8. **Thông báo.** Notification nhận `TICKETS_ISSUED`, tạo vé PDF và gửi email, SMS. Web App theo dõi trạng thái đơn và hiển thị màn hình thành công.

---

## 3. Các trường hợp riêng

### Nhóm A: Phòng chờ ảo

**3.1. Phòng chờ đang bật và đã có người xếp hàng**

- **Khi nào xảy ra:** hệ thống đang tải cao (phòng chờ bật tự động) hoặc BTC/admin đã bật trước giờ mở bán, và hàng đợi đã có người hoặc đợt xả của chu kỳ hiện tại đã đủ hạn ngạch N.
- **Cách xử lý:**
  - Gateway đưa người mua vào hàng đợi FIFO bằng `ZADD waiting_room:queue:{sessionId}` và trả về `queueToken`, vị trí, thời gian chờ ước tính, số vé còn lại.
  - Web App mở kết nối SSE `GET /api/v1/waiting-room/events`. Cứ 5–10 giây Gateway đẩy sự kiện `POSITION_UPDATE` với vị trí mới.
  - Mỗi chu kỳ, Admission Controller lấy N người đầu hàng (`ZPOPMIN`), cấp `passId` 5 phút và gửi sự kiện `ADMITTED`.
  - N tự co giãn theo độ trễ p95 của Booking Service: dưới 200 ms thì tăng N, gần 500 ms thì giảm N.
- **Kết quả:** người mua được vào chọn vé theo đúng thứ tự đến và Booking Service không bị dồn tải.

**3.2. Phòng chờ đang bật nhưng hàng đợi trống**

- **Khi nào xảy ra:** phòng chờ bật nhưng không ai đang chờ và đợt xả của chu kỳ hiện tại còn chỗ.
- **Cách xử lý:** Gateway cấp `passId` ngay trong lệnh join và tính lượt này vào hạn ngạch N của chu kỳ (`directWindow`, `directCount` trong `waiting_room:state:{sessionId}`). Đợt xả cùng chu kỳ rút bớt đúng số lượt đã cấp thẳng.
- **Kết quả:** người mua không thấy màn hình chờ. Tổng lượt vào mỗi chu kỳ vẫn không vượt N, và người đến sau không bao giờ vượt người đang xếp hàng.

**3.3. Vé bán hết**

- **Khi nào xảy ra:** tồn kho `inventory_total:{sessionId}` về 0, có thể ngay lúc người mua vào hoặc khi người mua đang xếp hàng.
- **Cách xử lý:** nếu người mua vừa vào, Gateway trả `SOLD_OUT`. Nếu đang có người xếp hàng, Gateway xóa toàn bộ hàng đợi (`DEL waiting_room:queue:{sessionId}`) và đẩy sự kiện `SOLD_OUT` qua SSE cho tất cả.
- **Kết quả:** người mua biết ngay đã hết vé, không phải chờ vô ích.

**3.4. Bật và tắt phòng chờ**

- **Khi nào xảy ra:** SigNoz phát hiện một trong bốn nhóm chỉ số vượt ngưỡng (RPS ≥ 500 trong 15 giây; p95 ≥ 500 ms hoặc p99 ≥ 1.000 ms; lỗi 5xx > 10% trong 30 giây; CPU ≥ 80%, heap ≥ 85% hoặc connection pool ≥ 90%), hoặc admin/BTC bật thủ công.
- **Cách xử lý:**
  - **Bật:** SigNoz gửi webhook `status=firing`, Gateway xác thực secret rồi ghi `waiting_room:enabled:{sessionId} = true`.
  - **Tắt:** khi các chỉ số an toàn liên tục 600 giây, SigNoz gửi `status=resolved`. Gateway không tắt ngay mà chuyển sang chế độ xả dần, và chỉ đặt cờ về `false` khi hàng đợi rỗng (`ZCARD == 0`).
  - **Thủ công:** lệnh qua `POST /api/v1/admin/waiting-room/sessions/{sessionId}/toggle` có quyền cao nhất, ghi đè quyết định tự động cho đến khi chuyển lại chế độ `AUTO`.
- **Kết quả:** tránh hiện tượng toàn bộ người chờ ùa vào cùng lúc sau khi tắt phòng chờ.

### Nhóm B: Giữ chỗ (Pha 1)

**3.5. Thẻ thông hành không hợp lệ hoặc hết hạn**

- **Khi nào xảy ra:** sự kiện có phòng chờ, nhưng `passId` không tồn tại hoặc đã quá 5 phút.
- **Cách xử lý:** Gateway tra `waiting_room:pass:{passId}` trên Redis, không thấy thì trả `403 QUEUE_PASS_INVALID`.
- **Kết quả:** người mua phải quay lại xếp hàng. Request không đi tới Booking Service.

**3.6. Vượt giới hạn vé mỗi tài khoản**

- **Khi nào xảy ra:** số vé đã mua, đang chờ thanh toán và đang giữ, cộng với số vé đang xin, vượt `maxTicketsPerAccount` (mặc định 2–4 vé).
- **Cách xử lý:** Booking trả `400 TICKET_LIMIT_EXCEEDED` trước khi chạm vào Redis.
- **Kết quả:** chặn đầu cơ, gom vé. Người mua phải giảm số lượng.

**3.7. Để lại ghế trống đơn lẻ**

- **Khi nào xảy ra:** với vé có chọn chỗ, lựa chọn của người mua để lại đúng một ghế trống kẹp giữa.
- **Cách xử lý:** Booking trả `400 ORPHAN_SEAT_DETECTED`.
- **Kết quả:** người mua chọn lại để không làm lãng phí ghế.

**3.8. Ghế vừa bị người khác giữ hoặc hết vé GA**

- **Khi nào xảy ra:** hai người cùng chọn một ghế, hoặc tồn kho GA không đủ số lượng.
- **Cách xử lý:** Lua script chạy nguyên tử nên chỉ một người khóa được. Người còn lại nhận `409 SEAT_UNAVAILABLE`. `passId` không bị hủy.
- **Kết quả:** không bao giờ bán trùng ghế. Người mua chọn lại ghế khác ngay, không phải xếp hàng lại, miễn là `passId` còn hạn.

### Nhóm C: Tạo đơn (Pha 2)

**3.9. Phiên giữ chỗ đã hết hạn**

- **Khi nào xảy ra:** người mua bấm xác nhận sau khi đã quá 10 phút giữ chỗ.
- **Cách xử lý:** `booking:{bookingId}` đã tự hết hạn trên Redis, Booking trả `400 BOOKING_EXPIRED`.
- **Kết quả:** không có đơn nào được tạo. Người mua phải chọn lại vé.

**3.10. Mã giảm giá không dùng được**

- **Khi nào xảy ra:** mã hết hạn, hết lượt (`used_count >= max_usage`), đơn chưa đạt `min_order_amount`, hoặc tài khoản đã từng dùng mã này.
- **Cách xử lý:** Booking trả `400 VOUCHER_INVALID` khi mã không hợp lệ hoặc hết lượt, và `400 VOUCHER_USER_LIMIT_EXCEEDED` khi tài khoản đã dùng mã.
- **Kết quả:** đơn chưa được tạo. Phiên giữ chỗ vẫn còn nên người mua có thể bỏ mã hoặc nhập mã khác.

### Nhóm D: Thanh toán

**3.11. IPN có chữ ký giả mạo**

- **Khi nào xảy ra:** có request gọi vào webhook nhưng chữ ký HMAC-SHA256 sai.
- **Cách xử lý:** Payment vẫn lưu payload vào `payment_webhooks` (đánh dấu `signature_valid`) để truy vết, nhưng trả `400 Invalid Signature` và không đổi trạng thái giao dịch.
- **Kết quả:** không thể giả mạo thông báo thanh toán để lấy vé.

**3.12. MoMo gửi IPN nhiều lần**

- **Khi nào xảy ra:** MoMo gửi lặp lại cùng một kết quả.
- **Cách xử lý:** câu lệnh `UPDATE ... WHERE status = PENDING` chỉ thành công ở lần đầu. Những lần sau không cập nhật được dòng nào nên không phát thêm sự kiện Kafka. Payment vẫn trả `204` để MoMo ngừng gửi.
- **Kết quả:** mỗi giao dịch chỉ phát hành vé một lần (NFR05).

**3.13. Người mua quay về trang Tickeasy trước khi IPN tới**

- **Khi nào xảy ra:** MoMo chuyển trình duyệt về `returnUrl` sớm hơn webhook.
- **Cách xử lý:** Web App chỉ hỏi trạng thái đơn (`GET /api/v1/orders/{orderId}/status`) và hiển thị `PENDING_PAYMENT` hoặc `PAID`. Đường chuyển hướng không bao giờ được dùng để xác nhận thanh toán.
- **Kết quả:** giao diện cập nhật khi IPN được xử lý xong. Không có lỗ hổng sửa URL để giả kết quả.

### Nhóm E: Nhả chỗ

**3.14. Người mua tự hủy giữ chỗ ở Pha 1**

- **Khi nào xảy ra:** người mua bấm chọn lại ghế hoặc hủy giữ chỗ khi chưa tạo đơn.
- **Cách xử lý:** Web App gọi `DELETE /api/v1/bookings/{bookingId}`, Booking chạy Lua script xóa `seat_lock` và hoàn lại tồn kho GA.
- **Kết quả:** ghế trống trở lại ngay cho người khác.

**3.15. Người mua bỏ ngang ở Pha 1**

- **Khi nào xảy ra:** đóng trình duyệt hoặc bỏ quên khi đang giữ chỗ.
- **Cách xử lý:** không cần xử lý gì: sau 600 giây các key `seat_lock` và `booking:{bookingId}` tự hết hạn.
- **Kết quả:** ghế tự được nhả, PostgreSQL không có đơn rác.

**3.16. Thanh toán thất bại hoặc bị hủy trên MoMo**

- **Khi nào xảy ra:** người mua hủy giao dịch, không đủ số dư, hoặc MoMo báo lỗi (`resultCode != 0`).
- **Cách xử lý:**
  1. Payment chuyển giao dịch sang `FAILED` hoặc `CANCELLED` và phát `PAYMENT_FAILED`.
  2. Booking chuyển order và các item sang `CANCELLED` (chỉ khi order còn `PENDING_PAYMENT`).
  3. Booking chạy Lua script nhả chỗ: xóa `seat_lock`, cộng lại `inventory_ga`, xóa `booking:{bookingId}`.
- **Kết quả:** đơn bị hủy, ghế được mở bán lại. Người mua thấy thông báo giao dịch không thành công.

**3.17. Hết thời gian giữ chỗ khi đã có đơn**

- **Khi nào xảy ra:** đơn `PENDING_PAYMENT` đã quá `expires_at` mà chưa có kết quả thanh toán.
- **Cách xử lý:**
  1. Hệ thống không nhả ngay khi đồng hồ về 0 mà cho thêm 2–3 phút ân hạn, để kịp nhận các giao dịch quét mã ở những giây cuối.
  2. Worker nền định kỳ tìm các đơn quá hạn và gọi gRPC `CheckPaymentStatus` sang Payment để chắc chắn không có giao dịch thành công.
  3. Khi xác nhận chưa thanh toán, worker hủy đơn và nhả chỗ như trường hợp 3.16.
- **Kết quả:** hạn chế tối đa việc hủy nhầm đơn mà người mua vừa thanh toán.

### Nhóm F: Kết quả thanh toán về trễ

**3.18. IPN thành công tới sau khi đơn đã bị hủy**

- **Khi nào xảy ra:** người mua thanh toán sát giờ hết hạn hoặc IPN bị trễ mạng. Khi IPN tới, đơn đã `CANCELLED` và ghế đã có người khác giữ hoặc mua.
- **Cách xử lý:**
  1. Payment vẫn xác thực chữ ký, ghi giao dịch `SUCCESS` và phát `PAYMENT_SUCCEEDED`.
  2. Booking thấy order đã `CANCELLED`, kiểm tra Redis và thấy ghế cũ hoặc tồn kho GA đã mất.
  3. Booking chuyển order sang `REFUNDED` và phát `ORDER_AUTO_REFUND_REQUESTED` với lý do `LATE_PAYMENT_SEAT_UNAVAILABLE`.
  4. Payment tạo bản ghi `refunds`, gọi API hoàn tiền của MoMo, ghi `SUCCESS` rồi phát `PAYMENT_REFUNDED`.
  5. Notification gửi email, SMS giải thích. Web App hiển thị lời xin lỗi kèm xác nhận đã hoàn 100%.
- **Kết quả:** người mua nhận lại 100% tiền. Tickeasy tự chịu toàn bộ phí cổng thanh toán (phí thu và phí hoàn). Giao dịch không tính doanh thu, không thu phí nền tảng và không tạo công nợ cho BTC.
- **Lưu ý:** tài liệu thiết kế chỉ mô tả nhánh ghế đã mất. Chưa có mô tả cho trường hợp ghế cũ vẫn còn trống tại thời điểm IPN về trễ.

---

## 4. Đối chiếu với code

> Đối chiếu ngày 18/12/2026 trên nhánh `main` (commit `5b2f079`). Mục này chỉ ghi những chỗ code khác thiết kế. Các bước không được nhắc tới đã khớp với nội dung ở trên.

**4.1. Chưa triển khai hoặc chưa nối xong**

| Vấn đề                                              | Chi tiết                                                                                                                                                                                                                                                                                                                                                           | Hệ quả                                                                                                     |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Hoàn tiền tự động do thanh toán trễ chưa chạy | Booking ghi outbox `ORDER_AUTO_REFUND_REQUESTED` (`OrderPaymentServiceImpl.requestAutoRefund`) nhưng không service nào nhận sự kiện này. Payment chỉ nhận `ORDER_REFUND_REQUESTED` (`OrderRefundEventsConsumer`), còn Analytics bỏ qua nó. Không service nào phát `PAYMENT_REFUNDED`, dù Notification đã có handler cho sự kiện này | Trường hợp 3.18: người mua đã bị trừ tiền nhưng không được hoàn và không nhận thông báo |
| Hạn ngạch xả hàng N chưa co giãn                 | N cố định 100 người mỗi 5 giây (`WaitingRoomProperties`: `admission-batch-size`, `admission-interval`), không điều chỉnh theo p95                                                                                                                                                                                                                  | Trường hợp 3.1: tốc độ xả không tự giảm khi Booking chậm                                          |
| Thông báo sau khi phát hành vé chưa đủ         | Notification gửi email và thông báo trong ứng dụng. Chưa có vé PDF. SMS mới chỉ ghi log (`LoggingSmsSender`)                                                                                                                                                                                                                                           | Bước 8 của luồng chính chỉ có email                                                                   |

**4.2. Khác thiết kế nhưng vẫn xử lý được**

| Điểm                                  | Thiết kế                                                                | Code hiện tại                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cổng thanh toán                       | MoMo, webhook `/payments/webhook/momo`                                  | ZaloPay (`ZaloPayPaymentProvider`) và provider giả lập dùng khi dev (`FakePaymentProvider`). Webhook `POST /api/v1/payments/webhook/zalopay`. ZaloPay chỉ gọi lại khi thành công nên `ZaloPayReconcileWorker` chủ động hỏi trạng thái các giao dịch `PENDING`                                                                                                                                                                                              |
| API phòng chờ                         | `POST /waiting-room/join`, SSE `/waiting-room/events`                 | `POST /api/v1/waiting-room-entries`, SSE `GET /api/v1/waiting-room-entries/{entryId}/events`. Mỗi tài khoản chỉ có một lượt chờ cho mỗi suất. Trạng thái lượt chờ: `WAITING`, `ADMITTED`, `SOLD_OUT`, `EXPIRED`                                                                                                                                                                                                                                            |
| Bật và tắt phòng chờ               | Ghi cờ `waiting_room:enabled`                                          | Gateway lưu từng cảnh báo SigNoz theo thời điểm firing. Cảnh báo đã resolved vẫn được tính thêm 10 phút (`alert-recovery-hold`). Cảnh báo không được làm mới sau 6 giờ thì bị bỏ qua. Ở chế độ `AUTO`, phòng chờ vẫn bật khi hàng đợi còn người                                                                                                                                                                                        |
| Bật thủ công                         | BTC hoặc admin                                                           | Chỉ `PLATFORM_ADMIN`, qua `POST /api/v1/admin/waiting-room/sessions/{sessionId}/toggle` với chế độ `ON`, `OFF` hoặc `AUTO`                                                                                                                                                                                                                                                                                                                                             |
| Kiểm tra thẻ thông hành             | Chỉ khi giữ chỗ, lỗi `QUEUE_PASS_INVALID`                           | `WaitingRoomAdmissionFilter` kiểm tra cả `GET /api/v1/event-sessions/{sessionId}/booking-context` lẫn `POST /api/v1/reservations`, lỗi `403 GATEWAY_ADMISSION_REQUIRED`. Redis lỗi thì trả `503`, không cho đi qua. Gateway (không phải Booking) hủy `passId` khi Booking trả `201`                                                                                                                                                                         |
| Giữ chỗ                               | `POST /api/v1/bookings`, lấy chính sách qua gRPC `GetEventPolicy`  | `POST /api/v1/reservations`, trả về `reservationId`. Chính sách đọc từ read model Catalog lưu trong database Booking và cache Redis                                                                                                                                                                                                                                                                                                                                       |
| Quy tắc giữ chỗ bổ sung             | —                                                                        | Mỗi tài khoản chỉ có một phiên giữ chỗ cho mỗi sự kiện (`409 BOOKING_RESERVATION_ALREADY_ACTIVE`). Có giới hạn số vé mỗi hạng trong một đơn và kiểm tra khung giờ bán. Quy tắc ghế trống đơn lẻ đọc trạng thái ghế không khóa nên chỉ mang tính hướng dẫn; việc chống bán trùng do Lua script đảm nhận                                                                                                                           |
| Mã lỗi giữ chỗ                      | `TICKET_LIMIT_EXCEEDED`, `ORPHAN_SEAT_DETECTED`, `SEAT_UNAVAILABLE` | `400 BOOKING_TICKET_LIMIT_EXCEEDED`, `400 BOOKING_ORPHAN_SEAT`, `409 BOOKING_SEAT_UNAVAILABLE` (ghế), `409 BOOKING_TICKETS_SOLD_OUT` (GA), `503 BOOKING_INVENTORY_UNAVAILABLE` (tồn kho trên Redis chưa sẵn sàng)                                                                                                                                                                                                                                                      |
| Tạo đơn                              | Một request gửi kèm thông tin người nhận và voucher               | Người nhận và voucher được gắn trước vào phiên giữ chỗ (`PUT /api/v1/reservations/{id}/recipient`, `PUT /api/v1/reservations/{id}/voucher`). `POST /api/v1/orders` nhận `reservationId` và `expectedPayableAmount`; số tiền đổi thì trả `409 BOOKING_PRICE_CHANGED`. Hết hạn giữ chỗ trả `409 BOOKING_RESERVATION_EXPIRED`. Lỗi voucher dùng nhóm mã `BOOKING_VOUCHER_*`. Chưa hỗ trợ đơn 0đ (`BOOKING_FREE_ORDER_UNSUPPORTED`) |
| Tạo phiên thanh toán                 | Web App gọi Payment                                                      | `POST /api/v1/orders/{orderId}/payment-sessions` ở Booking, kèm `Idempotency-Key`. Booking gọi Payment qua gRPC. Payment còn kiểm tra số tiền trong callback khớp với giao dịch                                                                                                                                                                                                                                                                                          |
| Ân hạn khi hết giờ                  | 2–3 phút                                                                | 3 phút ân hạn cộng 2 phút biên giữ khóa (`OrderProperties`). Worker chạy mỗi 15 giây. `PAYMENT_FAILED` chỉ hủy đơn khi Payment xác nhận không còn giao dịch nào có thể thành công                                                                                                                                                                                                                                                                         |
| Thanh toán trễ, ghế vẫn còn trống | Chưa mô tả                                                             | Đơn được khôi phục `PAID` và phát hành vé như bình thường (`OrderPaymentServiceImpl.handlePaymentSucceeded`)                                                                                                                                                                                                                                                                                                                                                        |
| Thanh toán trễ, ghế đã mất        | Order chuyển `REFUNDED`                                                | Order giữ `CANCELLED`, sau đó phát `ORDER_AUTO_REFUND_REQUESTED` (chưa có service nhận, xem 4.1)                                                                                                                                                                                                                                                                                                                                                                            |
