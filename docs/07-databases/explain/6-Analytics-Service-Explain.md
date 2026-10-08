# Tài liệu Database - Analytics Service

## 1. Tổng quan
* **Mục đích:** Khác với tên gọi đơn thuần là "Analytics", Service này chịu trách nhiệm lớn nhất như một **Financial Ledger (Sổ cái tài chính)** và **Settlement (Quyết toán)**. Mọi dòng tiền (mua vé, hoàn tiền, thu phí) đều hội tụ về đây. Từ dữ liệu Ledger bất biến, hệ thống tính toán để trả tiền cho Ban tổ chức (BTC) hoặc đòi nợ BTC. Các tính năng Analytics (Dashboard thống kê) chỉ là các bảng Read-model (Materialized View) được build ra từ luồng dữ liệu này.
* **Nhóm bảng chính:**
  - Nhóm Sổ cái Tài chính (ledger_entry_types, ledger_entries)
  - Nhóm Quyết toán (settlements, settlement_lines, settlement_payouts)
  - Nhóm Công nợ (organizer_debts, organizer_debt_payments)
  - Nhóm Thống kê & Báo cáo (event_sales_daily, session_checkin_stats, platform_daily_stats)
  - Nhóm System & Reference (ref_events, ref_organizations, outbox, inbox)

## 2. Quan hệ giữa các bảng
* **Cách đọc:** 
  1. Luồng Ledger: Nhận Kafka event -> Thêm dòng mới vào `ledger_entries`.
  2. Luồng Settlement: Sự kiện kết thúc -> Gom `ledger_entries` tính tổng -> Tạo `settlements` -> `settlement_lines` -> Chi tiền qua `settlement_payouts`.
* **UUID ngoại lai (External References):** Tuyệt đối không FK cross-service tới Catalog hay Identity.

## 3. Giải thích từng bảng
### Bảng `ref_events`
**Mục đích:** Snapshot dữ liệu cơ bản của Sự kiện từ Catalog.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `event_id` | `uuid` | Không | ID Sự kiện (Tham chiếu Catalog) |
| `org_id` | `uuid` | Có | ID Ban tổ chức (Tham chiếu Identity) |
| `name` | `varchar` | Có | Tên sự kiện / Tổ chức / Loại bút toán |
| `status` | `event_status` | Có | Trạng thái bản ghi (Sử dụng Enum) |
| `last_session_end_at` | `timestamptz` | Có | Thời điểm kết thúc của suất diễn cuối cùng (Mốc để chạy quyết toán) |

### Bảng `ref_organizations`
**Mục đích:** Snapshot dữ liệu Tổ chức từ Identity.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `org_id` | `uuid` | Không | ID Ban tổ chức (Tham chiếu Identity) |
| `display_name` | `varchar` | Có | Tên hiển thị của Ban tổ chức |
| `status` | `organization_status` | Có | Trạng thái bản ghi (Sử dụng Enum) |

### Bảng `ledger_entry_types`
**Mục đích:** Danh mục các loại bút toán (dòng tiền).

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `code` | `varchar` | Không | Mã phân loại dòng tiền (VD: PAYMENT, REFUND, PLATFORM_FEE) |
| `description` | `varchar` | Có | Ghi chú / Lý do |

