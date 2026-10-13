# Thiết kế cơ sở dữ liệu Analytics Service

> Tài liệu thiết kế CSDL cho Analytics Service (PostgreSQL). Quản lý phiên quyết toán doanh thu, lưu vết giải ngân chuyển khoản cho ban tổ chức và tổng hợp số liệu báo cáo, biểu đồ dashboard trực quan cho ban tổ chức và quản trị nền tảng.

---

## 1. Nguyên lý thiết kế

**1.1. Phân định ranh giới nghiệp vụ (Service Boundary)**

Analytics Service chịu trách nhiệm hai bài toán cốt lõi trong hệ sinh thái Tickeasy:
- Tổng hợp số liệu kinh doanh: Tiêu thụ các sự kiện nghiệp vụ từ Kafka (thanh toán đơn hàng thành công, hoàn tiền vé, soát vé tại cổng) để cập nhật các bảng chỉ số đọc nhanh (Read-Models) phục vụ tức thì cho Dashboard của Ban tổ chức và Admin.
- Quyết toán và giải ngân (Settlement & Payout): Chốt số liệu tài chính sau khi sự kiện kết thúc, tính toán doanh thu ròng của Ban tổ chức và lưu vết quá trình chuyển khoản giải ngân. Toàn bộ luồng thanh toán tiền vào của người mua do Payment Service phụ trách qua provider đang bật; Analytics Service nhận sự kiện thanh toán/hoàn tiền để cập nhật dashboard và lập settlement theo số liệu nội bộ đã ghi nhận.

**1.2. Mô hình tài khoản tạm giữ & Quy trình giải ngân cho BTC**

Nền tảng giữ 100% tiền bán vé trong tài khoản Merchant cho đến khi sự kiện kết thúc (sau mốc D). Đến mốc D+3, hệ thống tự động gom dữ liệu để lập phiên quyết toán (`settlements`) và chi tiết bảng kê (`settlement_lines`). Admin nền tảng kiểm tra số liệu, thực hiện chuyển khoản giải ngân ngoài hệ thống cho ban tổ chức (chậm nhất D+15), và ghi nhận từng lần chuyển khoản vào `settlement_payouts`. Trường hợp sự kiện bị hủy phải hoàn 100% tiền thực trả cho khách, ban tổ chức phải đền bù chi phí cổng thanh toán phát sinh; khoản đền bù này được ghi nhận vào `organizer_debts`.

**1.3. Tinh gọn thực thể & Tối ưu truy vấn Dashboard**

Loại bỏ hoàn toàn các bảng sao chép thực thể từ service khác (`ref_events`, `ref_organizations`) và các bảng sổ cái kế toán phức tạp. Dữ liệu báo cáo được tổ chức thành các bảng Read-Model chuyên biệt (`event_sales_daily`, `session_checkin_stats`, `platform_daily_stats`), cập nhật theo cơ chế cộng dồn (Upsert) từ Kafka. Nhờ đó, các API truy vấn biểu đồ phản hồi tức thì với độ trễ thấp mà không cần quét lại dữ liệu giao dịch chi tiết.

---

## 2. Kiến trúc luồng quyết toán và báo cáo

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
    Admin("Admin nền tảng<br/>Xem Dashboard & Duyệt chi")
    Organizer("Ban tổ chức<br/>Xem Dashboard & Biên bản")

    Gateway("API Gateway<br/>Xác thực JWT & định tuyến")

    PaymentService("Payment Service<br/>Thanh toán & hoàn tiền")
    BookingService("Booking Service<br/>Quản lý đơn hàng")
    TicketingService("Ticketing Service<br/>Soát vé cổng")
    AnalyticsService("Analytics Service<br/>Quyết toán & Báo cáo")

    DB[("PostgreSQL<br/>analytics_db")]

    KafkaBus("Kafka Event Bus<br/>PAYMENT_SUCCEEDED, REFUND_SUCCEEDED, ORDER_PAID, TICKET_CHECKED_IN")

    %% Tương tác
    PaymentService -.->|Bắn sự kiện: PAYMENT_SUCCEEDED, REFUND_SUCCEEDED| KafkaBus
    BookingService -.->|Bắn sự kiện: ORDER_PAID| KafkaBus
    TicketingService -.->|Bắn sự kiện: TICKET_CHECKED_IN| KafkaBus

    KafkaBus -.->|Tiêu thụ sự kiện & tổng hợp chỉ số| AnalyticsService

    Admin -->|Kéo Dashboard sàn & duyệt quyết toán| Gateway
    Organizer -->|Kéo Dashboard doanh thu & xem biên bản| Gateway
    Gateway -->|Định tuyến yêu cầu| AnalyticsService

    AnalyticsService -->|Lưu bảng quyết toán & chỉ số Dashboard| DB

    %% Màu nền nhạt, viền rõ
    classDef client fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px,color:#01579b;
    classDef gateway fill:#fff3e0,stroke:#ff9800,stroke-width:2px,color:#e65100;
    classDef service fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef data fill:#f3e5f5,stroke:#9c27b0,stroke-width:2px,color:#4a148c;
    classDef external fill:#eceff1,stroke:#607d8b,stroke-width:2px,color:#263238;

    class Admin,Organizer client;
    class Gateway gateway;
    class PaymentService,BookingService,TicketingService,AnalyticsService service;
    class DB data;
    class KafkaBus external;
