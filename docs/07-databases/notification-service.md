# Thiết kế cơ sở dữ liệu Notification Service

> Tài liệu mô tả thiết kế cơ sở dữ liệu PostgreSQL cho Notification Service, bao gồm mẫu thông báo đa kênh, chiến dịch gửi hàng loạt của ban tổ chức, hàng đợi gửi Email/SMS có thử lại tự động và hộp thư thông báo trong ứng dụng.

---

## 1. Bảng/Collections tổng hợp

| Bảng/Collections | Trách nhiệm chính |
|---|---|
| `notification_templates` | Mẫu nội dung Email/SMS đa ngôn ngữ |
| `broadcast_campaigns` | Chiến dịch gửi thông báo hàng loạt của BTC |
| `notifications` | Hàng đợi và lịch sử gửi Email/SMS ra provider bên ngoài, kèm cơ chế thử lại |
| `in_app_notifications` | Thông báo hiển thị trong Web App (biểu tượng chuông) |

---

## 2. Giải thích chi tiết các bảng / collection

**2.1. Bảng notification_templates**

Lưu mẫu nội dung Email/SMS đa ngôn ngữ, mỗi bộ (`code`, `channel`, `locale`) là duy nhất.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `code` | varchar(100) | Có | `ORDER_CONFIRMED`, `TICKET_ISSUED`, `REFUND_COMPLETED`, `EVENT_REMINDER_24H`, `SETTLEMENT_READY` |
| `channel` | varchar(20) | Có | `EMAIL`, `SMS` |
| `locale` | varchar(10) | Có | `vi`, `en` |
| `subject` | varchar(255) | Không | Tiêu đề (dành cho Email) |
| `body` | text | Có | Nội dung mẫu (HTML cho Email hoặc text không dấu cho SMS) |
| `description` | varchar(255) | Không | Mục đích sử dụng mẫu |
| `created_at` | timestamptz | Không | Thời điểm tạo, mặc định `NOW()` |
| `updated_at` | timestamptz | Không | Thời điểm cập nhật, mặc định `NOW()` |

**2.2. Bảng broadcast_campaigns**

Lưu chiến dịch gửi thông báo hàng loạt của BTC tới người mua vé (FR16).

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `org_id` | uuid | Có | Snapshot ID BTC gửi tin |
| `event_id` | uuid | Có | Snapshot ID sự kiện |
| `session_id` | uuid | Không | Snapshot ID suất diễn; null nếu gửi cho toàn bộ sự kiện |
| `created_by` | uuid | Có | Snapshot ID tài khoản nhân sự BTC tạo chiến dịch |
| `channel` | varchar(20) | Có | `EMAIL`, `SMS` |
| `title` | varchar(255) | Có | Tên chiến dịch quản lý nội bộ |
| `subject` | varchar(255) | Không | Tiêu đề email hiển thị tới người nhận |
| `content` | text | Có | Nội dung thông báo chi tiết |
| `status` | varchar(50) | Có | `DRAFT`, `SCHEDULED`, `PROCESSING`, `COMPLETED`, `CANCELLED`, `FAILED` |
| `recipient_count` | int | Không | Tổng số người nhận dự kiến, mặc định 0 |
| `sent_count` | int | Không | Số lượng đã gửi thành công, mặc định 0 |
| `failed_count` | int | Không | Số lượng gửi thất bại, mặc định 0 |
| `scheduled_at` | timestamptz | Không | Thời điểm hẹn giờ gửi |
| `started_at` | timestamptz | Không | Thời điểm bắt đầu gửi |
| `completed_at` | timestamptz | Không | Thời điểm hoàn tất |
| `created_at` | timestamptz | Không | Thời điểm tạo, mặc định `NOW()` |

**2.3. Bảng notifications**

