# Thiết kế cơ sở dữ liệu Booking Service

> Tài liệu mô tả thiết kế cơ sở dữ liệu cho Booking Service, bao gồm cấu trúc giữ chỗ tạm thời trên Redis, đơn hàng và chi tiết vé trên PostgreSQL, cùng mã giảm giá và lịch sử sử dụng.

---

## 1. Bảng/Collections tổng hợp

| Bảng/Collections | Trách nhiệm chính |
|---|---|
| `seat_lock:{sessionId}:{seatId}` (Redis) | Khóa giữ ghế tạm thời có TTL |
| `inventory_ga:{sessionId}:{ticketClassId}` (Redis) | Bộ đếm số vé GA còn lại |
| `reservation:{reservationId}` (Redis) | Giỏ hàng đang giữ của người mua |
| `orders` | Đơn hàng chính thức, snapshot thông tin sự kiện và tổng tiền |
| `order_items` | Chi tiết từng vé kèm snapshot giá, ghế và phí nền tảng |
| `order_cancellations` | Yêu cầu người mua hủy toàn bộ order và snapshot kết quả tính refund |
| `refund_batches` | Quản lý một đợt hoàn tiền hàng loạt theo yêu cầu của BTC |
| `refund_batch_items` | Theo dõi trạng thái hoàn tiền của từng order trong batch |
| `vouchers` | Cấu hình mã giảm giá |
| `voucher_usages` | Lịch sử đơn hàng sử dụng mã giảm giá |

---

## 2. Giải thích chi tiết các bảng / collection

**2.1. Cấu trúc giữ chỗ trên Redis**

Lưu trạng thái giữ ghế và tồn kho tạm thời trên Redis để tránh khóa liên tục PostgreSQL.

| Key | Kiểu dữ liệu | TTL | Ý nghĩa |
|---|---|---|---|
| `seat_lock:{sessionId}:{seatId}` | String | Có (ví dụ 15 phút) | Chứa ID phiên mua (`reservationId`) đang giữ ghế |
| `inventory_ga:{sessionId}:{ticketClassId}` | Counter | Không | Số vé GA còn lại, giảm atomic bằng Lua script |
| `reservation:{reservationId}` | Hash | Có | Giỏ hàng đang giữ, người sở hữu và thời điểm hết hạn |

**2.2. Bảng orders**

Lưu đơn hàng chính thức cùng snapshot thông tin sự kiện và tổng tiền.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `buyer_account_id` | uuid | Có | Tài khoản người mua |
| `event_id` | uuid | Có | Snapshot ID sự kiện |
| `org_id` | uuid | Có | Snapshot ID BTC sở hữu sự kiện |
| `session_id` | uuid | Có | Snapshot ID suất diễn |
| `session_start_at` | timestamptz | Có | Snapshot thời gian bắt đầu suất để đánh giá chính sách refund |
| `status` | varchar(50) | Có | `DRAFT`, `PENDING_PAYMENT`, `PAID`, `CANCELLATION_PENDING`, `CANCELLED` |
| `contact_name` | varchar(255) | Không | Tên người liên hệ |
| `contact_email` | varchar(255) | Không | Email người liên hệ |
| `contact_phone` | varchar(50) | Không | Số điện thoại người liên hệ |
| `subtotal_amount` | bigint | Có | Tổng tiền trước giảm giá |
| `platform_discount_amount` | bigint | Không | Phần giảm giá do nền tảng tài trợ, mặc định 0 |
| `organizer_discount_amount` | bigint | Không | Phần giảm giá do BTC tài trợ, mặc định 0 |
| `voucher_id` | uuid | Không | Snapshot voucher đã áp dụng |
| `payable_amount` | bigint | Có | Số tiền người mua phải trả |
| `refund_policy_snapshot` | jsonb | Có | Snapshot bất biến gồm loại policy, phiên bản, phiên bản giới hạn nền tảng và các tier |
| `cancelled_at` | timestamptz | Không | Thời điểm order hủy hoàn tất |
| `created_at` | timestamptz | Không | Thời điểm tạo đơn, mặc định `NOW()` |
| `paid_at` | timestamptz | Không | Thời điểm thanh toán thành công |
| `expires_at` | timestamptz | Không | Thời điểm hết hạn thanh toán |

`payable_amount` phải bằng `subtotal_amount - organizer_discount_amount - platform_discount_amount`. Các cột tiền phải không âm. Nguồn tài trợ được xác định trực tiếp từ hai cột giảm giá, không cần lưu thêm `voucher_sponsor_type` trên order. Settlement và cancellation chỉ dùng snapshot trên order, không đọc lại voucher hoặc policy hiện tại.