```

---

## 3. Phân hệ Quyết toán & Giải ngân Ban tổ chức (Settlement)

**3.1. Bảng settlements (Phiên quyết toán doanh thu sự kiện)**

Lưu trữ phiên chốt tài chính cho từng sự kiện sau khi kết thúc. Bảng này chỉ lưu số liệu phải quyết toán; lịch sử thực chi cho BTC nằm ở `settlement_payouts`.
```sql
CREATE TABLE settlements (
  id uuid PRIMARY KEY,
  event_id uuid UNIQUE NOT NULL,              -- Snapshot Reference ID sự kiện (Mỗi sự kiện có 1 phiên quyết toán)
  org_id uuid NOT NULL,                       -- Snapshot Reference ID ban tổ chức nhận thanh toán
  status varchar(50) NOT NULL DEFAULT 'CALCULATED', -- CALCULATED, ON_HOLD, APPROVED, PARTIALLY_PAID, PAID, CANCELLED
  currency varchar(10) DEFAULT 'VND',
  
  -- Tổng hợp số liệu tài chính quyết toán
  gross_amount bigint NOT NULL DEFAULT 0,         -- Tổng doanh thu gộp bán vé (P)
  discount_amount bigint NOT NULL DEFAULT 0,      -- Tổng tiền giảm giá phân bổ trên vé
  platform_subsidy_amount bigint NOT NULL DEFAULT 0, -- Khoản sàn tài trợ/bù ngân sách marketing
  platform_fee_amount bigint NOT NULL DEFAULT 0,  -- Tổng phí nền tảng Tickeasy thu (P * Rpf)
  gateway_fee_amount bigint NOT NULL DEFAULT 0,   -- Tổng phí cổng thanh toán do provider thu/giả lập
  refunded_amount bigint NOT NULL DEFAULT 0,      -- Tổng tiền đã hoàn trả cho người mua
  org_net_amount bigint NOT NULL DEFAULT 0,       -- Doanh thu ròng ban tổ chức được nhận
  debt_amount bigint NOT NULL DEFAULT 0,          -- Khoản BTC phải bồi hoàn cho Tickeasy nếu có
  
  -- Tiến trình xử lý quyết toán
  calculated_at timestamptz DEFAULT NOW(),    -- Thời điểm hệ thống tự động lập báo cáo (mốc D+3)
  finalized_at timestamptz,                   -- Thời điểm admin duyệt chốt số liệu
  payout_due_at timestamptz,                  -- Hạn chót giải ngân theo thỏa thuận (chậm nhất D+15)
  on_hold_reason varchar(255),                -- Lý do tạm hoãn quyết toán (nếu có khiếu nại/tranh chấp)

  note text,                                  -- Ghi chú của kế toán
  created_at timestamptz DEFAULT NOW()
);