### Bảng `ledger_entries`
**Mục đích:** Bảng Ledger cốt lõi (Sổ cái tài chính). Mọi giao dịch tiền bạc đều ghi vào đây dưới dạng Append-Only (Chỉ thêm mới).

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `entry_no` | `varchar` | Có | Mã số tham chiếu chứng từ (Sinh tự động cho mỗi bút toán) |
| `entry_type` | `varchar` | Không | Mã phân loại dòng tiền (VD: PAYMENT, REFUND, PLATFORM_FEE) |
| `org_id` | `uuid` | Không | ID Ban tổ chức (Tham chiếu Identity) |
| `event_id` | `uuid` | Không | ID Sự kiện (Tham chiếu Catalog) |
| `session_id` | `uuid` | Có | ID Suất diễn (Tham chiếu Catalog) |
| `order_id` | `uuid` | Có | ID Đơn hàng (Tham chiếu Booking) |
| `order_item_id` | `uuid` | Có | ID Vé trong đơn hàng (Tham chiếu Booking) |
| `payment_transaction_id` | `uuid` | Có | ID Giao dịch thanh toán (Tham chiếu Payment) |
| `refund_id` | `uuid` | Có | ID Yêu cầu hoàn tiền (Tham chiếu Payment) |
| `promotion_id` | `uuid` | Có | ID Khuyến mãi (Tham chiếu Booking) |
| `amount` | `bigint` | Không | Số tiền giao dịch (VND) |
| `currency` | `varchar` | Không | Đơn vị tiền tệ (Mặc định: VND) |
| `source_event_id` | `uuid` | Không | UUID gốc của sự kiện từ Kafka (để đảm bảo Idempotency) |
| `occurred_at` | `timestamptz` | Có | Thời điểm phát sinh giao dịch thực tế |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |
| `settlement_id` | `uuid` | Có | ID Phiên quyết toán |
| `metadata` | `jsonb` | Có | Dữ liệu JSON lưu trữ thông tin linh hoạt đi kèm |
| `source_event_id` | `[unique]` | Có | UUID gốc của sự kiện từ Kafka (để đảm bảo Idempotency) |

### Bảng `settlements`
**Mục đích:** Quản lý các Phiên quyết toán (chốt tiền chuyển trả cho Ban tổ chức) sau khi sự kiện kết thúc.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `event_id` | `uuid` | Không | ID Sự kiện (Tham chiếu Catalog) |
| `org_id` | `uuid` | Không | ID Ban tổ chức (Tham chiếu Identity) |
| `status` | `settlement_status` | Có | Trạng thái vòng đời phiên quyết toán (Enum) |
| `currency` | `varchar` | Có | Đơn vị tiền tệ (Mặc định: VND) |
| `d_date` | `date` | Có | Ngày báo cáo (VD: D+3 là 3 ngày sau khi sự kiện kết thúc) |
| `gross_amount` | `bigint` | Có | Tổng doanh thu gộp (VND) |
| `platform_fee_amount` | `bigint` | Có | Phí nền tảng Tickeasy thu (VND) |
| `gateway_fee_amount` | `bigint` | Có | Phí cổng thanh toán Momo/VNPay thu (VND) |
| `refunded_amount` | `bigint` | Có | Số tiền đã hoàn trả cho khách (VND) |
| `org_net_amount` | `bigint` | Có | Doanh thu ròng Ban tổ chức thực nhận (VND) |
| `calculated_at` | `timestamptz` | Có | Thời điểm hệ thống tính toán xong số liệu quyết toán |
| `report_generated_at` | `timestamptz` | Có | Thời điểm xuất báo cáo quyết toán |
| `finalized_at` | `timestamptz` | Có | Thời điểm chốt sổ quyết toán không đổi nữa |
| `payout_due_at` | `timestamptz` | Có | Hạn chót phải thanh toán tiền cho BTC |
| `on_hold_reason` | `varchar` | Có | Ghi chú / Lý do |

### Bảng `settlement_lines`
**Mục đích:** Chi tiết các khoản mục (Doanh thu bán vé, Trừ phí sàn, Trừ phí cổng...) cấu thành nên Phiên quyết toán.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `settlement_id` | `uuid` | Không | ID Phiên quyết toán |
| `entry_type` | `varchar` | Không | Mã phân loại dòng tiền (VD: PAYMENT, REFUND, PLATFORM_FEE) |
| `ticket_class_id` | `uuid` | Có | ID Hạng vé (Tham chiếu Catalog) |
| `description` | `varchar` | Có | Ghi chú / Lý do |
| `ticket_count` | `int` | Có | Số lượng vé |
| `unit_amount` | `bigint` | Có | Đơn giá của từng vé/hạng mục (VND) |
| `amount` | `bigint` | Không | Số tiền giao dịch (VND) |
| `currency` | `varchar` | Có | Đơn vị tiền tệ (Mặc định: VND) |

