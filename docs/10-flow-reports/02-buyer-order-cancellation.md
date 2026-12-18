# Báo cáo luồng người mua hủy order

> Diễn giải cách người mua hủy một đơn đã thanh toán, cách hệ thống tính số tiền được hoàn và cách xử lý khi việc hoàn tiền gặp sự cố. Nguồn thiết kế: [buyer-order-cancellation-flow.md](../03-architecture/buyer-order-cancellation-flow.md).

---

## 1. Tổng quan

**1.1. Mục tiêu**

Cho người mua chủ động hủy đơn và nhận lại tiền theo đúng chính sách hoàn tiền đã chấp nhận lúc mua. Việc hủy phải an toàn khi mạng chập chờn, khi bấm lặp nhiều lần hoặc khi ban tổ chức đang hoàn tiền cùng lúc.

**1.2. Quy tắc nền**

- **Hủy toàn bộ đơn:** không hỗ trợ hủy từng vé. Khi hủy xong, tất cả vé của đơn chuyển sang `VOIDED`.
- **Mỗi đơn tối đa một lần hủy:** mỗi order có tối đa một bản ghi `order_cancellations`. Thử lại luôn tiếp tục trên bản ghi cũ, không tạo bản ghi mới.
- **Dùng chính sách đã chụp lại lúc mua:** Booking dùng `refund_policy_snapshot` và `session_start_at` lưu trên order, không đọc chính sách hiện tại từ Catalog.
- **Hai trục trạng thái độc lập:** `order_status` cho biết đơn còn hiệu lực hay đã hủy. `refund_status` cho biết đã hoàn được bao nhiêu tiền. Không được suy ra đơn đã hủy chỉ vì người mua đã nhận tiền hoàn.
- **Voucher không được trả lại** khi người mua chủ động hủy.

**1.3. Cách tính tiền hoàn**

```text
remaining_time  = session_start_at - requested_at
refund_amount   = payable_amount × refund_rate_bp / 10.000
retained_amount = payable_amount - refund_amount
```

`refund_rate_bp` lấy từ mức (tier) trong chính sách snapshot ứng với `remaining_time`. Số tiền làm tròn đến đồng theo `HALF_UP`.

*Ví dụ minh họa:* đơn trả 1.000.000đ và tier hiện hành hoàn 70% (`refund_rate_bp = 7000`). Khi đó `refund_amount = 700.000đ` và `retained_amount = 300.000đ`.

**1.4. Thành phần tham gia**

| Thành phần | Vai trò |
|---|---|
| Web App | Hiển thị báo giá hủy, số tiền dự kiến hoàn, trạng thái |
| API Gateway | Xác thực người mua, định tuyến |
| Booking Service | Sở hữu order, cancellation, tính tiền hoàn, quyết định trạng thái |
| Ticketing Service | Kiểm tra vé chưa check-in, khóa tạm và vô hiệu hóa vé |
| Payment Service | Tạo lệnh hoàn idempotent, gọi cổng thanh toán, truy vấn và thử lại |
| Analytics Service | Ghi số liệu tài chính phục vụ quyết toán |
| Notification Service | Báo kết quả cho người mua |

---

## 2. Luồng chính

Luồng chính: đơn đã `PAID`, chưa vé nào check-in, chính sách cho hoàn một phần tiền và cổng thanh toán hoàn thành công ngay.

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
    participant BK as Booking Service
    participant TK as Ticketing Service
    participant PM as Payment Service
    participant Provider as Cổng thanh toán
    participant KF as Kafka
    participant AN as Analytics Service
    participant NT as Notification Service

    Buyer->>Web: Xem báo giá hủy
    Web->>BK: GET cancellation-quote
    BK-->>Web: Tier, tỷ lệ hoàn, tiền dự kiến hoàn và phần giữ lại
    Buyer->>Web: Xác nhận hủy toàn bộ đơn
    Web->>BK: POST cancellations kèm Idempotency-Key
    BK->>BK: Khóa order, kiểm tra PAID, tính lại tiền hoàn từ snapshot
    BK->>BK: Tạo cancellation PENDING
    BK->>TK: Chuẩn bị hủy toàn bộ vé của đơn
    TK-->>BK: Vé chuyển CANCELLATION_PENDING
    BK->>BK: order_status CANCELLATION_PENDING, refund_status PENDING
    BK->>PM: Tạo refund theo cancellation_id
    PM->>Provider: Hoàn một phần trên giao dịch gốc
    Provider-->>PM: Thành công
    PM-)KF: REFUND_SUCCEEDED
    KF-)BK: REFUND_SUCCEEDED
    BK->>BK: Cancellation COMPLETED, order CANCELLED, tính lại refund_status
    BK-)KF: ORDER_CANCELLED qua outbox
    BK-->>Web: 200 COMPLETED
    par Vô hiệu hóa vé
        KF-)TK: ORDER_CANCELLED
        TK->>TK: Vé CANCELLATION_PENDING thành VOIDED
    and Ghi sổ tài chính
        KF-)AN: ORDER_CANCELLED
        AN->>AN: Ghi financial fact ORDER_CANCELLED
    and Thông báo
        KF-)NT: ORDER_CANCELLED
        NT-->>Buyer: Số tiền đã hoàn và thời gian dự kiến nhận
    end