-- Index tra cứu danh sách phiên quyết toán theo trạng thái và ban tổ chức
CREATE INDEX idx_settlements_status ON settlements (status);
CREATE INDEX idx_settlements_org ON settlements (org_id);
```

**3.2. Bảng settlement_lines (Bảng kê chi tiết khoản mục quyết toán)**

Lưu trữ danh sách các khoản mục chi tiết cấu thành nên số tiền quyết toán, phục vụ xuất biên bản quyết toán (PDF/Excel) gửi cho ban tổ chức.
```sql
CREATE TABLE settlement_lines (
  id uuid PRIMARY KEY,
  settlement_id uuid NOT NULL REFERENCES settlements(id) ON DELETE CASCADE,
  item_type varchar(50) NOT NULL,             -- TICKET_SALE, ORGANIZER_FUNDED_DISCOUNT, PLATFORM_FUNDED_DISCOUNT, PLATFORM_MARKETING_SUBSIDY, PLATFORM_FEE, GATEWAY_PAYMENT_FEE, GATEWAY_REFUND_FEE, REFUND_TO_BUYER, EVENT_CANCEL_DEBT, ADJUSTMENT
  ticket_class_id uuid,                       -- Snapshot Reference ID hạng vé
  ticket_class_name varchar(100),             -- Tên hạng vé (nếu là dòng doanh thu vé)
  quantity int DEFAULT 0,                     -- Số lượng vé tương ứng
  unit_price bigint DEFAULT 0,                -- Đơn giá vé tương ứng
  amount bigint NOT NULL,                     -- Tổng số tiền (số dương cho khoản nhận, số âm cho khoản khấu trừ)
  currency varchar(10) DEFAULT 'VND',
  description varchar(255)                    -- Diễn giải chi tiết dòng mục trên biên bản
);

CREATE INDEX idx_settlement_lines_settlement ON settlement_lines (settlement_id);
```

**3.3. Bảng settlement_payouts (Lịch sử chi trả cho BTC)**

Lưu từng lần admin hoặc kế toán ghi nhận đã chuyển khoản ngân hàng thành công cho BTC ngoài hệ thống.
```sql
CREATE TABLE settlement_payouts (
  id uuid PRIMARY KEY,
  settlement_id uuid NOT NULL REFERENCES settlements(id) ON DELETE CASCADE,
  amount bigint NOT NULL,
  currency varchar(10) DEFAULT 'VND',
  bank_code varchar(50),
  bank_account_no_enc varchar(255),
  bank_account_holder varchar(255),
  bank_trans_ref varchar(100) NOT NULL,
  proof_file_key varchar(255),
  paid_at timestamptz NOT NULL,
  recorded_by uuid NOT NULL,
  recorded_at timestamptz DEFAULT NOW(),
  note text
);

CREATE INDEX idx_settlement_payouts_settlement ON settlement_payouts (settlement_id);
CREATE UNIQUE INDEX idx_settlement_payouts_bank_ref ON settlement_payouts (bank_trans_ref);
```

> `settlements.status` chuyển sang `PARTIALLY_PAID` khi tổng payout thành công nhỏ hơn `org_net_amount`, và chuyển sang `PAID` khi tổng payout thành công đã trả đủ số tiền BTC được nhận.

**3.4. Bảng organizer_debts (Công nợ BTC với nền tảng)**

Lưu khoản BTC phải bồi hoàn cho Tickeasy, thường phát sinh khi BTC hủy sự kiện và nền tảng phải chịu phí cổng thanh toán/hoàn tiền.
```sql
CREATE TABLE organizer_debts (
  id uuid PRIMARY KEY,
  settlement_id uuid REFERENCES settlements(id),
  org_id uuid NOT NULL,
  event_id uuid NOT NULL,
  amount bigint NOT NULL,
  currency varchar(10) DEFAULT 'VND',
  reason varchar(100) NOT NULL,               -- EVENT_CANCELLED_GATEWAY_FEE_COMPENSATION, ADJUSTMENT
  status varchar(50) NOT NULL DEFAULT 'UNPAID', -- UNPAID, PARTIALLY_PAID, PAID, CANCELLED
  created_at timestamptz DEFAULT NOW(),
  settled_at timestamptz,
  note text
);

CREATE INDEX idx_organizer_debts_org ON organizer_debts (org_id, status);
CREATE INDEX idx_organizer_debts_event ON organizer_debts (event_id);
```

**3.5. Bảng organizer_debt_payments (Ghi nhận thu hồi công nợ)**

Lưu từng lần BTC thanh toán lại khoản công nợ cho Tickeasy ngoài hệ thống.
```sql
CREATE TABLE organizer_debt_payments (
  id uuid PRIMARY KEY,
  debt_id uuid NOT NULL REFERENCES organizer_debts(id) ON DELETE CASCADE,
  amount bigint NOT NULL,
  currency varchar(10) DEFAULT 'VND',
  bank_trans_ref varchar(100),
  paid_at timestamptz NOT NULL,
  recorded_by uuid NOT NULL,
  recorded_at timestamptz DEFAULT NOW(),
  note text
);