### Bảng `settlement_payouts`
**Mục đích:** Lịch sử thực hiện chuyển khoản (Payout) thanh toán cho Ban tổ chức.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `settlement_id` | `uuid` | Không | ID Phiên quyết toán |
| `status` | `payout_status` | Có | Trạng thái chuyển khoản thanh toán (Enum) |
| `payout_amount` | `bigint` | Có | Số tiền chi trả/chuyển khoản cho BTC (VND) |
| `payout_method` | `varchar` | Có | Phương thức chi trả (VD: BANK_TRANSFER) |
| `bank_code` | `varchar` | Có | Mã ngân hàng nhận tiền |
| `bank_account_no_enc` | `varchar` | Có | Số tài khoản ngân hàng (Mã hóa) |
| `transaction_ref` | `varchar` | Có | Mã giao dịch tham chiếu của ngân hàng |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |
| `completed_at` | `timestamptz` | Có | Thời điểm chuyển khoản thành công |
| `error_message` | `varchar` | Có | Chi tiết lỗi nếu chuyển khoản thất bại |

### Bảng `organizer_debts`
**Mục đích:** Quản lý Công nợ (Tổ chức nợ tiền Sàn - VD: Phạt hủy sự kiện).

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `org_id` | `uuid` | Không | ID Ban tổ chức (Tham chiếu Identity) |
| `event_id` | `uuid` | Không | ID Sự kiện (Tham chiếu Catalog) |
| `session_id` | `uuid` | Có | ID Suất diễn (Tham chiếu Catalog) |
| `amount` | `bigint` | Không | Số tiền giao dịch (VND) |
| `currency` | `varchar` | Không | Đơn vị tiền tệ (Mặc định: VND) |
| `reason` | `varchar` | Có | Ghi chú / Lý do |
| `status` | `debt_status` | Có | Trạng thái thu hồi công nợ (Enum) |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |

### Bảng `organizer_debt_payments`
**Mục đích:** Lịch sử thanh toán công nợ của Tổ chức.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `debt_id` | `uuid` | Không | ID Khoản công nợ |
| `amount` | `bigint` | Không | Số tiền giao dịch (VND) |
| `currency` | `varchar` | Có | Đơn vị tiền tệ (Mặc định: VND) |
| `payment_reference` | `varchar` | Có | Mã tham chiếu thanh toán công nợ |
| `recorded_by` | `uuid` | Có | ID Kế toán viên ghi nhận (Tham chiếu Identity) |
| `recorded_at` | `timestamptz` | Có | Thời điểm kế toán ghi nhận thanh toán nợ |
| `note` | `text` | Có | Ghi chú của kế toán |

### Bảng `event_sales_daily`
**Mục đích:** Bảng Read-model thống kê doanh thu theo ngày của sự kiện (phục vụ Dashboard).

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `event_id` | `uuid` | Không | ID Sự kiện (Tham chiếu Catalog) |
| `ticket_class_id` | `uuid` | Không | ID Hạng vé (Tham chiếu Catalog) |
| `sales_date` | `date` | Không | Ngày ghi nhận doanh thu |
| `tickets_sold` | `int` | Có | Số lượng vé bán được |
| `tickets_refunded` | `int` | Có | Số lượng vé bị hoàn trả |
| `gross_amount` | `bigint` | Có | Tổng doanh thu gộp (VND) |
| `refunded_amount` | `bigint` | Có | Số tiền đã hoàn trả cho khách (VND) |
| `currency` | `varchar` | Có | Đơn vị tiền tệ (Mặc định: VND) |
| `updated_at` | `timestamptz` | Có | Thời điểm cập nhật bản ghi |

### Bảng `session_checkin_stats`
**Mục đích:** Bảng Read-model thống kê số lượng Check-in theo suất diễn.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `session_id` | `uuid` | Không | ID Suất diễn (Tham chiếu Catalog) |
| `event_id` | `uuid` | Không | ID Sự kiện (Tham chiếu Catalog) |
| `total_tickets` | `int` | Có | Tổng số vé bán ra |
| `checked_in` | `int` | Có | Số lượng vé đã Check-in |
| `updated_at` | `timestamptz` | Có | Thời điểm cập nhật bản ghi |