`refund_policy_snapshot` chỉ lưu dữ liệu cần để tính và audit, không lưu nội dung mô tả đa ngôn ngữ:

```json
{
  "type": "TIERED",
  "version": "refund-policy-v3",
  "configVersion": "platform-refund-v2",
  "tiers": [
    {
      "minHoursBeforeSession": 336,
      "refundRateBp": 7000
    },
    {
      "minHoursBeforeSession": 168,
      "refundRateBp": 5000
    },
    {
      "minHoursBeforeSession": 0,
      "refundRateBp": 0
    }
  ]
}
```

Với `NON_REFUNDABLE`, `tiers` là mảng rỗng. Booking kiểm tra cấu trúc JSON khi tạo order; dữ liệu không được sửa sau khi order chuyển sang `PENDING_PAYMENT`.

**2.3. Bảng order_items**

Lưu từng vé trong đơn hàng kèm snapshot giá, ghế và phí nền tảng.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `order_id` | uuid | Có | Khóa ngoại |
| `session_id` | uuid | Có | Snapshot ID suất diễn, dùng để chống bán trùng ghế theo suất |
| `ticket_class_id` | uuid | Có | Snapshot ID hạng vé |
| `ticket_class_name` | varchar(255) | Không | Snapshot tên hạng vé lúc mua |
| `session_seat_id` | varchar(100) | Không | ID ghế trên sơ đồ (chỉ với vé `NUMBERED`), duy nhất theo `session_id` khi vé `VALID` |
| `seat_label` | varchar(50) | Không | Snapshot tên ghế lúc mua |
| `quantity` | int | Có | Số lượng, mặc định 1 |
| `list_price` | bigint | Có | Giá niêm yết (gốc) lúc đặt mua |
| `sale_price` | bigint | Có | Giá bán hiện hành trước voucher (ví dụ sau Early Bird) |
| `discount_allocated` | bigint | Không | Tiền giảm giá phân bổ cho vé, mặc định 0 |
| `paid_price` | bigint | Có | Số tiền thực trả phân bổ cho vé sau khi trừ giảm giá |
| `platform_fee_rate_bp` | int | Có | Snapshot tỷ lệ phí nền tảng đã khóa của sự kiện |
| `platform_fee_amount` | bigint | Có | Phí nền tảng dự kiến trên vé, mặc định 0 |
| `status` | varchar(50) | Không | `VALID`, `CANCELLED` |

**2.4. Bảng order_cancellations**

Lưu yêu cầu người mua hủy toàn bộ order, kể cả trường hợp tỷ lệ refund bằng 0 và không phát sinh lệnh tới Payment Service.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `order_id` | uuid | Có | Khóa ngoại duy nhất tới `orders.id` |
| `requested_by` | uuid | Có | Tài khoản người mua gửi yêu cầu hủy |
| `status` | varchar(50) | Có | `PENDING`, `PROCESSING`, `COMPLETED`, `REJECTED`, `FAILED`, `SUPERSEDED` |
| `reason` | varchar(255) | Không | Lý do do người mua cung cấp |
| `applied_min_hours_before_session` | int | Không | Mốc thời gian của tier được chọn; null với `NON_REFUNDABLE` |
| `refund_rate_bp` | int | Có | Tỷ lệ refund đã chốt |
| `refund_base_amount` | bigint | Có | Snapshot `orders.payable_amount` |
| `refund_amount` | bigint | Có | Số tiền cần hoàn, mặc định 0 |
| `retained_amount` | bigint | Có | `refund_base_amount - refund_amount` |
| `payment_refund_id` | uuid | Không | Snapshot ID refund từ Payment Service |
| `idempotency_key` | varchar(255) | Có | Khóa duy nhất của thao tác hủy order |
| `failure_code` | varchar(100) | Không | Mã lỗi gần nhất |
| `requested_at` | timestamptz | Có | Thời điểm người mua yêu cầu |
| `completed_at` | timestamptz | Không | Thời điểm order hủy hoàn tất |
| `created_at` | timestamptz | Có | Thời điểm tạo, mặc định `NOW()` |
| `updated_at` | timestamptz | Có | Thời điểm cập nhật gần nhất, mặc định `NOW()` |

