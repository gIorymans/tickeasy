# Thiết kế cơ sở dữ liệu Payment Service

> Tài liệu thiết kế CSDL cho Payment Service (PostgreSQL). Quản lý cấu hình phương thức thanh toán, khởi tạo giao dịch qua provider sandbox, lưu vết webhook/IPN và xử lý hoàn tiền.

---

## 1. Nguyên lý thiết kế

**1.1. Kiến trúc đa cổng thanh toán**

Payment Service được thiết kế để hỗ trợ nhiều provider như `VNPAY`, `MOMO` hoặc provider giả lập. Trong phạm vi ĐATN, team có thể seed dữ liệu bằng VNPay sandbox để demo nhanh, nhưng schema và flow không khóa cứng vào một provider duy nhất.

**1.2. Idempotency và Lưu vết Webhook IPN**

Cổng thanh toán bên thứ ba có thể gửi callback hoặc IPN nhiều lần khi xảy ra độ trễ mạng. Toàn bộ dữ liệu callback được lưu vào bảng `payment_webhooks` dưới dạng cấu trúc linh hoạt (`jsonb`), xác thực chữ ký số theo từng provider (`signature_valid`) để chống giả mạo và ngăn chặn xử lý trùng lặp giao dịch.

**1.3. Phân định ranh giới nghiệp vụ (Service Boundary)**

Payment Service chỉ quản lý luồng tiền vào (thanh toán) và dòng tiền ra (hoàn tiền) cùng các loại phí phát sinh từ cổng. Chi tiết về từng vé, chính sách hoàn hủy hay phân bổ chỗ ngồi do Booking Service quản lý; Payment Service chỉ tiếp nhận số tiền thanh toán hoặc số tiền hoàn của cả giao dịch. Lịch sử thay đổi trạng thái được giám sát qua SigNoz (OTLP) thay vì lưu trữ các bảng lịch sử phân mảnh.

**1.4. Phí cổng thanh toán**

Trong phạm vi ĐATN, phí cổng được giả lập theo cấu hình sandbox và xem như bị khấu trừ ngay trên từng giao dịch. Payment Service lưu cả số tiền người mua thanh toán (`amount`), phí cổng (`gateway_fee_amount`) và số tiền nền tảng thực nhận sau khi trừ phí (`net_amount`). Không triển khai đối soát file provider trong scope hiện tại; số liệu payment/refund đã ghi nhận nội bộ là nguồn dữ liệu để Analytics tính settlement và công nợ.

---

## 2. Kiến trúc luồng thanh toán và hoàn tiền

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
    Buyer("Người mua<br/>Web / Mobile App")
    Gateway("API Gateway<br/>Định tuyến yêu cầu")
    BookingService("Booking Service<br/>Quản lý đơn hàng")
    PaymentService("Payment Service<br/>Xử lý thanh toán & hoàn tiền")

    DB[("PostgreSQL<br/>payment_db")]

    Provider("Payment Provider<br/>VNPay / MoMo / giả lập")

    %% Tương tác
    Buyer -->|Chọn phương thức & thanh toán| Gateway
    Gateway -->|Tạo yêu cầu thanh toán| PaymentService
    PaymentService -->|Lưu giao dịch| DB
    PaymentService -->|Khởi tạo thanh toán| Provider

    Provider -.->|Gọi Webhook / IPN| PaymentService

    PaymentService -.->|Bắn event Kafka: PAYMENT_SUCCEEDED / REFUND_SUCCEEDED| BookingService

    %% Màu nền nhạt, viền rõ
    classDef client fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px,color:#01579b;
    classDef gateway fill:#fff3e0,stroke:#ff9800,stroke-width:2px,color:#e65100;
    classDef service fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef data fill:#f3e5f5,stroke:#9c27b0,stroke-width:2px,color:#4a148c;
    classDef external fill:#eceff1,stroke:#607d8b,stroke-width:2px,color:#263238;

    class Buyer client;
    class Gateway gateway;
    class BookingService,PaymentService service;
    class DB data;
    class Provider external;
