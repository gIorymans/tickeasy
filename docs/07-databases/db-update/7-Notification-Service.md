# Thiết kế cơ sở dữ liệu Notification Service

> Tài liệu thiết kế CSDL cho Notification Service (PostgreSQL). Quản lý mẫu thông báo đa kênh, chiến dịch gửi thông báo hàng loạt của ban tổ chức, hàng đợi gửi Email/SMS ra bên ngoài với cơ chế thử lại tự động, và hòm thư thông báo quả chuông trực tiếp trên Web App.

---

## 1. Nguyên lý thiết kế

**1.1. Phân định ranh giới nghiệp vụ (Service Boundary)**

Notification Service đóng vai trò là dịch vụ giao tiếp (Communication Hub) của hệ sinh thái Tickeasy:
- Tiêu thụ các sự kiện nghiệp vụ từ Kafka (`ORDER_PAID`, `TICKET_ISSUED`, `REFUND_SUCCEEDED`, `EVENT_RESCHEDULED`, `SETTLEMENT_READY`) để gửi thông báo xác nhận và chăm sóc khách hàng.
- Notification Service là dịch vụ điểm cuối (Leaf Service) của luồng sự kiện: tập trung xử lý gửi thông điệp và không phát sinh thêm Domain Event nghiệp vụ ra Kafka.
- Không tạo khóa ngoại (FK) liên kết chéo sang các service khác. Các thông tin `org_id`, `event_id`, `session_id`, `recipient_account_id` được lưu dưới dạng Snapshot ID độc lập.

**1.2. Tách biệt rõ ràng giữa Thông báo ngoại vi (Email/SMS) và Thông báo nội bộ (In-App)**

- Kênh giao tiếp ngoại vi (Email, SMS): Cần kết nối Provider bên ngoài (AWS SES, SendGrid, Twilio, SMS Brandname), có độ trễ mạng, rủi ro lỗi kết nối và đòi hỏi cơ chế thử lại (Retry / Backoff). Được quản lý tập trung tại bảng `notifications`.
- Kênh thông báo nội bộ (In-App Web): Phục vụ trải nghiệm người dùng xem quả chuông trên Web App khi đăng nhập. Có tần suất đọc cực lớn (High Read), cần truy vấn nhanh theo người dùng (`account_id`) và trạng thái đọc (`read_at`). Được quản lý chuyên biệt tại bảng `in_app_notifications`.

**1.3. Cơ chế Thử lại (Retry) tinh gọn & Giám sát qua SigNoz (OTLP)**

Loại bỏ bảng lưu lịch sử từng lượt thử phân mảnh (`notification_attempts`). Toàn bộ trạng thái thử lại, số lần đã thử (`attempt_count`), thời điểm thử lại tiếp theo (`next_retry_at`) và thông điệp lỗi gần nhất (`last_error`) được quản lý trực tiếp trong bảng `notifications`. Chi tiết response thô của nhà mạng và dấu vết lỗi (Traces/Logs) được đẩy trực tiếp về SigNoz qua giao thức OTLP để theo dõi và cảnh báo.

**1.4. Quản lý Mẫu động (Templates) và Chiến dịch hàng loạt (Broadcast - FR16)**

- Hỗ trợ lưu trữ mẫu nội dung thông báo đa ngôn ngữ (`vi`, `en`) cho Email và SMS với định danh duy nhất theo `(code, channel, locale)`, cho phép quản trị viên cập nhật linh hoạt mà không cần deploy lại mã nguồn.
- Ban tổ chức có thể tạo chiến dịch gửi thông tin hàng loạt (`broadcast_campaigns`) tới toàn bộ khách hàng có vé của sự kiện (thông báo dời giờ, hướng dẫn vào cổng, sơ đồ bãi đỗ xe) và theo dõi tiến độ gửi theo thời gian thực.

---

## 2. Kiến trúc luồng thông báo

