# Tài liệu Database - Notification Service

## 1. Tổng quan
* **Mục đích:** Notification Service chịu trách nhiệm giao tiếp với người dùng qua mọi kênh: Email, SMS, Push Notification, và In-App Web. Hệ thống sở hữu cơ chế Retry mạnh mẽ, quản lý mẫu nội dung (Templates) và hỗ trợ gửi tin hàng loạt (Broadcast) độc lập hoàn toàn với các service khác.
* **Nhóm bảng chính:**
  - Nhóm Mẫu nội dung (notification_templates)
  - Nhóm Chiến dịch gửi hàng loạt (broadcast_campaigns)
  - Nhóm Thông báo cá nhân & Retry (notifications, notification_attempts, in_app_notifications)
  - Nhóm System (outbox, inbox)

## 2. Quan hệ giữa các bảng
* **Cách đọc:** 
  1. Giao dịch mua thành công -> Notification hứng Event -> Tạo `notifications` (dùng `notification_templates`) -> Gọi API -> Ghi lịch sử vào `notification_attempts`.
  2. Gửi hàng loạt -> Tạo `broadcast_campaigns` -> Sinh ra hàng nghìn `notifications` con.
* **UUID ngoại lai (External References):** Tuyệt đối không FK cross-service tới Booking hay Identity. 

## 3. Giải thích từng bảng
### Bảng `notification_templates`
**Mục đích:** Lưu trữ các Mẫu (Template) cho Email, SMS, Push Notification (hỗ trợ đa ngôn ngữ).

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `code` | `varchar` | Không | Mã định danh mẫu (VD: ORDER_CONFIRM) |
| `channel` | `notification_channel` | Không | Trạng thái / Loại kênh (Sử dụng Enum) |
| `locale` | `varchar` | Không | Ngôn ngữ mẫu (vi, en) |
| `subject` | `varchar` | Có | Tiêu đề thông báo / email |
| `body` | `text` | Có | Nội dung thông báo |
| `version` | `int` | Không | Số phiên bản |
| `is_active` | `boolean` | Không | Cờ đánh dấu Mẫu đang được sử dụng |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |
| `updated_at` | `timestamptz` | Có | Thời điểm cập nhật bản ghi |

### Bảng `broadcast_campaigns`
**Mục đích:** Quản lý các Chiến dịch gửi tin nhắn hàng loạt (Broadcast) cho một tệp khách hàng.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `org_id` | `uuid` | Có | ID Ban tổ chức (Tham chiếu Identity) |
| `event_id` | `uuid` | Có | ID Sự kiện (Tham chiếu Catalog) |
| `session_id` | `uuid` | Có | ID Suất diễn (Tham chiếu Catalog) |
| `created_by` | `uuid` | Có | ID Người tạo chiến dịch |
| `template_id` | `uuid` | Có | ID Mẫu thông báo |
| `subject_snapshot` | `varchar` | Có | Bản sao lưu (Snapshot) tiêu đề lúc gửi |
| `body_snapshot` | `text` | Có | Bản sao lưu (Snapshot) nội dung lúc gửi |
| `channel` | `notification_channel` | Có | Trạng thái / Loại kênh (Sử dụng Enum) |
| `status` | `campaign_status` | Có | Trạng thái / Loại kênh (Sử dụng Enum) |
| `recipient_count` | `int` | Có | Tổng số người nhận dự kiến |
| `sent_count` | `int` | Có | Số lượng tin nhắn đã gửi thành công |
| `failed_count` | `int` | Có | Số lượng gửi thất bại |
| `scheduled_at` | `timestamptz` | Có | Thời điểm hẹn giờ gửi |
| `started_at` | `timestamptz` | Có | Thời điểm bắt đầu gửi |
| `completed_at` | `timestamptz` | Có | Thời điểm gửi xong |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |

