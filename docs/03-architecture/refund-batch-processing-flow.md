# Luồng xử lý hoàn tiền hàng loạt

> Tài liệu mô tả cách Booking Service điều phối refund batch, Payment Service hoàn tiền qua cổng thanh toán và các service cập nhật vé, thông báo, quyết toán cùng tiến độ giám sát.

---

## 1. Phạm vi và nguyên tắc

**1.1. Đơn vị hoàn tiền**

Mỗi refund item tương ứng với một order có giao dịch thanh toán thành công của một suất diễn. Mục tiêu của item là bảo đảm người mua nhận tổng cộng toàn bộ số tiền thực trả; một lệnh refund của batch có thể chỉ là phần bổ sung nếu buyer cancellation đã hoàn một phần trước đó.

```text
target_refund_amount = order.payable_amount
remaining_refund_amount = max(target_refund_amount - successful_refunded_amount, 0)
```

Order `CANCELLED` vẫn được đưa vào batch nếu `remaining_refund_amount` lớn hơn 0. Order đang `CANCELLATION_PENDING` hoặc có refund chưa kết thúc được tạo item ở trạng thái chờ; hệ thống không tạo refund bổ sung cho đến khi lệnh hiện có có kết quả cuối. Order đã nhận đủ `payable_amount` vẫn được ghi nhận là item hoàn tất mà không tạo lệnh Payment mới, để Booking phát kết quả cuối cho Analytics và tiến độ batch không bị thiếu order.

**1.2. Phân chia trách nhiệm**

Booking Service sở hữu tiến độ batch, tính mục tiêu refund và phát kết quả cuối theo từng order vì service này biết order thuộc suất nào và buyer cancellation liên quan. Payment Service sở hữu từng lệnh refund, tổng số tiền đang xử lý hoặc đã thành công trên giao dịch, giao tiếp với cổng thanh toán, retry và idempotency. Analytics Service chỉ ghi financial fact từ event kết quả cuối do Booking phát, không gọi trực tiếp cổng thanh toán và không truy vấn Payment Service khi lập settlement.

**1.3. Phí cổng thanh toán**

Phí thanh toán được Payment Service tính từ tỷ lệ snapshot trong `payment_transactions`. Khi tạo refund, Payment Service snapshot `refund_gateway_fee_rate_bp` theo version cấu hình được phê duyệt và tính ngay `gateway_fee_amount` cho lệnh hoàn.

Phí refund không phụ thuộc số phí provider phản hồi và không có bước điều chỉnh sau đối soát. Booking chỉ phát `ORGANIZER_ORDER_REFUND_COMPLETED` sau khi các event `REFUND_SUCCEEDED` xác nhận tổng tiền đã hoàn bằng `payable_amount`; Analytics dùng kết quả cấp order này để ghi fact tiền hoàn, tổng phí refund và nghĩa vụ BTC.

**1.4. Tách trạng thái order và refund**

Mọi item đều chuyển `refund_status` của order sang `PENDING` trong khi còn tiền phải hoàn và sang `FULLY_REFUNDED` khi tổng refund `SUCCESS` bằng `payable_amount`. Việc thay đổi `order_status` và vé phụ thuộc `reason_type` đã snapshot trên request, batch và item:

| Nhóm lý do | `order_status` | Vé và check-in | Kết quả refund |
|---|---|---|---|
| `SESSION_CANCELLED`, `EVENT_CANCELLED`, `EVENT_INTERRUPTED` | Chuyển sang `CANCELLATION_PENDING` khi xử lý và `CANCELLED` khi hoàn đủ; order đã `CANCELLED` thì giữ nguyên | Vé chưa sử dụng thành `VOIDED`; lịch sử check-in được giữ lại | `PENDING → FULLY_REFUNDED` |
| `ORGANIZER_COMPENSATION` | Giữ nguyên trạng thái nghiệp vụ hiện tại | Không void vé, không thay đổi check-in | `PENDING → FULLY_REFUNDED` |

Read model phải hiển thị kết quả từ cả `order_status` và `refund_status`; không được gắn nhãn order đã hủy chỉ vì order đã được hoàn đủ.

