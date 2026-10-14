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
| `status` | varchar(50) | Có | `DRAFT`, `PENDING_PAYMENT`, `PAID`, `CANCELLED`, `REFUNDED` |
| `contact_name` | varchar(255) | Không | Tên người liên hệ |
| `contact_email` | varchar(255) | Không | Email người liên hệ |
| `contact_phone` | varchar(50) | Không | Số điện thoại người liên hệ |
| `subtotal_amount` | bigint | Có | Tổng tiền trước giảm giá |
| `discount_amount` | bigint | Không | Tổng tiền giảm giá, mặc định 0 |
| `platform_discount_amount` | bigint | Không | Phần giảm giá do nền tảng tài trợ, mặc định 0 |
| `organizer_discount_amount` | bigint | Không | Phần giảm giá do BTC tài trợ, mặc định 0 |
| `payable_amount` | bigint | Có | Số tiền người mua phải trả |
| `created_at` | timestamptz | Không | Thời điểm tạo đơn, mặc định `NOW()` |
| `paid_at` | timestamptz | Không | Thời điểm thanh toán thành công |
| `expires_at` | timestamptz | Không | Thời điểm hết hạn thanh toán |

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
| `status` | varchar(50) | Không | `VALID`, `REFUNDED`, `CANCELLED` |

**2.4. Bảng vouchers**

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

**2.5. Bảng voucher_usages**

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

Danh sách trạng thái: `DRAFT`, `PENDING_PAYMENT`, `PAID`, `CANCELLED`, `REFUNDED`

Luồng chuyển trạng thái:
```mermaid
stateDiagram-v2
    [*] --> DRAFT: Khởi tạo đơn hàng

    DRAFT --> PENDING_PAYMENT: Người mua xác nhận đặt vé

    PENDING_PAYMENT --> PAID: Nhận PAYMENT_SUCCEEDED
    PENDING_PAYMENT --> CANCELLED: Thanh toán thất bại, hết hạn hoặc bị hủy

    PAID --> REFUNDED: Hoàn tiền thành công

    CANCELLED --> [*]
    REFUNDED --> [*]
```

**3.2. Trạng thái ghế theo suất diễn**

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
