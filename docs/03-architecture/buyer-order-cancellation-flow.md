# Luồng người mua hủy order

> Tài liệu mô tả cách Booking Service kiểm tra chính sách hủy toàn bộ order, phối hợp Ticketing và Payment, ghi nhận kết quả tài chính và xử lý timeout hoặc retry.

---

## 1. Phạm vi và nguyên tắc

**1.1. Đơn vị hủy**

Người mua chỉ được hủy toàn bộ order. Không hỗ trợ hủy riêng từng vé hoặc một phần số lượng. Khi cancellation hoàn tất, toàn bộ vé của order chuyển sang `VOIDED`.

Mỗi order đã thanh toán có tối đa một `order_cancellations`. Retry tiếp tục trên cancellation và refund hiện có, không tạo bản ghi mới.

Kết quả buyer cancellation không ngăn một yêu cầu hoàn tiền bắt buộc về sau. Nếu BTC hủy suất hoặc sự kiện sau khi buyer cancellation đã hoàn tất, refund batch phải tính số tiền đã hoàn thành công và chỉ hoàn bổ sung phần còn thiếu để tổng refund của order bằng `payable_amount`.

**1.2. Snapshot chính sách**

Booking Service đánh giá yêu cầu bằng `refund_policy_snapshot` và `session_start_at` đã lưu trên order. Service không truy vấn chính sách hiện tại từ Catalog khi xử lý hủy, nhằm giữ đúng điều kiện người mua đã chấp nhận lúc mua.

```text
remaining_time = session_start_at - requested_at
refund_amount = payable_amount × refund_rate_bp / 10.000
retained_amount = payable_amount - refund_amount
```

Số tiền được làm tròn đến đơn vị đồng theo `HALF_UP`. Nếu `refund_rate_bp` bằng 0, flow không gọi Payment Service nhưng vẫn tạo cancellation để audit.

**1.3. Ranh giới đồng bộ và bất đồng bộ**

Kiểm tra chủ sở hữu, trạng thái order, chính sách, thời gian và việc vé chưa check-in được thực hiện trong request ban đầu. Refund provider có thể hoàn tất ngay, nhưng khi provider timeout hoặc trả pending thì API trả trạng thái `CANCELLATION_PENDING` và Payment Service tiếp tục query hoặc retry.

**1.4. Cạnh tranh với hoàn tiền bắt buộc của BTC**

Buyer cancellation và refund bắt buộc của BTC có thể cùng tác động lên một order. Booking Service phải khóa order trước khi bắt đầu một trong hai flow để chỉ một flow được quyết định trạng thái trước:

- Nếu buyer cancellation đã có refund `PENDING`, refund batch của BTC phải chờ kết quả, không tạo refund song song;
- Nếu buyer refund `SUCCESS`, refund batch chỉ hoàn phần còn thiếu để tổng refund thành công bằng `payable_amount`;
- Nếu buyer refund `FAILED`, Payment Service có thể chuyển refund này sang `SUPERSEDED` khi refund của BTC tiếp quản;
- Nếu refund batch của BTC đã chuyển order khỏi `PAID`, request buyer đến sau không được tạo cancellation mới.

Booking Service có thể tính số tiền còn thiếu để điều phối, nhưng Payment Service là lớp bảo vệ cuối cùng. Khi tạo hoặc retry refund, Payment Service phải khóa payment transaction và bảo đảm tổng các refund `PENDING` hoặc `SUCCESS` không vượt quá số tiền đã thanh toán.

**1.5. Tách trạng thái order và refund**

Booking Service quản lý hai trục trạng thái độc lập. `order_status` phản ánh vòng đời nghiệp vụ của order, còn `refund_status` phản ánh kết quả hoàn tiền tích lũy trên order. Không được suy ra order đã bị hủy chỉ từ việc người mua đã nhận tiền hoàn.