---

## 2. Trạng thái batch và item

**2.1. Refund batch**

| Trạng thái | Ý nghĩa |
|---|---|
| `PREPARING` | Đang truy vấn và tạo danh sách order hợp lệ |
| `AWAITING_FUNDING` | Danh sách item đã hoàn chỉnh, đang chờ Analytics xác nhận tiền còn được nền tảng tạm giữ và hold của request còn hiệu lực |
| `PROCESSING` | Còn ít nhất một item đang hoặc có thể tiếp tục tự động xử lý |
| `ACTION_REQUIRED` | Không còn item có thể tự động tiến triển nhưng vẫn còn item cần admin can thiệp; đây không phải trạng thái kết thúc |
| `COMPLETED` | Tất cả item thành công |

**2.2. Refund batch item**

| Trạng thái | Ý nghĩa |
|---|---|
| `PENDING` | Đã tạo và đang chờ worker |
| `WAITING_EXISTING_REFUND` | Đang chờ refund hiện có của order đạt kết quả cuối trước khi tính phần bổ sung |
| `PROCESSING` | Payment Service đang gọi cổng thanh toán |
| `WAITING_PROVIDER_CONFIRMATION` | Đã gọi provider nhưng chưa xác định chắc refund thành công hay chưa; Payment phải query hoặc đối soát trước khi retry |
| `RETRY_SCHEDULED` | Gọi thất bại tạm thời và đã lên lịch thử lại |
| `ACTION_REQUIRED` | Hệ thống không thể tự xử lý tiếp; item cần admin đối soát, cho phép retry, replay message hoặc khởi tạo xử lý thủ công qua Payment Service |
| `SUCCEEDED` | Order đã nhận đủ `payable_amount`; có thể không cần tạo refund mới |

Khóa idempotency của từng item được tạo từ `refund_request_id` và `order_id`. Payment Service phải trả lại cùng một refund nếu nhận lại cùng khóa.

**2.3. Vòng đời refund batch**

```mermaid
stateDiagram-v2
    [*] --> PREPARING: Nhận ORGANIZER_REFUND_APPROVED
    PREPARING --> AWAITING_FUNDING: Đã tạo đầy đủ item
    AWAITING_FUNDING --> PROCESSING: Nhận REFUND_FUNDING_AVAILABLE
    PROCESSING --> COMPLETED: Tất cả item SUCCEEDED
    PROCESSING --> ACTION_REQUIRED: Không còn item tự động tiến triển và còn item ACTION_REQUIRED
    ACTION_REQUIRED --> PROCESSING: Admin cho phép xử lý tiếp ít nhất một item
    COMPLETED --> [*]
```

**2.4. Vòng đời refund batch item**

```mermaid
stateDiagram-v2
    [*] --> PENDING: Batch tạo item
    PENDING --> WAITING_EXISTING_REFUND: Order có refund chưa kết thúc
    WAITING_EXISTING_REFUND --> PENDING: Refund hiện có đạt kết quả cuối
    PENDING --> PROCESSING: Còn tiền phải hoàn
    PENDING --> SUCCEEDED: Order đã nhận đủ tiền
    PROCESSING --> WAITING_PROVIDER_CONFIRMATION: Chưa xác định kết quả provider
    PROCESSING --> RETRY_SCHEDULED: Lỗi tạm thời và biết chắc chưa thành công
    PROCESSING --> ACTION_REQUIRED: Lỗi không thể tự xử lý hoặc hết lượt retry
    WAITING_PROVIDER_CONFIRMATION --> SUCCEEDED: Provider xác nhận thành công
    WAITING_PROVIDER_CONFIRMATION --> RETRY_SCHEDULED: Provider xác nhận chưa hoàn và cho phép retry
    WAITING_PROVIDER_CONFIRMATION --> ACTION_REQUIRED: Hết thời gian đối soát nhưng vẫn không xác định
    RETRY_SCHEDULED --> PROCESSING: Đến thời điểm retry
    ACTION_REQUIRED --> PENDING: Admin cho phép thử lại an toàn
    ACTION_REQUIRED --> SUCCEEDED: Payment xác nhận kết quả đối soát hoặc hoàn thủ công
    SUCCEEDED --> [*]
```