### Bảng `platform_daily_stats`
**Mục đích:** Bảng Read-model thống kê vĩ mô toàn sàn (số lượng user, tổng giao dịch).

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `d_date` | `date` | Không | Ngày báo cáo (VD: D+3 là 3 ngày sau khi sự kiện kết thúc) |
| `new_organizer_count` | `int` | Có | Số Ban tổ chức mới đăng ký trong ngày |
| `new_event_count` | `int` | Có | Số Sự kiện mới tạo trong ngày |
| `gmv` | `bigint` | Có | Tổng giá trị giao dịch toàn sàn (Gross Merchandise Volume) |
| `order_count` | `int` | Có | Tổng số đơn hàng phát sinh |
| `ticket_count` | `int` | Có | Số lượng vé |
| `platform_fee_amount` | `bigint` | Có | Phí nền tảng Tickeasy thu (VND) |
| `updated_at` | `timestamptz` | Có | Thời điểm cập nhật bản ghi |

### Bảng `outbox_events`
**Mục đích:** Bảng Outbox gửi Message Broker.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `aggregate_type` | `varchar` | Có | Loại Domain Aggregate |
| `aggregate_id` | `uuid` | Có | ID Domain Aggregate gốc |
| `event_type` | `varchar` | Có | Loại Sự kiện Kafka |
| `payload` | `jsonb` | Có | Nội dung JSON của sự kiện |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |
| `published_at` | `timestamptz` | Có | Thời điểm đẩy event ra Kafka |

### Bảng `inbox_events`
**Mục đích:** Bảng Inbox nhận Event từ service khác.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `consumer` | `varchar` | Không | Tên nhóm Consumer Kafka xử lý event |
| `event_id` | `uuid` | Không | ID Sự kiện (Tham chiếu Catalog) |
| `received_at` | `timestamptz` | Có | Thời điểm nhận được event từ Kafka |

## 4. State / Status / Type

Dưới đây là các State Machine được định nghĩa chặt chẽ trong DBML thông qua kiểu Enum, bao gồm vòng đời và luồng chuyển đổi trạng thái của từng đối tượng:

### 4.1. Trạng thái Quyết toán (`settlement_status`)
- **Các trạng thái:** `DRAFT`, `CALCULATED`, `ON_HOLD`, `APPROVED`, `PAYOUT_PENDING`, `PAID`, `CANCELLED`
- **Bắt đầu:** `DRAFT` (Khởi tạo phiên quyết toán).
- **Luồng chuyển đổi:**
  - `DRAFT` ➔ `CALCULATED`: Hệ thống đã tổng hợp xong dòng tiền từ Ledger và chốt số liệu.
  - `CALCULATED` ➔ `ON_HOLD`: Bị giữ lại do phát hiện bất thường hoặc chưa đến hạn đối soát.
  - `CALCULATED` / `ON_HOLD` ➔ `APPROVED`: Kế toán Tickeasy kiểm tra và duyệt số liệu.
  - `APPROVED` ➔ `PAYOUT_PENDING`: Đã tạo lệnh chuyển khoản chờ ngân hàng xử lý.
  - `PAYOUT_PENDING` ➔ `PAID`: Đã chuyển khoản thành công cho BTC.
  - `DRAFT` / `CALCULATED` ➔ `CANCELLED`: Hủy phiên quyết toán (do sai sót cần chạy lại).
- **Kết thúc:** `PAID` hoặc `CANCELLED`.

### 4.2. Trạng thái Giao dịch Payout (`payout_status`)
- **Các trạng thái:** `PENDING`, `PROCESSING`, `SUCCESS`, `FAILED`
- **Bắt đầu:** `PENDING` (Vừa tạo lệnh chi trả).
- **Luồng chuyển đổi:**
  - `PENDING` ➔ `PROCESSING`: Đang gửi yêu cầu sang Cổng thanh toán / Ngân hàng (Payout API).
  - `PROCESSING` ➔ `SUCCESS`: Chuyển khoản thành công (Nhận Webhook từ đối tác).
  - `PROCESSING` ➔ `FAILED`: Chuyển khoản thất bại (sai STK, ngân hàng bảo trì).
- **Kết thúc:** `SUCCESS` hoặc `FAILED`.