- Buyer cancellation chuyển `order_status` qua `CANCELLATION_PENDING` rồi `CANCELLED`;
- Nếu có tiền phải hoàn, `refund_status` chuyển từ `NONE` sang `PENDING`, sau đó thành `PARTIALLY_REFUNDED` hoặc `FULLY_REFUNDED` theo tổng refund `SUCCESS` so với `payable_amount`;
- Nếu `refund_rate_bp` bằng 0, order vẫn thành `CANCELLED` nhưng `refund_status` giữ `NONE`;
- `refund_status=PENDING` không phải bằng chứng order đã hủy xong; UI và read model phải đọc cả hai trục.

---

## 2. Trách nhiệm của các thành phần

| Thành phần | Trách nhiệm |
|---|---|
| Web App | Hiển thị chính sách snapshot, số tiền dự kiến hoàn và trạng thái cancellation |
| API Gateway | Xác thực người mua và định tuyến request |
| Booking Service | Sở hữu order, cancellation, phép tính refund và trạng thái nghiệp vụ |
| Ticketing Service | Kiểm tra check-in, tạm khóa vé và vô hiệu hóa toàn bộ vé của order |
| Payment Service | Tạo refund idempotent, gọi provider, query trạng thái và retry |
| Analytics Service | Ghi financial fact cancellation và loại trợ giá nền tảng của order khỏi settlement |
| Notification Service | Thông báo yêu cầu đã tiếp nhận và kết quả cuối |

---

## 3. Luồng tiếp nhận và hoàn tiền

```mermaid
---
config:
  theme: neutral
  look: classic
---
sequenceDiagram
    autonumber
    actor Buyer as Người mua
    participant Web as Web App
    participant Gateway as API Gateway
    participant Booking as Booking Service
    participant BookingDB as Booking DB
    participant Ticketing as Ticketing Service
    participant Payment as Payment Service
    participant Provider as Cổng thanh toán
    participant Kafka as Kafka

    Buyer->>Web: Xác nhận hủy toàn bộ order
    Web->>Gateway: POST /api/v1/orders/{orderId}/cancellations
    Gateway->>Booking: buyer_account_id và idempotency_key
    Booking->>BookingDB: Khóa order và kiểm tra PAID
    Booking->>Booking: Chọn tier từ refund_policy_snapshot
    Booking->>BookingDB: Tạo cancellation PENDING
    Booking->>Ticketing: Chuẩn bị hủy toàn bộ vé theo order

    alt Có vé đã check-in hoặc không đủ điều kiện
        Ticketing-->>Booking: Từ chối
        Booking->>BookingDB: Cancellation REJECTED, order giữ PAID
        Booking-->>Gateway: 422 và mã lỗi nghiệp vụ
    else Vé hợp lệ
        Ticketing-->>Booking: Vé thành CANCELLATION_PENDING
        Booking->>BookingDB: order_status thành CANCELLATION_PENDING
        alt Tỷ lệ refund bằng 0
            Booking->>BookingDB: Cancellation COMPLETED, order_status CANCELLED, refund_status giữ NONE, ghi outbox ORDER_CANCELLED
            Booking-->>Kafka: ORDER_CANCELLED
            Booking-->>Gateway: 200 COMPLETED
        else Có tiền phải hoàn
            Booking->>BookingDB: refund_status thành PENDING
            Booking->>Payment: Tạo refund theo cancellation_id
            Payment->>Provider: Partial refund trên giao dịch gốc
            alt Provider xác nhận thành công
                Provider-->>Payment: Refund thành công
                Payment-->>Kafka: REFUND_SUCCEEDED
                Kafka-->>Booking: Kết quả refund
                Booking->>BookingDB: Cancellation COMPLETED, order_status CANCELLED, tính lại refund_status
                Booking->>BookingDB: Ghi outbox ORDER_CANCELLED
                Booking-->>Kafka: ORDER_CANCELLED
                Booking-->>Gateway: 200 COMPLETED nếu request còn mở
            else Provider timeout hoặc đang xử lý
                Payment-->>Booking: Refund PENDING
                Booking->>BookingDB: Cancellation PROCESSING
                Booking-->>Gateway: 202 CANCELLATION_PENDING
            else Lỗi không thể retry
                Payment-->>Kafka: REFUND_FAILED
                Kafka-->>Booking: Kết quả thất bại
                Booking->>BookingDB: Cancellation FAILED, order_status giữ CANCELLATION_PENDING, refund_status giữ PENDING
                Booking-->>Gateway: 202 CANCELLATION_PENDING
            end
        end
    end
```