### Bảng `notifications`
**Mục đích:** Lưu trữ từng luồng gửi Thông báo cá nhân cụ thể, quản lý trạng thái Pending/Sent/Failed.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `template_id` | `uuid` | Có | ID Mẫu thông báo |
| `campaign_id` | `uuid` | Có | ID Chiến dịch (Broadcast) |
| `recipient_account_id` | `uuid` | Có | ID tài khoản người nhận (Tham chiếu Identity) |
| `recipient_address_enc` | `varchar` | Có | Địa chỉ nhận (Email/SĐT) đã mã hóa |
| `channel` | `notification_channel` | Không | Trạng thái / Loại kênh (Sử dụng Enum) |
| `event_type` | `varchar` | Có | Loại Event (Kafka) |
| `ref_type` | `varchar` | Có | Loại tham chiếu (VD: ORDER, EVENT) |
| `ref_id` | `uuid` | Có | ID tham chiếu gốc |
| `params` | `jsonb` | Có | Dữ liệu JSON động (biến truyền vào) |
| `status` | `notification_status` | Không | Trạng thái / Loại kênh (Sử dụng Enum) |
| `attempt_count` | `int` | Có | Số lần thử gửi |
| `next_retry_at` | `timestamptz` | Có | Thời điểm thử gửi lại tiếp theo |
| `scheduled_at` | `timestamptz` | Có | Thời điểm hẹn giờ gửi |
| `sent_at` | `timestamptz` | Có | Thời điểm gửi thành công |
| `provider_message_id` | `varchar` | Có | Mã tin nhắn từ Provider |
| `last_error` | `text` | Có | Chi tiết lỗi gần nhất |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |
| `updated_at` | `timestamptz` | Có | Thời điểm cập nhật bản ghi |

### Bảng `notification_attempts`
**Mục đích:** Lịch sử từng lượt thử gọi API (Retry) sang Provider để gửi thông báo.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `notification_id` | `uuid` | Không | ID Thông báo gốc |
| `attempt_no` | `int` | Không | Lần thử thứ mấy |
| `started_at` | `timestamptz` | Có | Thời điểm bắt đầu gửi |
| `finished_at` | `timestamptz` | Có | Thời điểm hoàn tất |
| `result` | `attempt_result` | Có | Trạng thái / Loại kênh (Sử dụng Enum) |
| `error_code` | `varchar` | Có | Mã lỗi từ Provider |
| `provider_response` | `text` | Có | Dữ liệu JSON động (biến truyền vào) |

### Bảng `in_app_notifications`
**Mục đích:** Lưu trữ danh sách thông báo hiển thị trên quả chuông Notification trong App / Web của User.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `account_id` | `uuid` | Không | ID User nhận (Tham chiếu Identity) |
| `type` | `varchar` | Có | Loại thông báo (Hệ thống, Khuyến mãi...) |
| `title` | `varchar` | Có | Tiêu đề ngắn |
| `body` | `text` | Có | Nội dung thông báo |
| `ref_type` | `varchar` | Có | Loại tham chiếu (VD: ORDER, EVENT) |
| `ref_id` | `uuid` | Có | ID tham chiếu gốc |
| `read_at` | `timestamptz` | Có | Thời điểm user bấm đọc thông báo (Web/App) |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |

### Bảng `outbox_events`
**Mục đích:** Bảng Outbox gửi Message Broker.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `aggregate_type` | `varchar` | Có | Loại Domain Aggregate |
| `aggregate_id` | `uuid` | Có | ID Domain Aggregate |
| `event_type` | `varchar` | Có | Loại Event (Kafka) |
| `payload` | `jsonb` | Có | Dữ liệu JSON động (biến truyền vào) |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |
| `published_at` | `timestamptz` | Có | Thời điểm đẩy event ra Message Broker |

### Bảng `inbox_events`
**Mục đích:** Bảng Inbox nhận Event từ service khác.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `consumer` | `varchar` | Không | Tên nhóm Consumer xử lý event (cho Inbox) |
| `event_id` | `uuid` | Không | ID Sự kiện (Tham chiếu Catalog) |
| `received_at` | `timestamptz` | Có | Thời điểm nhận được event |

## 4. State / Status / Type

Dưới đây là các State Machine được định nghĩa chặt chẽ trong DBML thông qua kiểu Enum, bao gồm vòng đời và luồng chuyển đổi trạng thái của từng đối tượng:

### 4.1. Trạng thái Thông báo cá nhân (`notification_status`)
- **Các trạng thái:** `PENDING`, `SCHEDULED`, `PROCESSING`, `SENT`, `FAILED`, `CANCELLED`
- **Bắt đầu:** `PENDING` (Vừa nhận event, chờ gửi đi ngay) hoặc `SCHEDULED` (Thông báo được hẹn giờ gửi).
- **Luồng chuyển đổi:**
  - `PENDING` / `SCHEDULED` ➔ `PROCESSING`: Worker nhặt thông báo và gọi API nhà mạng/email provider.
  - `PROCESSING` ➔ `SENT`: Provider trả về HTTP 200/thành công.
  - `PROCESSING` ➔ `FAILED`: Provider trả về lỗi, và số lần retry đã đạt giới hạn (max attempts).
  - Nếu gặp lỗi nhưng chưa đạt max attempts, bản ghi vẫn giữ ở `PENDING` (hoặc `SCHEDULED` với thời gian lùi lại theo Exponential Backoff) để thử lại.
  - Tới bất kỳ lúc nào ➔ `CANCELLED`: Bị quản trị viên hoặc hệ thống chủ động hủy trước khi gửi thành công.
