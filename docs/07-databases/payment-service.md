# Thiết kế cơ sở dữ liệu Payment Service

> Tài liệu mô tả thiết kế cơ sở dữ liệu PostgreSQL cho Payment Service, bao gồm phương thức thanh toán, giao dịch thanh toán qua provider, nhật ký webhook/IPN và giao dịch hoàn tiền.

---

## 1. Bảng/Collections tổng hợp

| Bảng/Collections | Trách nhiệm chính |
|---|---|
| `payment_methods` | Danh sách phương thức thanh toán được kích hoạt, hỗ trợ đa provider |
| `payment_transactions` | Phiên thanh toán từ lúc tạo liên kết đến khi hoàn tất hoặc hết hạn, kèm phí cổng |
| `payment_webhooks` | Nhật ký payload callback/IPN thô và kết quả xác thực chữ ký |
| `refunds` | Lệnh hoàn tiền qua provider |

---

## 2. Giải thích chi tiết các bảng / collection

**2.1. Bảng payment_methods**

Lưu danh sách phương thức thanh toán được kích hoạt, hỗ trợ nhiều provider.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `code` | varchar(50) | Có | Khóa chính, mã phương thức thanh toán |
| `provider` | varchar(50) | Có | `VNPAY`, `MOMO`, `FAKE_PROVIDER` |
| `display_name` | varchar(100) | Có | Tên hiển thị |
| `icon_url` | varchar(255) | Không | URL biểu tượng |
| `display_order` | int | Không | Thứ tự hiển thị, mặc định 0 |
| `is_active` | boolean | Không | Bật/tắt phương thức, mặc định `true` |

**2.2. Bảng payment_transactions**

Lưu phiên thanh toán từ lúc tạo liên kết đến khi hoàn tất hoặc hết hạn, kèm phí cổng.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `order_id` | uuid | Có | Snapshot ID đơn hàng từ Booking Service |
| `buyer_account_id` | uuid | Có | ID người mua từ Identity Service |
| `method_code` | varchar(50) | Có | Khóa ngoại |
| `provider` | varchar(50) | Có | `VNPAY`, `MOMO`, `FAKE_PROVIDER` |
| `amount` | bigint | Có | Số tiền người mua thanh toán |
| `gateway_fee_rate_bp` | int | Có | Snapshot tỷ lệ phí thanh toán tại lúc tạo giao dịch, tính theo basis point |
| `fee_config_version` | varchar(50) | Có | Phiên bản cấu hình phí được áp dụng |
| `gateway_fee_amount` | bigint | Có | Phí cổng do Payment Service tính từ `amount` và tỷ lệ snapshot, mặc định 0 |
| `net_amount` | bigint | Có | Số tiền nền tảng thực nhận: `amount - gateway_fee_amount` |
| `currency` | varchar(10) | Không | Đơn vị tiền tệ, mặc định `VND` |
| `status` | varchar(50) | Có | `PENDING`, `SUCCESS`, `FAILED`, `CANCELLED`, `EXPIRED` |
| `provider_trans_id` | varchar(100) | Không | Mã giao dịch do provider cấp, duy nhất theo `provider` |
| `pay_url` | text | Không | Đường dẫn thanh toán hoặc mã QR hiển thị cho khách |
| `idempotency_key` | varchar(255) | Không | Khóa duy nhất chống tạo trùng giao dịch |
| `failure_reason` | varchar(255) | Không | Lý do thất bại nếu có |
| `expires_at` | timestamptz | Không | Thời điểm hết hạn phiên thanh toán |
| `paid_at` | timestamptz | Không | Thời điểm thanh toán thành công |
| `created_at` | timestamptz | Không | Thời điểm tạo, mặc định `NOW()` |

**2.3. Bảng payment_webhooks**

Lưu payload callback/IPN thô từ provider và kết quả xác thực chữ ký để chống giả mạo và xử lý trùng.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `transaction_id` | uuid | Không | Khóa ngoại |
| `provider` | varchar(50) | Có | Provider gửi callback |
| `provider_event_id` | varchar(100) | Không | ID callback/IPN của provider |
| `raw_payload` | jsonb | Có | Payload gốc phục vụ truy vết |
| `signature_valid` | boolean | Có | Kết quả xác thực chữ ký số HMAC |
| `processed` | boolean | Không | Đã xử lý cập nhật đơn và phát event Kafka, mặc định `false` |
| `received_at` | timestamptz | Không | Thời điểm nhận, mặc định `NOW()` |

**2.4. Bảng refunds**