Booking không giữ transaction database trong khi gọi Ticketing, Payment hoặc provider. Mỗi bước dùng `cancellation_id` và `idempotency_key` để tiếp tục an toàn sau timeout.

---

## 4. Hoàn tất các service hậu xử lý

```mermaid
---
config:
  theme: neutral
  look: classic
---
sequenceDiagram
    autonumber
    participant Kafka as Kafka
    participant Booking as Booking Service
    participant Ticketing as Ticketing Service
    participant Analytics as Analytics Service
    participant Notification as Notification Service
    actor Buyer as Người mua

    Booking-->>Kafka: ORDER_CANCELLED
    par Vô hiệu hóa vé
        Kafka-->>Ticketing: order_id và cancellation_id
        Ticketing->>Ticketing: CANCELLATION_PENDING thành VOIDED
    and Ghi sổ tài chính
        Kafka-->>Analytics: Snapshot order, voucher, refund và phí
        Analytics->>Analytics: Ghi ORDER_CANCELLED financial fact
    and Thông báo
        Kafka-->>Notification: Kết quả hủy order
        Notification-->>Buyer: Gửi số tiền đã hoàn và thời gian dự kiến nhận tiền
    end
```

Analytics chỉ consume `ORDER_CANCELLED` cho flow người mua hủy order. `REFUND_SUCCEEDED` của Payment được Booking dùng để chốt cancellation; không được ghi thêm một financial fact thứ hai cho cùng cancellation.

---

## 5. Trạng thái cancellation

| Trạng thái | Ý nghĩa |
|---|---|
| `PENDING` | Đã tạo và đang kiểm tra/phối hợp Ticketing |
| `PROCESSING` | Payment đang xử lý refund hoặc chờ provider |
| `COMPLETED` | Order đã hủy và kết quả tiền đã được chốt |
| `REJECTED` | Không đủ điều kiện hủy; order vẫn `PAID` |
| `FAILED` | Payment chưa thể hoàn tất refund sau cơ chế query/retry; order và vé tiếp tục bị khóa, hệ thống phát cảnh báo kỹ thuật |
| `SUPERSEDED` | Refund buyer thất bại đã được yêu cầu hoàn bắt buộc của BTC tiếp quản; cancellation không còn được retry riêng |

Flow không có bước admin phê duyệt hoặc tự đánh dấu `COMPLETED`. Mọi lần query và retry tiếp tục trên refund hiện có, trừ khi refund buyer `FAILED` đã thành `SUPERSEDED` bởi refund organizer. Cơ chế xử lý tiền thủ công ngoài provider chưa thuộc phạm vi phiên bản hiện tại.

**5.1. Trạng thái refund trên order**

| Trạng thái | Ý nghĩa |
|---|---|
| `NONE` | Chưa có refund thành công và không có refund đang xử lý; bao gồm buyer cancellation có tỷ lệ hoàn 0% |
| `PENDING` | Có refund chưa đạt kết quả cuối hoặc còn phần tiền bắt buộc phải hoàn |
| `PARTIALLY_REFUNDED` | Tổng refund `SUCCESS` lớn hơn 0 nhưng nhỏ hơn `payable_amount` |
| `FULLY_REFUNDED` | Tổng refund `SUCCESS` bằng `payable_amount` |

---

## 6. API và khả năng theo dõi

| API | Người dùng | Mục đích |
|---|---|---|
| `GET /api/v1/orders/{orderId}/cancellation-quote` | Người mua | Xem khả năng hủy, tier, tỷ lệ, tiền dự kiến hoàn và phần giữ lại; kết quả chỉ để hiển thị |
| `POST /api/v1/orders/{orderId}/cancellations` | Người mua | Tạo cancellation với `Idempotency-Key`; server phải tính lại quote tại thời điểm xử lý |
| `GET /api/v1/orders/{orderId}/cancellation` | Người mua | Xem trạng thái hiện tại, số tiền, lần cập nhật và lỗi nghiệp vụ có thể công khai |