### 4.3. Trạng thái Công nợ BTC (`debt_status`)
- **Các trạng thái:** `UNPAID`, `PARTIALLY_PAID`, `PAID`, `CANCELLED`
- **Bắt đầu:** `UNPAID` (Vừa ghi nhận khoản nợ, ví dụ: BTC nợ tiền Refund của sàn).
- **Luồng chuyển đổi:**
  - `UNPAID` ➔ `PARTIALLY_PAID`: BTC đã thanh toán một phần khoản nợ.
  - `UNPAID` / `PARTIALLY_PAID` ➔ `PAID`: Khoản nợ đã được tất toán toàn bộ.
  - `UNPAID` ➔ `CANCELLED`: Xóa nợ (do thỏa thuận hoặc xử lý lỗi hệ thống).
- **Kết thúc:** `PAID` hoặc `CANCELLED`.

### 4.4. Phân loại Loại Ghi nhận Ledger (`ledger_entry_types`)
- **Lưu ý:** Thuộc tính này không lưu dưới dạng Enum mà dùng FK trỏ sang bảng danh mục `ledger_entry_types`.
- **Các loại phổ biến:** `PAYMENT`, `REFUND`, `PLATFORM_FEE`, `GATEWAY_FEE`, `ORGANIZER_REVENUE`, `ADJUSTMENT`, `DEBT`, `DEBT_PAYMENT`.
- Dữ liệu ở `ledger_entries` mang tính chất Immutable (bất biến) và Append-only (chỉ thêm mới).

## 5. Flow chính
```text
Kafka Event (Từ Payment / Booking)
   ↓
ledger_entries (Ghi nhận bút toán)
   ↓
settlements (Gom quyết toán khi sự kiện kết thúc)
   ↓
settlement_payouts (Chuyển tiền cho BTC)
```
- Thanh toán / Refund xảy ra ở Service khác -> Bắn Kafka Event -> Analytics nhận được ghi vào `ledger_entries`.
- Dữ liệu này chạy luồng nền cộng dồn vào các bảng Read-model (Thống kê) để hiển thị lên Dashboard ngay lập tức.
- Khi Sự kiện kết thúc -> Gom toàn bộ `ledger_entries` thuộc về `event_id` đó -> Sinh `settlements` -> Kế toán duyệt -> Chi tiền cho BTC `settlement_payouts`.

## 6. Tóm tắt

| Table | Mục đích |
|-------|----------|
| `ref_events` | Snapshot dữ liệu cơ bản của Sự kiện từ Catalog. |
| `ref_organizations` | Snapshot dữ liệu Tổ chức từ Identity. |
| `ledger_entry_types` | Danh mục các loại bút toán (dòng tiền). |
| `ledger_entries` | Bảng Ledger cốt lõi (Sổ cái tài chính). Mọi giao dịch tiền bạc đều ghi vào đây dưới dạng Append-Only (Chỉ thêm mới). |
| `settlements` | Quản lý các Phiên quyết toán (chốt tiền chuyển trả cho Ban tổ chức) sau khi sự kiện kết thúc. |
| `settlement_lines` | Chi tiết các khoản mục (Doanh thu bán vé, Trừ phí sàn, Trừ phí cổng...) cấu thành nên Phiên quyết toán. |
| `settlement_payouts` | Lịch sử thực hiện chuyển khoản (Payout) thanh toán cho Ban tổ chức. |
| `organizer_debts` | Quản lý Công nợ (Tổ chức nợ tiền Sàn - VD: Phạt hủy sự kiện). |
| `organizer_debt_payments` | Lịch sử thanh toán công nợ của Tổ chức. |
| `event_sales_daily` | Bảng Read-model thống kê doanh thu theo ngày của sự kiện (phục vụ Dashboard). |
| `session_checkin_stats` | Bảng Read-model thống kê số lượng Check-in theo suất diễn. |
| `platform_daily_stats` | Bảng Read-model thống kê vĩ mô toàn sàn (số lượng user, tổng giao dịch). |
| `outbox_events` | Bảng Outbox gửi Message Broker. |
| `inbox_events` | Bảng Inbox nhận Event từ service khác. |