CREATE INDEX idx_organizer_debt_payments_debt ON organizer_debt_payments (debt_id);
```

**3.6. Bảng inbox_events (Chống xử lý trùng Kafka event)**

Lưu dấu các event đã xử lý để đảm bảo các bảng dashboard và quyết toán không bị cộng dồn trùng khi Kafka gửi lại message.
```sql
CREATE TABLE inbox_events (
  consumer varchar(100) NOT NULL,
  event_id uuid NOT NULL,
  event_type varchar(100) NOT NULL,
  received_at timestamptz DEFAULT NOW(),
  processed_at timestamptz,
  PRIMARY KEY (consumer, event_id)
);
```

---

## 4. Phân hệ Báo cáo & Dashboard Ban tổ chức (Organizer Analytics)

**4.1. Bảng event_sales_daily (Thống kê doanh thu và vé bán theo ngày - Phục vụ FR37)**

Bảng Read-Model tổng hợp số lượng vé bán, vé hoàn và doanh thu theo từng ngày của từng hạng vé, giúp Frontend vẽ ngay biểu đồ đường (Line chart) hoặc biểu đồ cột (Bar chart) tăng trưởng bán vé.
```sql
CREATE TABLE event_sales_daily (
  event_id uuid NOT NULL,                     -- Snapshot Reference ID sự kiện
  ticket_class_id uuid NOT NULL,              -- Snapshot Reference ID hạng vé
  sales_date date NOT NULL,                   -- Ngày ghi nhận số liệu
  ticket_class_name varchar(100),             -- Tên hạng vé (VIP, GA...) để hiển thị trực tiếp
  tickets_sold int DEFAULT 0,                 -- Số vé bán thành công trong ngày
  tickets_refunded int DEFAULT 0,             -- Số vé bị hoàn hủy trong ngày
  gross_amount bigint DEFAULT 0,              -- Doanh thu gộp trong ngày
  refunded_amount bigint DEFAULT 0,           -- Số tiền hoàn trong ngày
  net_amount bigint DEFAULT 0,                -- Doanh thu thực tế trong ngày (gross - refund)
  currency varchar(10) DEFAULT 'VND',
  updated_at timestamptz DEFAULT NOW(),
  PRIMARY KEY (event_id, ticket_class_id, sales_date)
);

CREATE INDEX idx_event_sales_daily_date ON event_sales_daily (event_id, sales_date);
```

**4.2. Bảng session_checkin_stats (Thống kê tỷ lệ check-in theo suất diễn - Phục vụ FR37)**

Bảng Read-Model lưu trữ tổng lượng vé phát hành và số lượt check-in thành công theo từng suất diễn, giúp hiển thị thẻ phần trăm check-in (ví dụ: 85% - 4.250 / 5.000 khách) trên Dashboard của ban tổ chức.
```sql
CREATE TABLE session_checkin_stats (
  session_id uuid PRIMARY KEY,                -- Snapshot Reference ID suất diễn
  event_id uuid NOT NULL,                     -- Snapshot Reference ID sự kiện
  total_tickets int DEFAULT 0,                -- Tổng số vé đã phát hành thành công của suất
  checked_in_tickets int DEFAULT 0,           -- Số vé đã quét vào cổng thành công
  updated_at timestamptz DEFAULT NOW()
);

CREATE INDEX idx_session_checkin_event ON session_checkin_stats (event_id);
```

---

## 5. Phân hệ Báo cáo & Dashboard Quản trị nền tảng (Platform Analytics)

**5.1. Bảng platform_daily_stats (Chỉ số kinh doanh vĩ mô toàn sàn - Phục vụ FR06)**

Bảng Read-Model tổng hợp các chỉ số hoạt động toàn hệ thống theo từng ngày, phục vụ các thẻ KPI (GMV, số đơn hàng, doanh thu phí sàn) trên Admin Dashboard.
```sql
CREATE TABLE platform_daily_stats (
  report_date date PRIMARY KEY,               -- Ngày thống kê báo cáo
  gmv bigint DEFAULT 0,                       -- Tổng giá trị giao dịch toàn sàn (Gross Merchandise Volume)
  total_orders int DEFAULT 0,                 -- Tổng số đơn hàng thanh toán thành công
  tickets_sold int DEFAULT 0,                 -- Tổng số vé bán thành công
  tickets_refunded int DEFAULT 0,             -- Tổng số vé bị hoàn trả
  platform_fee_revenue bigint DEFAULT 0,      -- Tổng doanh thu phí nền tảng thu được
  new_organizers_count int DEFAULT 0,         -- Số lượng ban tổ chức mới tham gia sàn
  new_events_count int DEFAULT 0,             -- Số lượng sự kiện mới được tạo
  updated_at timestamptz DEFAULT NOW()
);
```