`order_id` và `idempotency_key` có unique constraint. `refund_base_amount`, `refund_amount` và `retained_amount` là kết quả tài chính cần audit nên được lưu dù có thể đối chiếu từ order. Chi tiết lỗi provider và lịch sử attempt thuộc bảng `refunds` của Payment Service, Booking chỉ giữ `failure_code` phục vụ trạng thái nghiệp vụ.

Order `CANCELLATION_PENDING` và cancellation `FAILED` tiếp tục khóa vé trong khi Payment query hoặc retry refund hiện có; không tạo cancellation mới. Hệ thống phát cảnh báo kỹ thuật nếu trạng thái này vượt quá ngưỡng vận hành. Nếu refund organizer tiếp quản sau khi refund buyer thất bại, cancellation chuyển thành `SUPERSEDED`, không còn được retry riêng; order được batch organizer tiếp tục xử lý đến `CANCELLED`.

**2.5. Bảng refund_batches**

Lưu một đợt hoàn tiền do Booking Service điều phối sau khi yêu cầu của BTC được phê duyệt. Mỗi `refund_request_id` chỉ có một batch. Các số liệu theo trạng thái được tổng hợp từ `refund_batch_items`; không lưu counter trùng lặp trên batch.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `refund_request_id` | uuid | Có | Snapshot ID yêu cầu hoàn tiền từ Catalog Service, duy nhất |
| `event_id` | uuid | Có | Snapshot ID sự kiện |
| `org_id` | uuid | Có | Snapshot ID BTC sở hữu sự kiện |
| `session_ids` | uuid[] | Có | Snapshot danh sách suất thuộc phạm vi hoàn tiền, dùng để tiếp tục giai đoạn `PREPARING` khi worker khởi động lại |
| `reason_type` | varchar(50) | Có | Nguyên nhân hoàn tiền dạng mã nghiệp vụ |
| `fee_config_version` | varchar(50) | Có | Phiên bản cấu hình phí đã được phê duyệt cho yêu cầu |
| `status` | varchar(50) | Có | `PREPARING`, `PROCESSING`, `COMPLETED`, `COMPLETED_WITH_FAILURES` |
| `total_items` | int | Có | Tổng số order hợp lệ sau khi chuẩn bị xong, mặc định 0 |
| `total_target_refund_amount` | bigint | Có | Tổng refund mục tiêu của các order trong batch, mặc định 0 |
| `total_additional_refund_amount` | bigint | Có | Tổng phần tiền batch cần hoàn bổ sung sau khi trừ refund đã thành công, mặc định 0 |
| `currency` | varchar(3) | Có | Mã tiền tệ ISO 4217, mặc định `VND` |
| `prepared_at` | timestamptz | Không | Thời điểm tạo xong toàn bộ item |
| `started_at` | timestamptz | Không | Thời điểm batch bắt đầu `PROCESSING` |
| `completed_at` | timestamptz | Không | Thời điểm batch kết thúc lần gần nhất |
| `version` | bigint | Có | Phiên bản optimistic locking, mặc định 0 |
| `created_at` | timestamptz | Có | Thời điểm tạo, mặc định `NOW()` |
| `updated_at` | timestamptz | Có | Thời điểm cập nhật gần nhất, mặc định `NOW()` |

`refund_request_id` có unique constraint. `total_items`, `total_target_refund_amount` và `total_additional_refund_amount` được chốt lần đầu khi chuyển từ `PREPARING` sang `PROCESSING`; `total_additional_refund_amount` được tính lại nếu item phải chờ refund hiện có đạt kết quả cuối.

**2.6. Bảng refund_batch_items**