```

**Diễn giải từng bước**

1. **Xem báo giá.** `GET /api/v1/orders/{orderId}/cancellation-quote` trả về khả năng hủy, tier, tỷ lệ, tiền dự kiến hoàn và phần bị giữ lại. Kết quả này chỉ để hiển thị.
2. **Gửi yêu cầu hủy.** `POST /api/v1/orders/{orderId}/cancellations` kèm header `Idempotency-Key`. Server luôn tính lại báo giá tại thời điểm xử lý, không dùng số liệu Web App gửi lên.
3. **Khóa và kiểm tra.** Booking khóa order để không flow nào khác thay đổi đồng thời. Booking kiểm tra người gửi là chủ đơn và đơn đang `PAID`, chọn tier theo thời gian còn lại, sau đó tạo cancellation `PENDING`.
4. **Khóa vé.** Ticketing kiểm tra không vé nào đã check-in và chuyển toàn bộ vé sang `CANCELLATION_PENDING`. Vé ở trạng thái này không thể dùng để vào cổng.
5. **Chuyển trạng thái đơn.** `order_status` thành `CANCELLATION_PENDING`, `refund_status` thành `PENDING`.
6. **Hoàn tiền.** Payment tạo lệnh hoàn idempotent theo `cancellation_id` và gọi cổng thanh toán hoàn một phần trên giao dịch gốc.
7. **Chốt hủy.** Khi nhận `REFUND_SUCCEEDED`, Booking chuyển cancellation sang `COMPLETED` và order sang `CANCELLED`. `refund_status` được tính lại từ tổng tiền hoàn thành công: thành `PARTIALLY_REFUNDED` khi tổng nhỏ hơn `payable_amount`, hoặc `FULLY_REFUNDED` khi bằng. Thay đổi trạng thái và outbox `ORDER_CANCELLED` được ghi trong cùng transaction.
8. **Hậu xử lý song song.** Ticketing chuyển vé sang `VOIDED`. Analytics ghi số liệu `ORDER_CANCELLED` và loại phần trợ giá của nền tảng khỏi quyết toán. Notification báo cho người mua.

Booking không giữ transaction database trong lúc gọi Ticketing, Payment hay cổng thanh toán. Mỗi bước dựa trên `cancellation_id` và `idempotency_key` để tiếp tục an toàn nếu bị gián đoạn.

---

## 3. Các trường hợp riêng

**3.1. Có vé đã check-in hoặc đơn không đủ điều kiện hủy**

- **Khi nào xảy ra:** một vé trong đơn đã `CHECKED_IN`, hoặc đơn không còn đủ điều kiện hủy theo chính sách snapshot.
- **Cách xử lý:** Ticketing từ chối chuẩn bị hủy khi có vé đã check-in. Booking chuyển cancellation sang `REJECTED` và trả `422` kèm mã lỗi nghiệp vụ.
- **Kết quả:** order giữ nguyên `PAID`, vé vẫn dùng được bình thường.

**3.2. Chính sách hoàn 0%**

- **Khi nào xảy ra:** thời điểm hủy rơi vào tier có `refund_rate_bp = 0`.
- **Cách xử lý:** Booking không gọi Payment. Booking vẫn tạo cancellation để lưu vết, chuyển ngay sang `COMPLETED`, order thành `CANCELLED`, rồi ghi outbox `ORDER_CANCELLED`.
- **Kết quả:** đơn bị hủy, vé bị vô hiệu hóa, `refund_status` giữ `NONE`. Người mua không nhận tiền nhưng ghế được giải phóng khỏi đơn.

**3.3. Cổng thanh toán chậm hoặc chưa trả kết quả**

- **Khi nào xảy ra:** cổng thanh toán timeout hoặc báo lệnh hoàn đang xử lý.
- **Cách xử lý:**
  - Payment báo refund `PENDING`. Booking chuyển cancellation sang `PROCESSING` và trả `202 CANCELLATION_PENDING` cho người mua.
  - Payment tiếp tục chạy nền: phát `REFUND_STATUS_UNKNOWN` kèm lịch truy vấn (`next_query_at`) khi chưa rõ kết quả, hoặc `REFUND_RETRY_SCHEDULED` kèm lịch thử lại (`next_retry_at`) khi biết chắc chưa thành công.
  - Khi có kết quả cuối, luồng tiếp tục như bước 7 của luồng chính.
- **Kết quả:** người mua theo dõi qua `GET /api/v1/orders/{orderId}/cancellation`. Các lần thử lại đều dùng lại cùng một lệnh hoàn, không hoàn trùng tiền.

**3.4. Hoàn tiền thất bại không thể thử lại**

- **Khi nào xảy ra:** cổng thanh toán báo lỗi vĩnh viễn hoặc đã hết số lần thử.
- **Cách xử lý:** Payment phát `REFUND_FAILED`. Booking chuyển cancellation sang `FAILED`, `order_status` giữ `CANCELLATION_PENDING`, `refund_status` giữ `PENDING`, và hệ thống phát cảnh báo kỹ thuật qua metric, log.
- **Kết quả:** đơn và vé tiếp tục bị khóa, không thể check-in hay hủy lần nữa. Luồng không có bước admin tự đánh dấu hoàn tất. Hoàn tiền thủ công ngoài cổng thanh toán chưa thuộc phạm vi phiên bản hiện tại. Nếu về sau BTC hoàn tiền bắt buộc cho suất này, lệnh hoàn của BTC sẽ tiếp quản (xem 3.7).

**3.5. Người mua bấm hủy nhiều lần hoặc gửi lại sau timeout**

- **Khi nào xảy ra:** bấm đúp, mạng chập chờn khiến Web App gửi lại.
- **Cách xử lý:** `order_cancellations.order_id` và `idempotency_key` đều là khóa duy nhất. Request lặp trả về cancellation đang có. Payment cũng tạo lệnh hoàn idempotent theo `cancellation_id`.
- **Kết quả:** chỉ có một lần hủy và một lệnh hoàn cho mỗi đơn.

**3.6. Đơn không còn ở trạng thái PAID**

- **Khi nào xảy ra:** đơn đang `CANCELLATION_PENDING`, đã `CANCELLED`, hoặc đã bị refund batch của BTC đưa ra khỏi `PAID`.
- **Cách xử lý:** Booking từ chối tạo cancellation mới. Nếu Ticketing đã vô hiệu hóa vé do BTC hủy suất, yêu cầu chuẩn bị hủy của người mua nhận phản hồi rằng đơn đang thuộc diện hoàn tiền bắt buộc.
- **Kết quả:** không phát sinh lệnh hoàn song song với BTC.

**3.7. Người mua hủy cùng lúc với ban tổ chức hoàn tiền**

- **Khi nào xảy ra:** BTC đã được duyệt hoàn tiền cho suất diễn (xem [03-organizer-refund-request.md](03-organizer-refund-request.md)) trong khi người mua cũng đang hủy đơn.
- **Cách xử lý:** Booking khóa order trước khi bắt đầu một trong hai flow. Flow nào lấy được khóa trước sẽ quyết định trước, flow sau đọc lại trạng thái mới:

| Tình trạng lệnh hoàn của người mua | Cách refund batch của BTC xử lý |
|---|---|
| Đang `PENDING` | Chờ kết quả, không tạo lệnh hoàn song song |
| Đã `SUCCESS` | Chỉ hoàn phần còn thiếu để tổng hoàn bằng `payable_amount` |
| Đã `FAILED` | Payment chuyển lệnh này sang `SUPERSEDED` trong cùng transaction tạo lệnh hoàn của BTC; cancellation của người mua cũng thành `SUPERSEDED` và không còn được thử lại riêng |
| BTC đã chuyển đơn khỏi `PAID` trước | Yêu cầu hủy của người mua đến sau bị từ chối |

- **Kết quả:** Payment là lớp bảo vệ cuối cùng. Payment khóa giao dịch thanh toán và bảo đảm tổng các lệnh hoàn `PENDING` hoặc `SUCCESS` không vượt số tiền đã thu.

**3.8. BTC hủy suất sau khi người mua đã hủy xong**

- **Khi nào xảy ra:** người mua đã hủy và nhận lại 70%, sau đó BTC hủy suất diễn.
- **Cách xử lý:** refund batch của BTC không loại đơn này. Batch tính tổng đã hoàn thành công và hoàn bổ sung phần còn thiếu (30% trong ví dụ). `order_status` giữ `CANCELLED`, `refund_status` chuyển từ `PARTIALLY_REFUNDED` lên `FULLY_REFUNDED`.
- **Kết quả:** người mua cuối cùng nhận đủ 100% số tiền đã trả.

**3.9. Sự kiện Kafka bị gửi trùng hoặc lỗi**

- **Khi nào xảy ra:** consumer nhận lại cùng một message, hoặc message sai schema, sai phiên bản.
- **Cách xử lý:** consumer chống trùng theo `event_id`. Message lỗi đi qua retry topic rồi tới DLQ, giữ nguyên `event_id`. Lỗi nghiệp vụ hoàn tiền không được đẩy vào DLQ mà phải ghi thành trạng thái trong database.
- **Kết quả:** mỗi sự kiện chỉ có tác dụng một lần, Analytics không ghi trùng số liệu tài chính. Analytics chỉ dùng `ORDER_CANCELLED` từ Booking, không dùng `REFUND_SUCCEEDED` của Payment.

---

## 4. Tóm tắt trạng thái

| Trạng thái cancellation | Ý nghĩa |
|---|---|
| `PENDING` | Vừa tạo, đang phối hợp với Ticketing |
| `PROCESSING` | Payment đang xử lý hoặc chờ cổng thanh toán |
| `COMPLETED` | Đơn đã hủy và số tiền đã được chốt |
| `REJECTED` | Không đủ điều kiện, đơn vẫn `PAID` |
| `FAILED` | Chưa thể hoàn tiền sau khi đã truy vấn và thử lại, đơn và vé tiếp tục bị khóa |
| `SUPERSEDED` | Lệnh hoàn thất bại đã được lệnh hoàn bắt buộc của BTC tiếp quản |

| `refund_status` của order | Ý nghĩa |
|---|---|
| `NONE` | Chưa có tiền hoàn, gồm cả trường hợp hủy với tỷ lệ 0% |
| `PENDING` | Còn lệnh hoàn chưa có kết quả cuối |
| `PARTIALLY_REFUNDED` | Đã hoàn một phần `payable_amount` |
| `FULLY_REFUNDED` | Đã hoàn đủ `payable_amount` |

---

## 5. Đối chiếu với code

> Đối chiếu ngày 18/12/2026 trên nhánh `main` (commit `5b2f079`). Mục này chỉ ghi những chỗ code khác thiết kế. Các bước không được nhắc tới đã khớp với nội dung ở trên.

**5.1. Chưa triển khai hoặc chưa nối xong**

Trong phạm vi đã kiểm tra, không thấy bước nào của luồng này bị thiếu. Đã kiểm tra `OrderCancellationServiceImpl`, phần xử lý kết quả hoàn tiền trong `RefundBatchServiceImpl` và `PaymentRefundServiceImpl`.

**5.2. Khác thiết kế nhưng vẫn xử lý được**

| Điểm | Thiết kế | Code hiện tại |
|---|---|---|
| Gửi lệnh hoàn tiền | Booking gọi Payment trong request, có thể trả `200 COMPLETED` ngay | Booking ghi outbox `ORDER_REFUND_REQUESTED` (`OutboxPaymentRefundAdapter`), Payment xử lý bất đồng bộ. Khi có tiền phải hoàn, API luôn trả `202` với cancellation `PROCESSING`. Chỉ trường hợp hoàn 0% mới trả `200` |
| Kiểm tra trước khi hoàn | Payment là lớp bảo vệ cuối | Ngoài Payment, Booking còn đọc tổng tiền đã hoàn hoặc đang hoàn trên giao dịch. Nếu cộng thêm sẽ vượt `payable_amount` thì cancellation bị `REJECTED` với lý do `REFUND_LIMIT_EXCEEDED` |
| Mã lỗi | `422` kèm mã nghiệp vụ | `422 BOOKING_CANCELLATION_REJECTED` kèm lý do: `TICKET_CHECKED_IN`, `CANCELLATION_IN_PROGRESS`, `ORDER_ALREADY_CANCELLED`, `ORDER_NOT_PAID`, `REFUND_LIMIT_EXCEEDED`, hoặc lý do lấy từ chính sách. Thêm `409 BOOKING_CANCELLATION_EXISTS` khi đơn đã có cancellation với khóa khác, và `503 BOOKING_TICKETING_UNAVAILABLE` khi Ticketing không phản hồi |
| Đơn đang thuộc refund batch | Phân xử khi worker gặp đơn | Đơn có refund batch item chưa `SUCCEEDED` bị từ chối ngay với lý do `CANCELLATION_IN_PROGRESS` |
| Bị từ chối sau khi đã khóa vé | Chưa mô tả | Nếu Ticketing đã khóa vé nhưng bước kiểm tra lại trong Booking từ chối, Booking gọi Ticketing mở khóa vé (`safeRevertTicketing`) |