```

---

## 3. Danh mục Phương thức thanh toán

**3.1. Bảng payment_methods (Cấu hình phương thức thanh toán)**

Lưu trữ danh sách các phương thức thanh toán được kích hoạt trên hệ thống. Trong ĐATN, có thể seed một phương thức VNPay sandbox để demo, nhưng vẫn giữ cấu trúc đa provider.
```sql
CREATE TABLE payment_methods (
  code varchar(50) PRIMARY KEY,
  provider varchar(50) NOT NULL, -- VNPAY, MOMO, FAKE_PROVIDER
  display_name varchar(100) NOT NULL,
  icon_url varchar(255),
  display_order int DEFAULT 0,
  is_active boolean DEFAULT true
);
```

---

## 4. Hệ thống Giao dịch thanh toán

**4.1. Bảng payment_transactions (Giao dịch thanh toán chính)**

Lưu trữ phiên thanh toán từ lúc tạo liên kết thanh toán (`pay_url`) cho đến khi hoàn tất hoặc hết hạn.
```sql
CREATE TABLE payment_transactions (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL, -- Snapshot Reference ID từ Booking Service
  buyer_account_id uuid NOT NULL, -- Reference ID từ Identity Service
  method_code varchar(50) NOT NULL REFERENCES payment_methods(code),
  provider varchar(50) NOT NULL, -- VNPAY, MOMO, FAKE_PROVIDER
  amount bigint NOT NULL, -- Số tiền người mua thanh toán
  gateway_fee_amount bigint DEFAULT 0, -- Phí cổng sandbox giả lập / production lấy từ provider
  net_amount bigint NOT NULL, -- amount - gateway_fee_amount
  currency varchar(10) DEFAULT 'VND',
  status varchar(50) NOT NULL, -- PENDING, SUCCESS, FAILED, CANCELLED, EXPIRED
  provider_trans_id varchar(100), -- Mã giao dịch do provider cấp
  pay_url text, -- Đường dẫn thanh toán hoặc mã QR hiển thị cho khách
  idempotency_key varchar(255) UNIQUE, -- Khóa chống tạo trùng lặp giao dịch
  failure_reason varchar(255), -- Chi tiết lý do thất bại nếu có
  expires_at timestamptz, -- Thời điểm hết hạn phiên thanh toán
  paid_at timestamptz,
  created_at timestamptz DEFAULT NOW()
);

-- Index chống ghi nhận trùng lặp giao dịch thành công từ cùng một nhà cung cấp
CREATE UNIQUE INDEX idx_provider_trans ON payment_transactions (provider, provider_trans_id)
WHERE provider_trans_id IS NOT NULL;
```

---

## 5. Lưu vết Webhook và IPN

**5.1. Bảng payment_webhooks (Nhật ký callback & IPN)**

Lưu vết toàn bộ payload thô gửi về từ provider. Mỗi provider có định dạng payload và thuật toán xác thực chữ ký riêng.
```sql
CREATE TABLE payment_webhooks (
  id uuid PRIMARY KEY,
  transaction_id uuid REFERENCES payment_transactions(id),
  provider varchar(50) NOT NULL,
  provider_event_id varchar(100), -- ID callback/IPN của provider
  raw_payload jsonb NOT NULL, -- Payload gốc lưu dạng JSON để kiểm tra truy vết
  signature_valid boolean NOT NULL, -- Kết quả xác thực chữ ký số HMAC
  processed boolean DEFAULT false, -- Đánh dấu đã xử lý cập nhật đơn và bắn sự kiện Kafka
  received_at timestamptz DEFAULT NOW()
);
```

---

## 6. Quản lý Hoàn tiền

**6.1. Bảng refunds (Giao dịch hoàn tiền)**

Ghi nhận các lệnh hoàn tiền qua provider đang bật khi người mua hủy vé hợp lệ hoặc ban tổ chức hủy sự kiện.
```sql
CREATE TABLE refunds (
  id uuid PRIMARY KEY,
  transaction_id uuid NOT NULL REFERENCES payment_transactions(id),
  order_id uuid NOT NULL, -- Snapshot Reference ID từ Booking Service
  provider varchar(50) NOT NULL,
  refund_amount bigint NOT NULL, -- Số tiền thực tế hoàn lại cho người mua
  gateway_fee_amount bigint DEFAULT 0, -- Phí cổng thu cho lệnh hoàn nếu có
  net_refund_amount bigint NOT NULL, -- refund_amount + gateway_fee_amount là chi phí tiền ra của nền tảng
  status varchar(50) NOT NULL, -- PENDING, SUCCESS, FAILED
  provider_refund_id varchar(100), -- Mã hoàn tiền do đối tác phản hồi
  reason varchar(255), -- Lý do hoàn tiền
  created_at timestamptz DEFAULT NOW(),
  completed_at timestamptz
);
```

---

## 7. Ranh giới không triển khai trong phạm vi hiện tại

**7.1. Đối soát file provider**

Payment Service không lưu bảng đối soát file provider và không có luồng admin upload CSV/Excel để so khớp với `payment_transactions` hoặc `refunds`.

Trong scope hiện tại, hệ thống tin vào webhook/IPN đã xác thực chữ ký, `provider_trans_id`, `provider_refund_id`, idempotency key và dữ liệu phí cổng đã snapshot trên từng giao dịch. Nếu sau này đi production thật với đối tác thanh toán, có thể bổ sung module đối soát provider riêng mà không làm thay đổi bảng payment/refund cốt lõi.