Lưu lệnh hoàn tiền qua provider khi người mua hủy toàn bộ order, BTC hủy suất/sự kiện hoặc hệ thống phải hoàn giao dịch lỗi.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `transaction_id` | uuid | Có | Khóa ngoại |
| `order_id` | uuid | Có | Snapshot ID đơn hàng từ Booking Service |
| `order_cancellation_id` | uuid | Không | Snapshot ID cancellation; bắt buộc khi người mua hủy order |
| `refund_request_id` | uuid | Không | Snapshot ID yêu cầu hoàn tiền từ Catalog Service; bắt buộc với refund hàng loạt do BTC khởi tạo |
| `refund_batch_id` | uuid | Không | Snapshot ID batch từ Booking Service; bắt buộc với refund hàng loạt |
| `event_id` | uuid | Có | Snapshot ID sự kiện |
| `session_id` | uuid | Có | Snapshot ID suất diễn |
| `org_id` | uuid | Có | Snapshot ID BTC sở hữu sự kiện |
| `source_type` | varchar(50) | Có | `BUYER_ORDER_CANCELLATION`, `ORGANIZER_CANCELLATION`, `LATE_PAYMENT_RECOVERY` |
| `provider` | varchar(50) | Có | Provider thực hiện hoàn tiền |
| `refund_amount` | bigint | Có | Số tiền thực tế hoàn lại cho người mua |
| `currency` | varchar(3) | Có | Mã tiền tệ ISO 4217, mặc định `VND` |
| `gateway_fee_rate_bp` | int | Có | Snapshot tỷ lệ phí refund tại lúc tạo lệnh, tính theo basis point |
| `fee_config_version` | varchar(50) | Có | Phiên bản cấu hình phí được áp dụng |
| `gateway_fee_amount` | bigint | Có | Phí refund do Payment Service tính từ `refund_amount` và tỷ lệ snapshot, mặc định 0 |
| `net_refund_amount` | bigint | Có | Chi phí tiền ra của nền tảng: `refund_amount + gateway_fee_amount` |
| `status` | varchar(50) | Có | `PENDING`, `SUCCESS`, `FAILED`, `SUPERSEDED` |
| `idempotency_key` | varchar(255) | Có | Khóa duy nhất do service nguồn tạo từ ID nghiệp vụ và `order_id` |
| `provider_refund_id` | varchar(100) | Không | Mã hoàn tiền do provider phản hồi |
| `reason_type` | varchar(50) | Có | Nguyên nhân hoàn tiền dạng mã nghiệp vụ |
| `reason` | varchar(255) | Không | Mô tả bổ sung cho lý do hoàn tiền |
| `attempt_count` | int | Có | Số lần đã gọi provider, mặc định 0 |
| `max_attempts` | int | Có | Số lần tối đa được phép thử tự động |
| `next_retry_at` | timestamptz | Không | Thời điểm thử lại nếu lỗi còn khả năng retry |
| `last_attempt_at` | timestamptz | Không | Thời điểm gọi provider gần nhất |
| `last_error_code` | varchar(100) | Không | Mã lỗi provider hoặc lỗi nội bộ gần nhất |
| `last_error_message` | varchar(500) | Không | Mô tả lỗi gần nhất đã lược bỏ dữ liệu nhạy cảm |
| `superseded_by_refund_id` | uuid | Không | Refund organizer tiếp quản phần tiền còn thiếu; chỉ dùng khi refund buyer `FAILED` thành `SUPERSEDED` |
| `created_at` | timestamptz | Có | Thời điểm tạo, mặc định `NOW()` |
| `updated_at` | timestamptz | Có | Thời điểm cập nhật gần nhất, mặc định `NOW()` |
| `completed_at` | timestamptz | Không | Thời điểm hoàn tất |

Bảng có unique index có điều kiện trên (`refund_request_id`, `order_id`) khi `refund_request_id` khác null, unique index trên `order_cancellation_id` khi khác null và unique constraint trên `idempotency_key`. Mã `provider_refund_id` khác null phải duy nhất trong phạm vi mỗi `provider`. Index (`status`, `next_retry_at`) phục vụ retry worker; index `refund_batch_id` phục vụ truy vết theo batch. Khi nhận lại cùng `idempotency_key`, Payment Service phải trả lại refund hiện có và không tạo lệnh mới tới provider. Retry thủ công là thao tác chuyển lệnh refund hiện có từ `FAILED` về `PENDING`, không tạo refund mới.

Khi tạo một refund mới hoặc retry một refund `FAILED`, Payment Service phải khóa `payment_transactions` tương ứng và kiểm tra tổng `refund_amount` của các refund `PENDING` hoặc `SUCCESS`. Lệnh chỉ được chuyển sang `PENDING` khi tổng sau thao tác không vượt số tiền của giao dịch gốc. Refund bổ sung do BTC hủy suất hoặc sự kiện dùng một bản ghi mới với `source_type = ORGANIZER_CANCELLATION`; trong cùng transaction tạo lệnh mới, refund buyer `FAILED` được chuyển thành `SUPERSEDED`, liên kết qua `superseded_by_refund_id` và ghi outbox `REFUND_SUPERSEDED`. Bản ghi cũ được giữ để audit nhưng không thể retry.

---

## 3. Trạng thái & State Machine.

**3.1. Giao dịch thanh toán (payment_transactions.status)**

Danh sách trạng thái: `PENDING`, `SUCCESS`, `FAILED`, `CANCELLED`, `EXPIRED`

Luồng chuyển trạng thái:
```mermaid
stateDiagram-v2
    [*] --> PENDING: Tạo giao dịch và liên kết thanh toán

    PENDING --> SUCCESS: IPN hợp lệ báo thành công
    PENDING --> FAILED: Provider báo thất bại
    PENDING --> CANCELLED: Giao dịch bị hủy
    PENDING --> EXPIRED: Quá expires_at

    SUCCESS --> [*]
    FAILED --> [*]
    CANCELLED --> [*]
    EXPIRED --> [*]
```

**3.2. Lệnh hoàn tiền (refunds.status)**

Danh sách trạng thái lưu trong database: `PENDING`, `SUCCESS`, `FAILED`, `SUPERSEDED`. `REFUND_RETRY_SCHEDULED` là event phát ra khi refund vẫn `PENDING` và có `next_retry_at`, không phải một trạng thái persistence riêng.

```mermaid
stateDiagram-v2
    [*] --> PENDING: Tạo lệnh refund
    PENDING --> PENDING: Lỗi tạm thời và còn lượt retry
    PENDING --> SUCCESS: Provider xác nhận thành công
    PENDING --> FAILED: Lỗi không thể retry hoặc hết lượt
    FAILED --> PENDING: Booking yêu cầu retry thủ công
    FAILED --> SUPERSEDED: Refund organizer tiếp quản phần còn thiếu
    SUCCESS --> [*]
    SUPERSEDED --> [*]
```