```mermaid
---
config:
  layout: dagre
  theme: neutral
  look: classic
  flowchart:
    nodeSpacing: 100
    rankSpacing: 80
    curve: basis
    diagramPadding: 20
    wrappingWidth: 180
---
flowchart TD
    %% Thành phần
    User("Người dùng & Ban tổ chức<br/>Web App Next.js")
    Gateway("API Gateway<br/>Xác thực JWT & định tuyến")

    BookingService("Booking Service<br/>Đơn hàng & Giữ chỗ")
    PaymentService("Payment Service<br/>Thanh toán & Hoàn tiền")
    CatalogService("Catalog Service<br/>Sự kiện & Lịch diễn")
    TicketingService("Ticketing Service<br/>Phát hành vé")
    AnalyticsService("Analytics Service<br/>Quyết toán tài chính")

    NotificationService("Notification Service<br/>Điều phối thông báo")

    DB[("PostgreSQL<br/>notification_db")]

    KafkaBus("Kafka Event Bus<br/>ORDER_PAID, TICKET_ISSUED, REFUND_SUCCEEDED...")
    MailSmsProvider("Provider bên ngoài<br/>AWS SES / SendGrid / Twilio")

    %% Tương tác qua Event Bus
    BookingService -.->|Bắn event: ORDER_PAID| KafkaBus
    TicketingService -.->|Bắn event: TICKET_ISSUED| KafkaBus
    PaymentService -.->|Bắn event: REFUND_SUCCEEDED| KafkaBus
    CatalogService -.->|Bắn event: EVENT_RESCHEDULED| KafkaBus
    AnalyticsService -.->|Bắn event: SETTLEMENT_READY| KafkaBus

    KafkaBus -.->|Tiêu thụ sự kiện| NotificationService

    %% Tác vụ gửi và lưu trữ
    NotificationService -->|Lưu thông báo & cập nhật trạng thái| DB
    NotificationService -->|Gọi API gửi Email & SMS| MailSmsProvider

    %% Người dùng tương tác
    User -->|Xem thông báo quả chuông & Quản lý chiến dịch| Gateway
    Gateway -->|Định tuyến yêu cầu| NotificationService

    %% Màu nền nhạt, viền rõ
    classDef client fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px,color:#01579b;
    classDef gateway fill:#fff3e0,stroke:#ff9800,stroke-width:2px,color:#e65100;
    classDef service fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef data fill:#f3e5f5,stroke:#9c27b0,stroke-width:2px,color:#4a148c;
    classDef external fill:#eceff1,stroke:#607d8b,stroke-width:2px,color:#263238;

    class User client;
    class Gateway gateway;
    class BookingService,PaymentService,CatalogService,TicketingService,AnalyticsService,NotificationService service;
    class DB data;
    class KafkaBus,MailSmsProvider external;
```

---

## 3. Phân hệ Quản lý Mẫu & Chiến dịch Thông báo (PostgreSQL)

**3.1. Bảng notification_templates (Mẫu thông báo đa kênh, đa ngôn ngữ)**

Lưu trữ nội dung mẫu cho Email và SMS với cú pháp biến động (Placeholders như `{{customer_name}}`, `{{order_code}}`, `{{event_title}}`, `{{total_amount}}`), phục vụ render nội dung cá nhân hóa.
```sql
CREATE TABLE notification_templates (
  id uuid PRIMARY KEY,
  code varchar(100) NOT NULL,                 -- Mã định danh mẫu: ORDER_CONFIRMED, TICKET_ISSUED, REFUND_COMPLETED, EVENT_REMINDER_24H, SETTLEMENT_READY
  channel varchar(20) NOT NULL,               -- Kênh gửi: EMAIL, SMS
  locale varchar(10) NOT NULL DEFAULT 'vi',   -- Ngôn ngữ mẫu: vi, en
  subject varchar(255),                       -- Tiêu đề thông báo (dành cho Email)
  body text NOT NULL,                         -- Nội dung mẫu (HTML cho Email hoặc Text không dấu cho SMS)
  description varchar(255),                   -- Diễn giải mục đích sử dụng mẫu
  created_at timestamptz DEFAULT NOW(),
  updated_at timestamptz DEFAULT NOW(),
  
  CONSTRAINT uq_template_code_channel_locale UNIQUE (code, channel, locale)
);
```