Lưu tiến độ hoàn tiền của từng order. Payment Service là nguồn sự thật của lệnh refund và số lần gọi provider; các trường tương ứng trong bảng này là read model được Booking Service cập nhật từ event để hiển thị tiến độ.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `refund_batch_id` | uuid | Có | Khóa ngoại tới `refund_batches.id` |
| `refund_request_id` | uuid | Có | Snapshot ID yêu cầu, dùng cùng `order_id` để chống tạo item trùng |
| `order_id` | uuid | Có | Khóa ngoại tới `orders.id` |
| `session_id` | uuid | Có | Snapshot ID suất diễn của order |
| `target_refund_amount` | bigint | Có | Tổng refund mục tiêu, bằng `orders.payable_amount` |
| `previous_refunded_amount` | bigint | Có | Tổng refund `SUCCESS` đã có trước lệnh bổ sung, mặc định 0 |
| `refund_amount` | bigint | Có | Phần tiền batch cần hoàn bổ sung, bằng `target_refund_amount - previous_refunded_amount` |
| `currency` | varchar(3) | Có | Mã tiền tệ ISO 4217, mặc định `VND` |
| `status` | varchar(50) | Có | `PENDING`, `WAITING_EXISTING_REFUND`, `PROCESSING`, `RETRY_SCHEDULED`, `SUCCEEDED`, `FAILED` |
| `idempotency_key` | varchar(255) | Có | Khóa duy nhất sinh từ `refund_request_id` và `order_id` |
| `payment_refund_id` | uuid | Không | Snapshot ID refund do Payment Service trả về |
| `payment_attempt_count` | int | Có | Số lần Payment đã gọi provider theo event gần nhất, mặc định 0 |
| `manual_retry_count` | int | Có | Số lần admin yêu cầu retry thủ công, mặc định 0 |
| `next_retry_at` | timestamptz | Không | Thời điểm Payment dự kiến retry tiếp theo |
| `last_error_code` | varchar(100) | Không | Mã lỗi gần nhất, chỉ hiển thị cho admin |
| `last_error_message` | varchar(500) | Không | Mô tả kỹ thuật đã lược bỏ dữ liệu nhạy cảm, chỉ hiển thị cho admin |
| `processing_started_at` | timestamptz | Không | Thời điểm item được worker nhận lần gần nhất |
| `succeeded_at` | timestamptz | Không | Thời điểm nhận `REFUND_SUCCEEDED` |
| `failed_at` | timestamptz | Không | Thời điểm nhận `REFUND_FAILED` gần nhất |
| `version` | bigint | Có | Phiên bản optimistic locking, mặc định 0 |
| `created_at` | timestamptz | Có | Thời điểm tạo, mặc định `NOW()` |
| `updated_at` | timestamptz | Có | Thời điểm cập nhật gần nhất, mặc định `NOW()` |

Bảng có unique constraint trên (`refund_request_id`, `order_id`) và trên `idempotency_key`. Index (`refund_batch_id`, `status`, `created_at`) phục vụ worker, tổng hợp tiến độ và phân trang danh sách item. Order có giao dịch thanh toán thành công thuộc phạm vi yêu cầu phải có item kể cả khi đã `CANCELLED`. Nếu order đã được hoàn một phần, item chỉ yêu cầu phần chênh lệch; nếu đã nhận đủ `payable_amount`, item chuyển thẳng `SUCCEEDED` mà không tạo refund mới. Order có refund chưa kết thúc dùng `WAITING_EXISTING_REFUND` cho đến khi Booking tính lại được phần còn thiếu.

**2.7. Bảng vouchers**

Lưu cấu hình mã giảm giá do BTC hoặc nền tảng tài trợ.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `event_id` | uuid | Không | Sự kiện áp dụng; null nếu áp dụng toàn hệ thống |
| `code` | varchar(50) | Có | Mã giảm giá duy nhất |
| `sponsor_type` | varchar(50) | Có | `ORGANIZER`, `PLATFORM` |
| `discount_type` | varchar(50) | Có | `PERCENTAGE`, `FIXED_AMOUNT` |
| `discount_value` | bigint | Có | Giá trị giảm |
| `max_usage` | int | Không | Số lượt sử dụng tối đa |
| `used_count` | int | Không | Số lượt đã sử dụng, mặc định 0 |
| `valid_from` | timestamptz | Không | Thời điểm bắt đầu hiệu lực |
| `valid_until` | timestamptz | Không | Thời điểm hết hiệu lực |
| `is_active` | boolean | Không | Bật/tắt mã giảm giá, mặc định `true` |

**2.8. Bảng voucher_usages**

Lưu vết đơn hàng đã sử dụng mã giảm giá.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `voucher_id` | uuid | Có | Khóa ngoại |
| `account_id` | uuid | Có | Tài khoản sử dụng voucher |
| `order_id` | uuid | Có | Khóa ngoại |
| `discount_amount` | bigint | Có | Số tiền được giảm |
| `sponsor_type` | varchar(50) | Có | `ORGANIZER`, `PLATFORM` |
| `used_at` | timestamptz | Không | Thời điểm sử dụng, mặc định `NOW()` |

---

## 3. Trạng thái & State Machine.

**3.1. Đơn hàng (orders.status)**

Danh sách trạng thái: `DRAFT`, `PENDING_PAYMENT`, `PAID`, `CANCELLATION_PENDING`, `CANCELLED`.