- **Kết thúc:** `SENT`, `FAILED` hoặc `CANCELLED`.

### 4.2. Trạng thái Lượt gửi / Attempt (`attempt_result`)
- **Các trạng thái:** `SUCCESS`, `FAILED`
- **Ý nghĩa:** Một thông báo (Notification) có thể gửi thất bại nhiều lần trước khi thành công. Mỗi lần gửi (Gọi API Email/SMS) sẽ ghi lại 1 record `notification_attempts`.
  - `SUCCESS`: Lượt gọi API thành công.
  - `FAILED`: Lượt gọi API thất bại.

### 4.3. Trạng thái Chiến dịch Broadcast (`campaign_status`)
- **Các trạng thái:** `DRAFT`, `SCHEDULED`, `PROCESSING`, `COMPLETED`, `CANCELLED`, `FAILED`
- **Bắt đầu:** `DRAFT` (BTC đang soạn thảo tin nhắn hàng loạt).
- **Luồng chuyển đổi:**
  - `DRAFT` ➔ `SCHEDULED`: BTC hẹn giờ gửi.
  - `SCHEDULED` ➔ `PROCESSING`: Tới giờ, hệ thống bắt đầu bóc tách và tạo ra hàng loạt bản ghi `notifications`.
  - `PROCESSING` ➔ `COMPLETED`: Toàn bộ notifications con đã được sinh ra và đẩy vào queue.
  - `PROCESSING` ➔ `FAILED`: Lỗi trong quá trình sinh notification.
  - `DRAFT` / `SCHEDULED` ➔ `CANCELLED`: BTC chủ động hủy chiến dịch.
- **Kết thúc:** `COMPLETED`, `CANCELLED` hoặc `FAILED`.

### 4.4. Các kênh thông báo (`notification_channel`)
- **Các giá trị:** `EMAIL`, `SMS`, `PUSH` (Mobile Notification), `IN_APP` (Thông báo chuông trong web/app).
- **Ý nghĩa:** Quy định rõ định tuyến gửi tin nhắn (Routing). Nếu Channel là EMAIL thì gọi SendGrid/AWS SES; nếu SMS thì gọi Twilio/VietGuys.

## 5. Flow chính
```text
Event Kafka
   ↓
notifications (Khởi tạo Job)
   ↓
(Gửi sang AWS SES / Twilio)
   ↓
notification_attempts (Ghi log thành bại)
```
- Khi bắt được sự kiện từ các Service khác, hệ thống sẽ chèn JSON thông tin vào `notification_templates` để sinh ra tin nhắn hoàn chỉnh, lưu vào `notifications`.
- Tiến trình chạy ngầm (Cron Job / Worker) sẽ bốc ra gửi, cứ mỗi lần gửi sẽ lưu log vào `notification_attempts`. Nếu xịt sẽ có Exponential Back-off đợi một lúc sau gửi lại.

## 6. Tóm tắt

| Table | Mục đích |
|-------|----------|
| `notification_templates` | Lưu trữ các Mẫu (Template) cho Email, SMS, Push Notification (hỗ trợ đa ngôn ngữ). |
| `broadcast_campaigns` | Quản lý các Chiến dịch gửi tin nhắn hàng loạt (Broadcast) cho một tệp khách hàng. |
| `notifications` | Lưu trữ từng luồng gửi Thông báo cá nhân cụ thể, quản lý trạng thái Pending/Sent/Failed. |
| `notification_attempts` | Lịch sử từng lượt thử gọi API (Retry) sang Provider để gửi thông báo. |
| `in_app_notifications` | Lưu trữ danh sách thông báo hiển thị trên quả chuông Notification trong App / Web của User. |
| `outbox_events` | Bảng Outbox gửi Message Broker. |
| `inbox_events` | Bảng Inbox nhận Event từ service khác. |