**3.2. Bảng broadcast_campaigns (Chiến dịch thông báo hàng loạt của Ban tổ chức - Phục vụ FR16)**

Quản lý các đợt phát thông tin hàng loạt của Ban tổ chức gửi đến toàn bộ người mua vé của sự kiện hoặc suất diễn (thông báo đổi giờ, hướng dẫn đường đi, quy định mang vật dụng).
```sql
CREATE TABLE broadcast_campaigns (
  id uuid PRIMARY KEY,
  org_id uuid NOT NULL,                       -- Snapshot Reference ID ban tổ chức gửi tin
  event_id uuid NOT NULL,                     -- Snapshot Reference ID sự kiện
  session_id uuid,                            -- Snapshot Reference ID suất diễn (NULL nếu gửi cho toàn bộ sự kiện)
  created_by uuid NOT NULL,                   -- Snapshot Reference ID tài khoản nhân sự BTC tạo chiến dịch
  channel varchar(20) NOT NULL DEFAULT 'EMAIL', -- EMAIL, SMS
  
  -- Nội dung thông báo
  title varchar(255) NOT NULL,                -- Tên chiến dịch quản lý nội bộ của ban tổ chức
  subject varchar(255),                       -- Tiêu đề email hiển thị tới người nhận
  content text NOT NULL,                      -- Nội dung thông báo chi tiết
  
  -- Tiến độ và trạng thái chiến dịch
  status varchar(50) NOT NULL DEFAULT 'DRAFT', -- DRAFT, SCHEDULED, PROCESSING, COMPLETED, CANCELLED, FAILED
  recipient_count int DEFAULT 0,              -- Tổng số lượng khách hàng dự kiến nhận tin
  sent_count int DEFAULT 0,                   -- Số lượng đã gửi thành công
  failed_count int DEFAULT 0,                 -- Số lượng gửi thất bại
  
  scheduled_at timestamptz,                   -- Thời điểm hẹn giờ gửi (nếu gửi theo lịch)
  started_at timestamptz,                     -- Thời điểm bắt đầu tiến trình gửi tin
  completed_at timestamptz,                   -- Thời điểm hoàn tất toàn bộ tiến trình
  created_at timestamptz DEFAULT NOW()
);

-- Index tra cứu chiến dịch theo sự kiện và trạng thái xử lý
CREATE INDEX idx_broadcast_campaigns_event ON broadcast_campaigns (event_id);
CREATE INDEX idx_broadcast_campaigns_status ON broadcast_campaigns (status);
```

---

## 4. Phân hệ Vận chuyển Thông báo ngoại vi & Retry (PostgreSQL)

**4.1. Bảng notifications (Hàng đợi & Lịch sử gửi Email/SMS)**