Luồng chuyển trạng thái:
```mermaid
stateDiagram-v2
    [*] --> DRAFT: Khởi tạo đơn hàng

    DRAFT --> PENDING_PAYMENT: Người mua xác nhận đặt vé

    PENDING_PAYMENT --> PAID: Nhận PAYMENT_SUCCEEDED
    PENDING_PAYMENT --> CANCELLED: Thanh toán thất bại, hết hạn hoặc bị hủy

    PAID --> CANCELLATION_PENDING: Bắt đầu hủy order hoặc refund bắt buộc
    CANCELLATION_PENDING --> CANCELLED: Kết quả tiền đã được chốt

    CANCELLED --> [*]
```

**3.2. Hủy order (order_cancellations.status)**

```mermaid
stateDiagram-v2
    [*] --> PENDING: Tạo yêu cầu
    PENDING --> REJECTED: Không đủ điều kiện
    PENDING --> COMPLETED: Tỷ lệ refund bằng 0
    PENDING --> PROCESSING: Payment bắt đầu refund
    PROCESSING --> COMPLETED: Refund thành công
    PROCESSING --> FAILED: Hết retry hoặc lỗi vĩnh viễn
    FAILED --> PROCESSING: Admin retry refund hiện có
    FAILED --> SUPERSEDED: Refund organizer tiếp quản
    REJECTED --> [*]
    COMPLETED --> [*]
    SUPERSEDED --> [*]
```

**3.3. Refund batch (refund_batches.status)**

Danh sách trạng thái: `PREPARING`, `PROCESSING`, `COMPLETED`, `COMPLETED_WITH_FAILURES`.

```mermaid
stateDiagram-v2
    [*] --> PREPARING: Nhận ORGANIZER_REFUND_APPROVED
    PREPARING --> PROCESSING: Chuẩn bị xong và tiền sẵn sàng
    PROCESSING --> COMPLETED: Tất cả item SUCCEEDED
    PROCESSING --> COMPLETED_WITH_FAILURES: Không còn item tự động chạy và có item FAILED
    COMPLETED_WITH_FAILURES --> PROCESSING: Admin retry item thất bại
    COMPLETED --> [*]
```

**3.4. Refund batch item (refund_batch_items.status)**

Danh sách trạng thái: `PENDING`, `WAITING_EXISTING_REFUND`, `PROCESSING`, `RETRY_SCHEDULED`, `SUCCEEDED`, `FAILED`.

```mermaid
stateDiagram-v2
    [*] --> PENDING: Tạo item
    PENDING --> WAITING_EXISTING_REFUND: Order có refund chưa kết thúc
    WAITING_EXISTING_REFUND --> PENDING: Refund hiện có đạt kết quả cuối
    PENDING --> SUCCEEDED: Tổng refund SUCCESS đã bằng payable_amount
    PENDING --> PROCESSING: Worker khóa và gửi refund
    PROCESSING --> SUCCEEDED: Nhận REFUND_SUCCEEDED
    PROCESSING --> RETRY_SCHEDULED: Nhận REFUND_RETRY_SCHEDULED
    PROCESSING --> FAILED: Nhận REFUND_FAILED
    RETRY_SCHEDULED --> PROCESSING: Payment bắt đầu retry
    FAILED --> PENDING: Admin yêu cầu retry
    SUCCEEDED --> [*]
```

**3.5. Trạng thái ghế theo suất diễn**

Trạng thái ghế được tổng hợp theo từng suất diễn từ `HELD` trên Redis và `SOLD` trên PostgreSQL, các ghế còn lại là `AVAILABLE`.

Danh sách trạng thái: `AVAILABLE`, `HELD`, `PENDING_PAYMENT`, `SOLD`, `RELEASED/EXPIRED`

Luồng chuyển trạng thái:
```mermaid
stateDiagram-v2
    state "RELEASED/EXPIRED" as RELEASED_EXPIRED

    [*] --> AVAILABLE

    AVAILABLE --> HELD: Lock Redis thành công
    HELD --> PENDING_PAYMENT: Tạo đơn hàng chờ thanh toán
    HELD --> RELEASED_EXPIRED: Bỏ chọn ghế hoặc lock hết TTL

    PENDING_PAYMENT --> SOLD: Đơn hàng PAID
    PENDING_PAYMENT --> RELEASED_EXPIRED: Thanh toán thất bại, đơn hết hạn hoặc bị hủy

    RELEASED_EXPIRED --> AVAILABLE: Không còn lock và chưa có vé hợp lệ

    SOLD --> [*]
```
