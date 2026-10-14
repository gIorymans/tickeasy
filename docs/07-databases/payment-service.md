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
| `gateway_fee_amount` | bigint | Không | Phí cổng (giả lập sandbox, production lấy từ provider), mặc định 0 |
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

Lưu lệnh hoàn tiền qua provider khi người mua hủy vé hợp lệ hoặc BTC hủy sự kiện.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `transaction_id` | uuid | Có | Khóa ngoại |
| `order_id` | uuid | Có | Snapshot ID đơn hàng từ Booking Service |
| `provider` | varchar(50) | Có | Provider thực hiện hoàn tiền |
| `refund_amount` | bigint | Có | Số tiền thực tế hoàn lại cho người mua |
| `gateway_fee_amount` | bigint | Không | Phí cổng thu cho lệnh hoàn nếu có, mặc định 0 |
| `net_refund_amount` | bigint | Có | Chi phí tiền ra của nền tảng: `refund_amount + gateway_fee_amount` |
| `status` | varchar(50) | Có | `PENDING`, `SUCCESS`, `FAILED` |
| `provider_refund_id` | varchar(100) | Không | Mã hoàn tiền do provider phản hồi |
| `reason` | varchar(255) | Không | Lý do hoàn tiền |
| `created_at` | timestamptz | Không | Thời điểm tạo, mặc định `NOW()` |
| `completed_at` | timestamptz | Không | Thời điểm hoàn tất |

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
