# Thiết kế state machine

> Tài liệu chốt các vòng đời trạng thái cốt lõi dùng làm nền cho các flow đặt vé, thanh toán, dòng tiền, quyết toán và check-in.

---

## 1. Nguyên tắc chung

**1.1. Không sửa hồi tố dữ liệu tài chính**

Giá vé, ưu đãi, phí nền tảng và thông tin BTC phải được snapshot tại thời điểm phát sinh nghiệp vụ. Các thay đổi về giá vé hoặc phí sau đó chỉ áp dụng cho giao dịch mới.

**1.2. Provider callback không phải nguồn duy nhất để vận hành giao diện**

Frontend redirect chỉ dùng để hiển thị kết quả tạm thời cho người mua. IPN/webhook đã xác thực của Payment Service mới là căn cứ cập nhật `payment_transactions`, `orders`, phát hành vé và bắn event cho service khác.

**1.3. Quyết toán dùng số liệu nội bộ đã ghi nhận**

Dashboard được cập nhật theo event nghiệp vụ. Trong phạm vi ĐATN, settlement được lập từ số liệu nội bộ của Booking, Payment và Ticketing; admin chỉ đưa settlement sang `ON_HOLD` khi có khiếu nại, tranh chấp hoặc cần kiểm tra thủ công.

---

## 2. State Machine tổng quan

```mermaid
---
config:
  layout: dagre
  theme: neutral
  look: classic
  flowchart:
    nodeSpacing: 90
    rankSpacing: 70
    curve: basis
    diagramPadding: 20
    wrappingWidth: 180
---
flowchart TD
    Account("Account<br/>ACTIVE -> INACTIVE")
    Organization("Organization<br/>PENDING/APPROVED + ACTIVE/SUSPENDED")
    Event("Event<br/>DRAFT -> PUBLISHED -> COMPLETED/CANCELLED")
    ChangeRequest("Event Change Request<br/>PENDING -> APPROVED/REJECTED")
    Order("Order<br/>DRAFT -> PENDING_PAYMENT -> PAID/CANCELLED/REFUNDED")
    Payment("Payment<br/>PENDING -> SUCCESS/FAILED/EXPIRED")
    Ticket("Ticket<br/>VALID -> CHECKED_IN/VOIDED")
    Refund("Refund<br/>PENDING -> SUCCESS/FAILED")
    Settlement("Settlement<br/>CALCULATED -> APPROVED/ON_HOLD -> PAID")
    Debt("Debt<br/>UNPAID -> PARTIALLY_PAID -> PAID")
    Notification("Notification<br/>PENDING -> SENT/FAILED/CANCELLED")

    Account -->|Đăng ký BTC| Organization
    Organization -->|Hồ sơ APPROVED| Event
    Event -->|Mở bán| Order
    ChangeRequest -->|APPROVED| Event
    Order -->|Tạo giao dịch| Payment
    Payment -->|PAYMENT_SUCCEEDED| Order
    Order -->|ORDER_PAID| Ticket
    Ticket -->|Người mua/BTC hủy| Refund
    Payment -->|PAYMENT_SUCCEEDED / REFUND_SUCCEEDED| Settlement
    Event -->|Kết thúc D+3| Settlement
    Event -->|Hủy toàn bộ| Debt
    Order -->|ORDER_PAID| Notification
    Refund -->|REFUND_SUCCEEDED| Notification
    Settlement -->|SETTLEMENT_READY| Notification

    classDef service fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef finance fill:#fff3e0,stroke:#ff9800,stroke-width:2px,color:#e65100;
    classDef data fill:#f3e5f5,stroke:#9c27b0,stroke-width:2px,color:#4a148c;

    class Account,Organization,Event,ChangeRequest,Order,Ticket,Notification service;
    class Payment,Refund,Settlement,Debt finance;
```

---

## 3. Trạng thái theo service

**3.1. Identity Service**

| Thực thể | Trạng thái | Ghi chú |
|---|---|---|
| Account | `ACTIVE`, `INACTIVE` | `INACTIVE` là tài khoản bị vô hiệu hóa, không được đăng nhập/thao tác cho đến khi admin mở lại |
| Organization Verification | `PENDING`, `APPROVED`, `REJECTED` | Trạng thái xét duyệt hồ sơ pháp lý của BTC |
| Organization | `ACTIVE`, `SUSPENDED` | `SUSPENDED` là tạm dừng vận hành do tranh chấp, công nợ hoặc vi phạm chính sách; không đồng nghĩa hồ sơ pháp lý bị từ chối |
| Organization Membership | `ACTIVE`, `IN_ACTIVE` | `IN_ACTIVE` dùng để bảo lưu lịch sử thành viên đã rời tổ chức hoặc bị gỡ vai trò |

**3.2. Catalog Service**