Batch giữ `PROCESSING` khi còn ít nhất một item ở `PENDING`, `WAITING_EXISTING_REFUND`, `PROCESSING`, `WAITING_PROVIDER_CONFIRMATION` hoặc `RETRY_SCHEDULED`, kể cả khi đã có item `ACTION_REQUIRED`. Batch chỉ chuyển sang `ACTION_REQUIRED` khi không còn item có thể tự động tiến triển và có ít nhất một item `ACTION_REQUIRED`.

---

## 3. Luồng chuẩn bị batch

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
    participant BookingDB as Booking DB
    participant Analytics as Analytics Service
    participant AnalyticsDB as Analytics DB

    Kafka-->>Booking: ORGANIZER_REFUND_APPROVED
    Booking->>BookingDB: Tạo batch PREPARING
    loop Phân trang order theo session_id
        Booking->>BookingDB: Lấy order có giao dịch thanh toán thành công
        Booking->>BookingDB: Tạo item PENDING theo target_refund_amount
    end
    Booking->>BookingDB: Batch thành AWAITING_FUNDING
    Booking-->>Kafka: REFUND_BATCH_PREPARED
    Kafka-->>Analytics: Tổng số order và tổng tiền cần hoàn
    Analytics->>AnalyticsDB: Xác nhận paid_amount bằng 0 và hold của refund_request_id còn ACTIVE
    Analytics-->>Kafka: REFUND_FUNDING_AVAILABLE
    Kafka-->>Booking: Cho phép bắt đầu batch
    Booking->>BookingDB: Batch thành PROCESSING và ghi outbox
    Booking-->>Kafka: REFUND_BATCH_PROCESSING_STARTED
```

Yêu cầu refund đã bị từ chối từ trước nếu settlement có bất kỳ payout thành công nào. Analytics chỉ phát `REFUND_FUNDING_AVAILABLE` khi `paid_amount` bằng 0 và hold `REFUND_REQUEST` của đúng `refund_request_id` còn `ACTIVE`, nên batch được phê duyệt chỉ sử dụng tiền còn trong tài khoản tạm giữ. Phiên bản hiện tại không có trạng thái chờ BTC nộp lại tiền để refund sau giải ngân một phần hoặc toàn bộ.

---

## 4. Luồng xử lý từng refund item

```mermaid
---
config:
  theme: neutral
  look: classic