Lưu trữ từng thông điệp gửi tới đích danh từng khách hàng, quản lý trạng thái xử lý, điều phối Worker gửi tin ra bên ngoài và tự động thử lại khi gặp sự cố mạng hoặc nhà mạng từ chối.
```sql
CREATE TABLE notifications (
  id uuid PRIMARY KEY,
  campaign_id uuid REFERENCES broadcast_campaigns(id) ON DELETE SET NULL, -- Liên kết nếu thuộc chiến dịch hàng loạt
  template_code varchar(100),                 -- Mã template áp dụng (NULL nếu là nội dung tùy biến từ broadcast)
  recipient_account_id uuid,                  -- Snapshot Reference ID tài khoản người nhận (nếu có)
  recipient_address_enc varchar(255) NOT NULL,-- Địa chỉ nhận (Email hoặc SĐT) - đã mã hóa bảo mật thông tin cá nhân (PII)
  channel varchar(20) NOT NULL,               -- Kênh gửi: EMAIL, SMS
  
  -- Nguồn gốc kích hoạt
  event_type varchar(100),                    -- Tên sự kiện Kafka kích hoạt (VD: ORDER_PAID, EVENT_RESCHEDULED)
  ref_type varchar(50),                       -- Loại thực thể tham chiếu: ORDER, TICKET, EVENT, SETTLEMENT
  ref_id uuid,                                -- ID thực thể tham chiếu
  params jsonb,                               -- Dữ liệu động dạng JSON để inject vào template
  
  -- Quản lý tiến trình gửi & Cơ chế thử lại (Retry)
  status varchar(50) NOT NULL DEFAULT 'PENDING', -- PENDING, PROCESSING, SENT, FAILED, CANCELLED
  attempt_count int NOT NULL DEFAULT 0,       -- Số lần đã thử gọi API nhà mạng
  max_attempts int NOT NULL DEFAULT 3,        -- Giới hạn số lần thử lại tối đa
  next_retry_at timestamptz,                  -- Thời điểm thử lại tiếp theo (tính theo Exponential Backoff)
  sent_at timestamptz,                        -- Thời điểm gửi thành công thực tế
  
  -- Đối soát với Provider bên thứ ba (AWS SES / SendGrid / Twilio)
  provider_message_id varchar(100),           -- Mã định danh tin nhắn do Provider trả về
  last_error text,                            -- Thông điệp lỗi gần nhất nếu cuộc gọi thất bại
  created_at timestamptz DEFAULT NOW(),
  updated_at timestamptz DEFAULT NOW()
);

-- Index tối ưu cho tiến trình Worker quét các thông báo chờ gửi hoặc đến hạn retry
CREATE INDEX idx_notifications_worker_queue ON notifications (status, next_retry_at) 
  WHERE status IN ('PENDING', 'PROCESSING');

-- Index phục vụ tra cứu lịch sử gửi theo thực thể nghiệp vụ (chống gửi trùng)
CREATE INDEX idx_notifications_ref ON notifications (ref_type, ref_id);
CREATE INDEX idx_notifications_campaign ON notifications (campaign_id);
```

---

## 5. Phân hệ Thông báo hiển thị trong ứng dụng (PostgreSQL)

**5.1. Bảng in_app_notifications (Hòm thư thông báo quả chuông trên Web App)**

Lưu trữ danh sách thông báo hiển thị tại góc trên thanh điều hướng Web App cho người dùng (Người mua, Ban tổ chức, Quản trị viên). Được tối ưu chuyên biệt cho thao tác đọc tin tức thì và đếm số lượng chưa đọc.
```sql
CREATE TABLE in_app_notifications (
  id uuid PRIMARY KEY,
  account_id uuid NOT NULL,                   -- Snapshot Reference ID tài khoản người nhận (lấy từ JWT token)
  type varchar(50) NOT NULL,                  -- Phân loại: ORDER, EVENT, SYSTEM, PAYOUT
  title varchar(255) NOT NULL,                -- Tiêu đề ngắn gọn hiển thị trong danh sách dropdown
  body text NOT NULL,                         -- Nội dung chi tiết tóm tắt
  link_url varchar(255),                      -- Đường dẫn điều hướng khi người dùng nhấn vào thông báo (VD: /my-tickets/123)
  
  -- Tham chiếu thực thể gốc
  ref_type varchar(50),                       -- Loại tham chiếu: ORDER, EVENT, SETTLEMENT
  ref_id uuid,                                -- ID tham chiếu gốc
  
  read_at timestamptz,                        -- Thời điểm người dùng đã đọc (NULL biểu thị chưa đọc)
  created_at timestamptz DEFAULT NOW()
);

-- Partial Index cực nhẹ tối ưu đếm số thông báo chưa đọc (Unread badge count)
CREATE INDEX idx_in_app_unread_count ON in_app_notifications (account_id) 
  WHERE read_at IS NULL;

-- Index phân trang danh sách thông báo mới nhất theo người dùng
CREATE INDEX idx_in_app_account_created ON in_app_notifications (account_id, created_at DESC);
```