| Thực thể | Trạng thái | Ghi chú |
|---|---|---|
| Event | `DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `REJECTED`, `PUBLISHED`, `COMPLETED`, `CANCELLED` | `feeRateBp` được khóa khi duyệt lần đầu |
| Event Session | `SCHEDULED`, `CANCELLED`, `COMPLETED` | Hủy suất diễn kích hoạt hoàn tiền cho vé thuộc suất đó |
| Event Change Request | `PENDING`, `APPROVED`, `REJECTED` | Giá mới, đổi giờ hoặc thay đổi cấu hình chỉ có hiệu lực sau khi admin duyệt |

**3.3. Booking Service**

| Thực thể | Trạng thái | Ghi chú |
|---|---|---|
| Reservation | `HELD`, `PAYING`, `EXPIRED`, `RELEASED`, `CONFIRMED` | Redis là nơi xử lý lock tốc độ cao |
| Order | `DRAFT`, `PENDING_PAYMENT`, `PAID`, `CANCELLED`, `REFUNDED` | `PAID` chỉ sau event `PAYMENT_SUCCEEDED` từ Payment Service |
| Order Item | `VALID`, `REFUNDED`, `CANCELLED` | Dữ liệu giá và phí là snapshot |

**3.4. Payment Service**

| Thực thể | Trạng thái | Ghi chú |
|---|---|---|
| Payment Transaction | `PENDING`, `SUCCESS`, `FAILED`, `CANCELLED`, `EXPIRED` | Provider demo có thể là VNPay sandbox, MoMo sandbox hoặc giả lập |
| Refund | `PENDING`, `SUCCESS`, `FAILED` | Hoàn tiền thành công mới cập nhật Booking/Analytics |
| Payment Webhook | `processed = false`, `processed = true` | Đây là flag xử lý idempotency, không phải state machine nghiệp vụ chính |

**3.5. Ticketing Service**

| Thực thể | Trạng thái | Ghi chú |
|---|---|---|
| Ticket | `VALID`, `CHECKED_IN`, `VOIDED` | `VOIDED` khi hoàn tiền hoặc hủy sự kiện/suất |
| Check-in Scan | `ACCEPTED`, `ALREADY_CHECKED_IN`, `WRONG_EVENT`, `WRONG_SESSION`, `INVALID`, `EXPIRED` | Offline sync dùng First-Scan-Wins |

**3.6. Analytics Service**

| Thực thể | Trạng thái | Ghi chú |
|---|---|---|
| Settlement | `CALCULATED`, `ON_HOLD`, `APPROVED`, `PARTIALLY_PAID`, `PAID`, `CANCELLED` | `ON_HOLD` khi có khiếu nại, tranh chấp hoặc admin cần kiểm tra thủ công |
| Organizer Debt | `UNPAID`, `PARTIALLY_PAID`, `PAID`, `CANCELLED` | Phát sinh khi BTC hủy event và phải bồi hoàn phí cổng |

**3.7. Notification Service**

| Thực thể | Trạng thái | Ghi chú |
|---|---|---|
| Broadcast Campaign | `DRAFT`, `SCHEDULED`, `PROCESSING`, `COMPLETED`, `CANCELLED`, `FAILED` | Quản lý chiến dịch gửi thông báo hàng loạt của BTC |
| Notification | `PENDING`, `PROCESSING`, `SENT`, `FAILED`, `CANCELLED` | Worker xử lý retry dựa trên `attempt_count`, `max_attempts` và `next_retry_at` |
| In-App Notification | `read_at = null`, `read_at != null` | Đây là trạng thái đọc/chưa đọc bằng timestamp, không dùng enum riêng |

**3.8. Flag vận hành không tách thành state machine riêng**

| Trường | Ý nghĩa |
|---|---|
| `categories.isActive` | Bật/tắt danh mục sự kiện trong Catalog |
| `events.isSalePaused` | Tạm dừng mở bán mà không đổi vòng đời chính của Event |
| `payment_methods.is_active` | Bật/tắt phương thức thanh toán |
| `vouchers.is_active` | Bật/tắt mã giảm giá |
| `payment_webhooks.processed` | Đánh dấu callback đã xử lý để chống xử lý trùng |

---

## 4. Event Kafka nền tảng

**4.1. Quy ước đặt tên**

Tên event dùng dạng quá khứ nghiệp vụ đã xảy ra, viết `UPPER_SNAKE_CASE`. Các tài liệu DB và flow phải dùng cùng tên trong bảng dưới đây.

**4.2. Danh sách event**

| Event | Nguồn | Đích chính | Ý nghĩa |
|---|---|---|---|
| `PAYMENT_SUCCEEDED` | Payment | Booking, Analytics | Giao dịch thanh toán thành công |
| `PAYMENT_FAILED` | Payment | Booking | Thanh toán thất bại hoặc hết hạn |
| `REFUND_SUCCEEDED` | Payment | Booking, Analytics, Ticketing | Hoàn tiền thành công |
| `ORDER_PAID` | Booking | Ticketing, Analytics | Đơn đã chốt và có snapshot bán vé |
| `TICKET_ISSUED` | Ticketing | Notification | Vé điện tử đã được phát hành |
| `TICKET_CHECKED_IN` | Ticketing | Analytics | Cập nhật thống kê check-in |
| `EVENT_CANCELLED` | Catalog | Booking, Payment, Ticketing, Analytics | Kích hoạt hoàn tiền hàng loạt |
| `EVENT_RESCHEDULED` | Catalog | Notification | Sự kiện hoặc suất diễn đổi lịch cần thông báo người mua |
| `SETTLEMENT_READY` | Analytics | Notification | Báo admin có quyết toán cần duyệt |
