# Thiết kế cơ sở dữ liệu Ticketing Service

> Tài liệu thiết kế CSDL cho Ticketing Service (PostgreSQL & Redis). Quản lý phát hành vé điện tử sau thanh toán, xác thực mã QR động, lịch sử soát vé tại cổng và cơ chế tìm vé, check-in thủ công cho nhân viên.

---

## 1. Nguyên lý thiết kế

**1.1. Phân định ranh giới nghiệp vụ (Service Boundary)**

Ticketing Service chịu trách nhiệm toàn bộ vòng đời của vé điện tử (E-Ticket) sau khi thanh toán và quy trình kiểm soát check-in tại cổng sự kiện. Toàn bộ logic về giỏ hàng, khuyến mãi, tính tiền và thanh toán do Booking Service và Payment Service quản lý. Ticketing Service tiếp nhận sự kiện `ORDER_PAID` thông qua Kafka để phát hành vé, sau đó phát sự kiện `TICKET_ISSUED` để Notification Service gửi vé cho người mua.

**1.2. Tinh gọn thực thể & Loại bỏ bảng đồng bộ chéo**

Loại bỏ hoàn toàn các bảng `ref_events`, `ref_sessions`, `ref_staff_event_access` cồng kềnh. Thông tin sự kiện và suất diễn được lưu snapshot trực tiếp dưới dạng các trường định danh `event_id`, `session_id`, `ticket_class_name`, `seat_label`. Việc phân quyền nhân viên soát vé được xác thực thông qua JWT token do Identity Service cấp tại API Gateway.

**1.3. Hỗ trợ đa kênh check-in & Tìm kiếm thủ công**

Hệ thống hỗ trợ song song hai hình thức check-in tại cổng:
- Khách hàng có điện thoại: Quét mã QR động với chuỗi bảo mật `qr_secret_hash` chống chụp màn hình và gian lận vé.
- Khách hàng quên điện thoại, hết pin hoặc mất mạng: Nhân viên soát vé tìm kiếm nhanh theo Số điện thoại hoặc Email người mua và bấm check-in thủ công trực tiếp trên Scanner App.

**1.4. Cơ chế đồng bộ Offline (First-Scan-Wins) & Bộ đếm Realtime (Redis)**

- Scanner App (Flutter) lưu trữ tạm thời lượt quét vào SQLite trên thiết bị khi mất mạng. Khi có mạng trở lại, ứng dụng đẩy đồng bộ theo lô kèm `sync_batch_id`. Xử lý xung đột theo quy tắc "First-Scan-Wins" căn cứ vào thời điểm quét thực tế (`scanned_at`).
- Sử dụng Redis để quản lý bộ đếm số lượng khách đã check-in theo suất diễn (`checkin_count:{sessionId}`) phục vụ hiển thị báo cáo realtime cho ban tổ chức mà không làm nghẽn PostgreSQL.

---

## 2. Kiến trúc luồng phát hành và soát vé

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
    Staff("Nhân viên soát vé<br/>Scanner App Flutter")
    Buyer("Người mua vé<br/>Web / Mobile App")

    Gateway("API Gateway<br/>Xác thực JWT & định tuyến")

    BookingService("Booking Service<br/>Quản lý đơn hàng")
    TicketingService("Ticketing Service<br/>Quản lý vé & Check-in")

    DB[("PostgreSQL<br/>ticketing_db")]
    Cache[("Redis<br/>Bộ đếm check-in")]

    KafkaBus("Kafka Event Bus<br/>ORDER_PAID, TICKET_ISSUED")

    %% Tương tác
    BookingService -.->|Bắn sự kiện: ORDER_PAID| KafkaBus
    KafkaBus -.->|Tiêu thụ sự kiện & phát hành vé| TicketingService
    TicketingService -.->|Bắn sự kiện: TICKET_ISSUED| KafkaBus

    Buyer -->|Xem mã QR vé điện tử| Gateway
    Staff -->|Quét QR / Tìm kiếm SĐT check-in| Gateway

    Gateway -->|Định tuyến yêu cầu| TicketingService

    TicketingService -->|Lưu & đối chiếu vé| DB
    TicketingService <-->|Tăng bộ đếm check-in realtime| Cache

    %% Màu nền nhạt, viền rõ
    classDef client fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px,color:#01579b;
    classDef gateway fill:#fff3e0,stroke:#ff9800,stroke-width:2px,color:#e65100;
    classDef service fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef data fill:#f3e5f5,stroke:#9c27b0,stroke-width:2px,color:#4a148c;
    classDef external fill:#eceff1,stroke:#607d8b,stroke-width:2px,color:#263238;

    class Staff,Buyer client;
    class Gateway gateway;
    class BookingService,TicketingService service;
    class DB,Cache data;
    class KafkaBus external;