---
sequenceDiagram
    autonumber
    participant Booking as Booking Service
    participant BookingDB as Booking DB
    participant Kafka as Kafka
    participant Payment as Payment Service
    participant PaymentDB as Payment DB
    participant Provider as Cổng thanh toán
    participant Analytics as Analytics Service
    participant Notification as Notification Service
    actor Buyer as Người mua

    loop Worker đọc item PENDING hoặc WAITING_EXISTING_REFUND theo từng batch nhỏ
        Booking->>BookingDB: Khóa item và order, đọc buyer cancellation
        Booking->>Payment: Đọc tổng refund đang xử lý và đã thành công
        alt Còn refund đang xử lý
            Booking->>BookingDB: Item thành WAITING_EXISTING_REFUND
        else Tổng refund thành công đã bằng payable_amount
            Booking->>BookingDB: Item SUCCEEDED, refund_status FULLY_REFUNDED, giữ order_status
            Booking->>BookingDB: Ghi outbox ORGANIZER_ORDER_REFUND_COMPLETED
            Booking-->>Kafka: ORGANIZER_ORDER_REFUND_COMPLETED
        else Còn tiền phải hoàn bổ sung
            Booking->>BookingDB: refund_status PENDING, item PROCESSING
            opt Lý do hủy suất hoặc sự kiện
                Booking->>BookingDB: order_status thành CANCELLATION_PENDING nếu cần
            end
            Booking->>BookingDB: Ghi outbox ORDER_REFUND_REQUESTED
            Booking-->>Kafka: ORDER_REFUND_REQUESTED
            Kafka-->>Payment: order_id, remaining_refund_amount, idempotency_key, fee snapshot
            Payment->>PaymentDB: Khóa giao dịch, kiểm tra hạn mức và supersede refund buyer FAILED
            Payment->>PaymentDB: Tạo hoặc đọc refund theo idempotency_key
            Payment-->>Kafka: REFUND_SUPERSEDED nếu đã tiếp quản refund buyer FAILED
            Kafka-->>Booking: Cancellation buyer thành SUPERSEDED
            Payment->>Provider: Hoàn phần tiền còn thiếu

            alt Cổng thanh toán xác nhận thành công
                Provider-->>Payment: provider_refund_id và kết quả thành công
                Payment->>PaymentDB: Refund thành SUCCESS, giữ phí refund đã tính từ tỷ lệ snapshot
                Payment->>PaymentDB: Ghi outbox REFUND_SUCCEEDED
                Payment-->>Kafka: REFUND_SUCCEEDED
                Kafka-->>Booking: Kết quả refund bổ sung
                Booking->>BookingDB: refund_status FULLY_REFUNDED, item SUCCEEDED
                opt Lý do hủy suất hoặc sự kiện
                    Booking->>BookingDB: order_status thành CANCELLED
                end
                Booking->>BookingDB: Ghi outbox ORGANIZER_ORDER_REFUND_COMPLETED
                Booking-->>Kafka: ORGANIZER_ORDER_REFUND_COMPLETED
                par Ghi sổ tài chính cuối theo order
                    Kafka-->>Analytics: Tổng refund và toàn bộ phí snapshot
                    Analytics->>Analytics: Ghi ORGANIZER_REFUND_COMPLETED financial fact
                and Thông báo người mua
                    Kafka-->>Notification: Order đã được hoàn đủ
                    Notification-->>Buyer: Gửi tổng tiền đã hoàn và phần bổ sung
                end
            else Timeout hoặc kết quả chưa xác định
                Provider-->>Payment: Không xác định refund đã được xử lý hay chưa
                Payment->>PaymentDB: Refund thành WAITING_PROVIDER_CONFIRMATION
                Payment-->>Kafka: REFUND_STATUS_UNKNOWN
                Kafka-->>Booking: Item thành WAITING_PROVIDER_CONFIRMATION
            else Lỗi tạm thời còn lượt thử và biết chắc chưa thành công
                Provider-->>Payment: Lỗi có thể retry
                Payment->>PaymentDB: Refund giữ PENDING và tăng attempt_count
                Payment-->>Kafka: REFUND_RETRY_SCHEDULED
                Kafka-->>Booking: Item thành RETRY_SCHEDULED
            else Lỗi không thể retry hoặc hết lượt thử
                Provider-->>Payment: Refund thất bại
                Payment->>PaymentDB: Refund thành FAILED
                Payment-->>Kafka: REFUND_FAILED
                Kafka-->>Booking: Item thành ACTION_REQUIRED
            end
        end
    end
```

`successful_refunded_amount` là tổng các refund `SUCCESS` của giao dịch, không phụ thuộc nguồn buyer cancellation hay organizer cancellation. `ORGANIZER_ORDER_REFUND_COMPLETED` chỉ được phát khi tổng refund thành công bằng `payable_amount`; event này là kết quả tài chính cuối của order cho yêu cầu BTC và thay thế cách phân loại buyer cancellation trước đó khi Analytics lập settlement.

Với `ORGANIZER_COMPENSATION`, các bước trên chỉ thay đổi `refund_status`; `order_status`, vé và lịch sử check-in được giữ nguyên. Với các lý do hủy, order đã `CANCELLED` do buyer cancellation vẫn giữ `CANCELLED`, còn `refund_status` được tính lại từ tổng refund thành công.

Item `WAITING_EXISTING_REFUND` được đánh thức khi Booking nhận `REFUND_SUCCEEDED` hoặc `REFUND_FAILED` của lệnh hiện có. Nếu refund buyer thất bại, worker tính lại từ tổng refund `SUCCESS`; khi tạo refund organizer, Payment chuyển refund buyer `FAILED` sang `SUPERSEDED` trong cùng transaction để lệnh cũ không thể được retry về sau. Refund organizer được retry trên chính bản ghi hiện có và không tạo lệnh thay thế.

Item `WAITING_PROVIDER_CONFIRMATION` không được retry cho đến khi Payment xác định refund cũ chưa thành công. Payment tiếp tục query hoặc đối soát provider; kết quả có thể đưa item sang `SUCCEEDED`, `RETRY_SCHEDULED` hoặc `ACTION_REQUIRED`.

---

## 5. Hoàn tất batch và xử lý lỗi

```mermaid
---
config:
  theme: neutral
  look: classic