Lưu từng thông điệp Email/SMS gửi tới người nhận, kèm trạng thái gửi và cơ chế thử lại.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `campaign_id` | uuid | Không | Khóa ngoại |
| `template_code` | varchar(100) | Không | Mã mẫu áp dụng; null nếu là nội dung tùy biến từ chiến dịch |
| `recipient_account_id` | uuid | Không | Snapshot ID tài khoản người nhận (nếu có) |
| `recipient_address_enc` | varchar(255) | Có | Địa chỉ nhận (email hoặc SĐT), đã mã hóa thông tin cá nhân |
| `channel` | varchar(20) | Có | `EMAIL`, `SMS` |
| `event_type` | varchar(100) | Không | Tên event Kafka kích hoạt (ví dụ `ORDER_PAID`, `EVENT_RESCHEDULED`) |
| `ref_type` | varchar(50) | Không | `ORDER`, `TICKET`, `EVENT`, `SETTLEMENT` |
| `ref_id` | uuid | Không | ID thực thể tham chiếu |
| `params` | jsonb | Không | Dữ liệu động để đưa vào mẫu |
| `status` | varchar(50) | Có | `PENDING`, `PROCESSING`, `SENT`, `FAILED`, `CANCELLED` |
| `attempt_count` | int | Có | Số lần đã gọi API provider, mặc định 0 |
| `max_attempts` | int | Có | Số lần thử tối đa, mặc định 3 |
| `next_retry_at` | timestamptz | Không | Thời điểm thử lại tiếp theo (Exponential Backoff) |
| `sent_at` | timestamptz | Không | Thời điểm gửi thành công |
| `provider_message_id` | varchar(100) | Không | Mã tin nhắn do provider trả về |
| `last_error` | text | Không | Thông điệp lỗi gần nhất |
| `created_at` | timestamptz | Không | Thời điểm tạo, mặc định `NOW()` |
| `updated_at` | timestamptz | Không | Thời điểm cập nhật, mặc định `NOW()` |

**2.4. Bảng in_app_notifications**

Lưu thông báo hiển thị trong Web App, tối ưu cho đọc và đếm số chưa đọc.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `account_id` | uuid | Có | Snapshot ID tài khoản người nhận (lấy từ JWT) |
| `type` | varchar(50) | Có | `ORDER`, `EVENT`, `SYSTEM`, `PAYOUT` |
| `title` | varchar(255) | Có | Tiêu đề ngắn trong danh sách |
| `body` | text | Có | Nội dung tóm tắt |
| `link_url` | varchar(255) | Không | Đường dẫn điều hướng khi nhấn (ví dụ `/my-tickets/123`) |
| `ref_type` | varchar(50) | Không | `ORDER`, `EVENT`, `SETTLEMENT` |
| `ref_id` | uuid | Không | ID tham chiếu gốc |
| `read_at` | timestamptz | Không | Thời điểm đã đọc; null là chưa đọc |
| `created_at` | timestamptz | Không | Thời điểm tạo, mặc định `NOW()` |

---

## 3. Trạng thái & State Machine.

**3.1. Thông báo Email/SMS (notifications.status)**

Danh sách trạng thái: `PENDING`, `PROCESSING`, `SENT`, `FAILED`, `CANCELLED`

Luồng chuyển trạng thái:
```mermaid
stateDiagram-v2
    [*] --> PENDING: Tạo thông báo từ event hoặc chiến dịch

    PENDING --> PROCESSING: Worker nhận xử lý
    PENDING --> CANCELLED: Hủy gửi

    PROCESSING --> SENT: Provider nhận thành công
    PROCESSING --> PENDING: Lỗi, còn lượt thử
    PROCESSING --> FAILED: Lỗi, hết lượt thử

    SENT --> [*]
    FAILED --> [*]
    CANCELLED --> [*]
```

**3.2. Chiến dịch hàng loạt (broadcast_campaigns.status)**

Danh sách trạng thái: `DRAFT`, `SCHEDULED`, `PROCESSING`, `COMPLETED`, `CANCELLED`, `FAILED`

Luồng chuyển trạng thái:
```mermaid
stateDiagram-v2
    [*] --> DRAFT: BTC tạo chiến dịch

    DRAFT --> SCHEDULED: Hẹn giờ gửi
    DRAFT --> PROCESSING: Gửi ngay
    DRAFT --> CANCELLED: BTC hủy
    SCHEDULED --> PROCESSING: Đến scheduled_at
    SCHEDULED --> CANCELLED: BTC hủy

    PROCESSING --> COMPLETED: Hoàn tất gửi
    PROCESSING --> FAILED: Tiến trình gửi lỗi

    COMPLETED --> [*]
    CANCELLED --> [*]
    FAILED --> [*]
```