```

---

## 3. Hệ thống Vé điện tử (PostgreSQL)

**3.1. Bảng tickets (Vé điện tử chính thức)**

Lưu trữ thông tin chi tiết từng chiếc vé đã phát hành, khóa bảo mật QR và thông tin liên hệ của khách hàng phục vụ tra cứu thủ công.
```sql
CREATE TABLE tickets (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL,                 -- Snapshot Reference ID từ Booking Service
  order_item_id uuid NOT NULL,            -- Snapshot Reference ID chi tiết vé
  event_id uuid NOT NULL,                 -- Snapshot Reference ID sự kiện
  session_id uuid NOT NULL,               -- Snapshot Reference ID suất diễn
  ticket_class_name varchar(100),         -- Snapshot tên hạng vé (VIP, GA...) lúc mua
  seat_label varchar(50),                 -- Snapshot số ghế (A1, B2...) lúc mua
  
  -- Thông tin khách hàng phục vụ tìm kiếm thủ công khi quên/hết pin điện thoại
  customer_name varchar(255),             -- Họ tên người nhận vé
  customer_phone varchar(50) NOT NULL,    -- SĐT người nhận vé (Khóa tra cứu chính)
  customer_email varchar(255),            -- Email người nhận vé (Khóa tra cứu phụ)
  
  -- Bảo mật & Trạng thái vé
  qr_secret_hash varchar(255) NOT NULL,   -- Mã hash bí mật để sinh/kiểm tra QR động
  status varchar(50) NOT NULL DEFAULT 'VALID', -- VALID, CHECKED_IN, VOIDED
  
  issued_at timestamptz DEFAULT NOW(),
  checked_in_at timestamptz               -- Thời điểm check-in thành công đầu tiên
);

-- Index tối ưu tra cứu tức thì khi nhân viên tìm vé theo SĐT hoặc Email
CREATE INDEX idx_tickets_session_phone ON tickets (session_id, customer_phone);
CREATE INDEX idx_tickets_session_email ON tickets (session_id, customer_email);
CREATE INDEX idx_tickets_order ON tickets (order_id);
```

---

## 4. Quản lý Soát vé và Lịch sử Check-in (PostgreSQL)

**4.1. Bảng checkin_scans (Nhật ký lượt quét và check-in tại cổng)**

Ghi nhận kết quả của mọi lần kiểm tra vé (cả quét mã QR và check-in thủ công), phục vụ truy vết check-in, xử lý đồng bộ offline và thống kê.
```sql
CREATE TABLE checkin_scans (
  id uuid PRIMARY KEY,
  ticket_id uuid NOT NULL REFERENCES tickets(id),
  staff_account_id uuid NOT NULL,         -- Nhân viên thực hiện quét/check-in (lấy từ JWT)
  gate_name varchar(50),                  -- Cổng soát vé (Cổng A, Cổng B, Khán đài VIP...)
  
  -- Hình thức check-in
  method varchar(20) NOT NULL DEFAULT 'QR_SCAN', -- QR_SCAN (Quét mã QR) hoặc MANUAL (Nhân viên tìm kiếm check-in hộ)
  
  scanned_at timestamptz NOT NULL,        -- Thời điểm quét thực tế tại thiết bị (dùng cho First-Scan-Wins)
  result varchar(50) NOT NULL,            -- ACCEPTED, ALREADY_CHECKED_IN, WRONG_SESSION, INVALID...
  sync_batch_id varchar(100),             -- Mã lô đồng bộ offline nếu gửi dữ liệu sau khi mất mạng
  created_at timestamptz DEFAULT NOW()
);

-- Index tối ưu xử lý tranh chấp First-Scan-Wins và đồng bộ theo lô
CREATE INDEX idx_checkin_scans_ticket ON checkin_scans (ticket_id, scanned_at);
CREATE INDEX idx_checkin_scans_batch ON checkin_scans (sync_batch_id);
```

---

## 5. Quản lý Bộ đếm Check-in thời gian thực (Redis)

**5.1. Cấu trúc Cache & Bộ đếm Realtime**

Sử dụng Redis làm bộ đếm tốc độ cao để hiển thị tình trạng khách vào cổng theo thời gian thực cho ban tổ chức mà không cần quét bảng `checkin_scans`:
- **Tổng số vé đã check-in theo suất:** Key `checkin_count:{sessionId}` -> Tăng nguyên tử (INCR) mỗi khi có lượt check-in thành công (`result = 'ACCEPTED'`).
- **Số khách theo từng cổng:** Key `checkin_gate_count:{sessionId}:{gateName}` -> Thống kê lưu lượng khách đi qua từng cổng soát vé.