---
sequenceDiagram
    autonumber
    participant Booking as Booking Service
    participant BookingDB as Booking DB
    participant Kafka as Kafka
    participant Analytics as Analytics Service
    actor Admin as Admin nền tảng

    Booking->>BookingDB: Tổng hợp trạng thái item
    alt Tất cả item SUCCEEDED
        Booking->>BookingDB: Batch thành COMPLETED
        Booking-->>Kafka: REFUND_BATCH_COMPLETED
        Kafka-->>Analytics: Release hold theo refund_request_id và kiểm tra các hold khác
    else Còn item có thể tự động tiến triển
        Booking->>BookingDB: Batch giữ PROCESSING
    else Có item ACTION_REQUIRED
        Booking->>BookingDB: Batch thành ACTION_REQUIRED
        Booking-->>Kafka: REFUND_BATCH_ACTION_REQUIRED
        Kafka-->>Analytics: Giữ hold theo refund_request_id ở ACTIVE
        Admin->>Booking: Cho phép xử lý tiếp item đã được xác minh an toàn
        Booking->>BookingDB: Item ACTION_REQUIRED thành PENDING, batch thành PROCESSING
        Booking-->>Kafka: REFUND_BATCH_RETRY_STARTED
    end
```

**5.1. Ghi chú triển khai `ACTION_REQUIRED` sau**

Thiết kế chi tiết thao tác tay được để lại cho phase sau. Phạm vi tối thiểu cần giữ khi triển khai:

- Query hoặc đối soát provider trước khi quyết định retry;
- Chỉ retry khi đã xác định refund cũ chưa thành công và tiếp tục dùng cùng refund cùng idempotency key;
- Replay message gốc nếu nguyên nhân nằm ở retry topic hoặc DLQ;
- Nếu phải hoàn thủ công, thao tác phải đi qua Payment Service, có mã tham chiếu, chứng từ và audit log;
- Admin không được sửa trực tiếp item thành `SUCCEEDED`; Booking chỉ nhận kết quả thành công từ Payment;
- Trước khi có quyết định xử lý tiếp, item, batch và request giữ `ACTION_REQUIRED`; trong toàn bộ quá trình retry hoặc đối soát, settlement hold vẫn phải `ACTIVE` cho đến khi batch `COMPLETED`.

---

## 6. Giám sát tiến độ

Booking Service cung cấp tiến độ vận hành:

| Chỉ số | Ý nghĩa |
|---|---|
| `total_items` | Tổng số order phải hoàn |
| `pending_items` | Chưa được worker nhận |
| `waiting_existing_refund_items` | Đang chờ refund hiện có đạt kết quả cuối |
| `processing_items` | Đang gọi cổng thanh toán |
| `waiting_provider_confirmation_items` | Đang query hoặc đối soát kết quả không xác định từ provider |
| `retry_scheduled_items` | Đang chờ retry |
| `action_required_items` | Hệ thống không thể tự xử lý tiếp và cần admin can thiệp |
| `succeeded_items` | Đã hoàn thành |
| `total_target_refund_amount` | Tổng refund mục tiêu của các order trong batch |
| `total_additional_refund_amount` | Tổng phần tiền batch phải hoàn bổ sung |
| `succeeded_target_refund_amount` | Tổng mục tiêu của các order đã nhận đủ tiền |

BTC và admin xem cùng số liệu tổng hợp. Chi tiết lỗi kỹ thuật chỉ hiển thị cho admin; BTC chỉ thấy trạng thái nghiệp vụ và số lượng đang xử lý.

---

## 7. Yêu cầu tin cậy

- Mọi domain event dùng chung envelope gồm `event_id`, `event_type`, `event_version`, `occurred_at`, `producer`, `correlation_id`, `causation_id` có thể null và `payload`;
- Booking và Payment ghi thay đổi nghiệp vụ cùng outbox trong một transaction;
- Worker phải khóa order và đọc lại trạng thái buyer cancellation trước khi chuyển refund item; buyer cancellation và refund item không được cùng khởi tạo refund song song trên một order;
- Consumer dùng inbox hoặc khóa duy nhất theo `event_id` để chống xử lý trùng;
- Refund có unique key theo `refund_request_id` và `order_id`;
- Kafka partition key dùng `refund_request_id` cho event cấp batch và `order_id` cho event cấp refund;
- Các consumer của `ORGANIZER_REFUND_APPROVED` phải xử lý idempotent và không phụ thuộc vào thứ tự Booking Service hay Ticketing Service nhận event trước;
- Worker lấy item theo batch nhỏ, không tải toàn bộ order vào bộ nhớ;
- Payment phải khóa giao dịch, tính lại số tiền còn có thể hoàn và bảo đảm tổng `refund_amount` của các lệnh `PENDING` hoặc `SUCCESS` không vượt `payment_transactions.amount`, kể cả khi số tiền Booking gửi sang đã lạc hậu;
- Refund buyer `FAILED` đã được refund organizer tiếp quản phải thành `SUPERSEDED` và không được retry;
- Các event `REFUND_SUCCEEDED`, `REFUND_FAILED`, `REFUND_RETRY_SCHEDULED` và `REFUND_STATUS_UNKNOWN` của Payment chỉ do Booking consume; Analytics ghi fact cuối từ `ORGANIZER_ORDER_REFUND_COMPLETED`, xác nhận nguồn tiền từ `REFUND_BATCH_PREPARED` và quản lý hold theo `REFUND_BATCH_ACTION_REQUIRED` hoặc `REFUND_BATCH_COMPLETED`;
- Event lỗi schema, không hỗ trợ `event_version` hoặc liên tục làm consumer lỗi được chuyển qua retry topic rồi DLQ; replay phải giữ nguyên `event_id`. Refund thất bại về nghiệp vụ được lưu bằng trạng thái item/batch và `ACTION_REQUIRED`, không đẩy vào DLQ để thay thế quy trình xử lý;
- Batch hoặc request ở `ACTION_REQUIRED` giữ hold `REFUND_REQUEST` của đúng `refund_request_id` ở `ACTIVE`; settlement tiếp tục `ON_HOLD` khi còn ít nhất một hold `ACTIVE`.

---

## 8. Tác động tới thiết kế dữ liệu

Booking Service cần bổ sung `refund_batches` và `refund_batch_items` để quản lý tiến độ theo batch và từng order. Batch hỗ trợ `PREPARING`, `AWAITING_FUNDING`, `PROCESSING`, `ACTION_REQUIRED`, `COMPLETED`. Item lưu `reason_type`, `target_refund_amount`, `previous_refunded_amount`, `refund_amount` là phần bổ sung, `action_required_reason`, `manual_retry_count` và các trạng thái `PENDING`, `WAITING_EXISTING_REFUND`, `PROCESSING`, `WAITING_PROVIDER_CONFIRMATION`, `RETRY_SCHEDULED`, `ACTION_REQUIRED`, `SUCCEEDED`.

Order cần lưu `refund_status` độc lập với `order_status`. Booking cập nhật `refund_status` dưới khóa order từ tổng refund `SUCCESS`; event `ORGANIZER_ORDER_REFUND_COMPLETED` phải mang cả `order_status`, `refund_status`, `reason_type` và các số tiền tích lũy để downstream không tự suy diễn.

Payment Service cần bổ sung cho refund tối thiểu các dữ liệu: `refund_request_id`, `idempotency_key`, tỷ lệ phí snapshot, version cấu hình phí, `attempt_count`, `max_attempts`, `next_retry_at` và lỗi gần nhất. Khóa duy nhất theo `refund_request_id` và `order_id` bảo đảm một order không bị hoàn hai lần trong cùng yêu cầu.