BTC xem order đã hủy, tiền hoàn, phần giữ lại và ảnh hưởng settlement trong báo cáo sự kiện. Flow thông thường không có bước admin phê duyệt hoặc giám sát từng cancellation. Refund pending quá ngưỡng được theo dõi bằng metric, log và cảnh báo kỹ thuật; lịch sử attempt nằm tại Payment Service.

---

## 7. Hợp đồng sự kiện tối thiểu

Mọi domain event dùng chung envelope gồm `event_id`, `event_type`, `event_version`, `occurred_at`, `producer`, `correlation_id`, `causation_id` có thể null và `payload`. Bảng dưới chỉ liệt kê payload nghiệp vụ; consumer chống xử lý trùng theo `event_id` của envelope.

| Event | Producer | Consumer chính | Payload nghiệp vụ tối thiểu |
|---|---|---|---|
| `REFUND_SUCCEEDED` | Payment | Booking | `order_id`, `order_cancellation_id`, `refund_id`, tiền hoàn, phí refund và `fee_config_version` |
| `REFUND_STATUS_UNKNOWN` | Payment | Booking | `order_id`, `order_cancellation_id`, `refund_id`, `attempt_count`, `next_query_at` và thông tin provider gần nhất |
| `REFUND_RETRY_SCHEDULED` | Payment | Booking | `order_id`, `order_cancellation_id`, `refund_id`, `attempt_count`, `next_retry_at` và lỗi gần nhất |
| `REFUND_FAILED` | Payment | Booking | `order_id`, `order_cancellation_id`, `refund_id`, `attempt_count` và lỗi cuối |
| `REFUND_SUPERSEDED` | Payment | Booking | `order_id`, `order_cancellation_id`, `refund_id`, `superseded_by_refund_id`, `refund_request_id` |
| `ORDER_CANCELLED` | Booking | Ticketing, Analytics, Notification | `order_cancellation_id`, `order_id`, `order_status`, `refund_status`, `voucher_id`, snapshot tiền và policy tối giản, `refund_id`, `refunded_amount`, `total_refunded_amount`, tiền giữ lại, phí và nguyên nhân |

---

## 8. Yêu cầu tin cậy

- Booking ghi thay đổi cancellation, order và outbox `ORDER_CANCELLED` trong cùng transaction;
- Payment ghi refund và outbox kết quả trong cùng transaction;
- Consumer chống xử lý trùng theo `event_id`;
- Event lỗi schema, không hỗ trợ `event_version` hoặc liên tục làm consumer lỗi được chuyển qua retry topic rồi DLQ mà không đổi `event_id`; lỗi nghiệp vụ refund không được dùng DLQ thay cho trạng thái trong database;
- `order_cancellations.order_id` và `idempotency_key` là duy nhất;
- Ticketing chuẩn bị hủy idempotent theo `cancellation_id` và từ chối nếu có bất kỳ vé nào đã `CHECKED_IN`;
- Tổng refund thành công của payment transaction không được vượt quá số tiền đã thanh toán;
- Order `CANCELLATION_PENDING` không được check-in hoặc tạo cancellation khác;
- Refund batch của BTC không được loại vĩnh viễn order chỉ vì buyer cancellation đã `COMPLETED`; batch phải hoàn bổ sung nếu tổng refund thành công còn nhỏ hơn `payable_amount`;
- Voucher usage không được hoàn lại khi người mua chủ động hủy order.

Booking phải tính lại `refund_status` dưới cùng khóa order dựa trên tổng refund `SUCCESS`; không nhận trực tiếp giá trị trạng thái từ Payment. Các event refund cấp lệnh của Payment chỉ do Booking consume; Analytics nhận kết quả cấp order từ Booking.
