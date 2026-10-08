# Tài liệu Database - Payment Service

## 1. Tổng quan
* **Mục đích:** Payment Service độc lập quản lý việc tích hợp với các Cổng thanh toán (Momo, VNPay). Hệ thống xử lý dòng tiền vào (Payments), dòng tiền ra (Refunds), hứng Webhook bất đồng bộ và cung cấp tính năng Đối soát (Reconciliation) giữa File đối soát của Provider và Database hệ thống.
* **Nhóm bảng chính:**
  - Nhóm Giao dịch mua (payment_transactions, payment_status_history, payment_webhook_events)
  - Nhóm Hoàn tiền (refunds, refund_items, refund_status_history)
  - Nhóm Đối soát (reconciliation_runs, reconciliation_items)
  - Nhóm System & Idempotency (outbox, inbox)

## 2. Quan hệ giữa các bảng
* **Cách đọc:** 
  1. Giao dịch mua: Tạo `payment_transactions` -> Hứng `payment_webhook_events` -> Cập nhật trạng thái `payment_transactions`.
  2. Đối soát: Tạo `reconciliation_runs` -> Sinh ra các lỗi lệch tại `reconciliation_items`.
* **UUID ngoại lai (External References):** Tuyệt đối không FK cross-service tới Booking hay Identity. `order_id` (Booking) và `buyer_account_id` (Identity) đều chỉ lưu dưới dạng UUID string. 

## 3. Giải thích từng bảng
### Bảng `payment_methods`
**Mục đích:** Bảng dữ liệu nghiệp vụ Payment.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `code` | `varchar` | Không | Mã tham chiếu / Mã định danh |
| `provider` | `varchar` | Có | Nhà cung cấp thanh toán (VD: MOMO, VNPAY) |
| `display_name` | `varchar` | Có | Tên hiển thị của Ban tổ chức |
| `is_active` | `boolean` | Có | Cờ đánh dấu (Boolean) |

### Bảng `payment_transactions`
**Mục đích:** Lưu trữ thông tin khởi tạo và trạng thái giao dịch thanh toán tổng (Payment Intent).

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `order_id` | `uuid` | Có | ID Đơn hàng (Tham chiếu sang Booking Service) |
| `buyer_account_id` | `uuid` | Có | ID User / Kế toán viên (Tham chiếu Identity) |
| `method_code` | `varchar` | Không | Mã tham chiếu / Mã định danh |
| `amount` | `bigint` | Có | Số tiền |
| `currency` | `varchar` | Có | Đơn vị tiền tệ (VD: VND) |
| `status` | `payment_status` | Có | Trạng thái / Loại của bản ghi (Sử dụng Enum) |
| `provider` | `varchar` | Có | Nhà cung cấp thanh toán (VD: MOMO, VNPAY) |
| `provider_request_id` | `varchar` | Có | ID tham chiếu |
| `provider_trans_id` | `varchar` | Có | Mã giao dịch do Provider (Momo) trả về |
| `idempotency_key` | `varchar` | Có | Khóa chống trùng lặp request (Idempotency Key) |
| `gateway_fee_amount` | `bigint` | Có | Số tiền (VND) |
| `pay_url` | `varchar` | Có | Đường dẫn URL |
| `failure_code` | `varchar` | Có | Mã lỗi trả về từ Provider |
| `failure_message` | `varchar` | Có | Ghi chú / Lý do chi tiết |
| `expires_at` | `timestamptz` | Có | Thời điểm giao dịch thanh toán bị hết hạn |
| `paid_at` | `timestamptz` | Có | Thời điểm ghi nhận paid |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |
| `updated_at` | `timestamptz` | Có | Thời điểm cập nhật bản ghi |

### Bảng `payment_status_history`
**Mục đích:** Lịch sử thay đổi trạng thái của một giao dịch thanh toán.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `transaction_id` | `uuid` | Không | ID Giao dịch thanh toán |
| `from_status` | `payment_status` | Có | Trạng thái / Loại của bản ghi (Sử dụng Enum) |
| `to_status` | `payment_status` | Có | Trạng thái / Loại của bản ghi (Sử dụng Enum) |
| `source` | `varchar` | Có | Nguồn thao tác |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |

### Bảng `payment_webhook_events`
**Mục đích:** Lưu trữ Event/Webhook thô gửi về từ Cổng thanh toán (Momo) để đảm bảo Idempotency và truy vết.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `provider` | `varchar` | Có | Nhà cung cấp thanh toán (VD: MOMO, VNPAY) |
| `provider_event_key` | `varchar` | Có | Khóa sự kiện duy nhất từ Provider |
| `transaction_id` | `uuid` | Không | ID Giao dịch thanh toán |
| `raw_payload` | `jsonb` | Có | Dữ liệu JSON thô nhận được từ Provider |
| `signature_valid` | `boolean` | Có | Cờ đánh dấu chữ ký (Signature) hợp lệ hay không |
| `processing_status` | `webhook_status` | Có | Trạng thái / Loại của bản ghi (Sử dụng Enum) |
| `received_at` | `timestamptz` | Có | Thời điểm nhận được event |
| `processed_at` | `timestamptz` | Có | Thời điểm webhook được xử lý thành công |

### Bảng `refunds`
**Mục đích:** Lưu trữ yêu cầu hoàn tiền.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `transaction_id` | `uuid` | Không | ID Giao dịch thanh toán |
| `order_id` | `uuid` | Có | ID Đơn hàng (Tham chiếu sang Booking Service) |
| `cancellation_request_id` | `uuid` | Có | ID tham chiếu |
| `cause` | `varchar` | Có | Lý do / Nguyên nhân |
| `refund_policy_snapshot` | `jsonb` | Có | Mã tham chiếu / Mã định danh |
| `requested_amount` | `bigint` | Có | Số tiền |
| `refunded_amount` | `bigint` | Có | Số tiền |
| `status` | `refund_status` | Có | Trạng thái / Loại của bản ghi (Sử dụng Enum) |
| `idempotency_key` | `varchar` | Có | Khóa chống trùng lặp request (Idempotency Key) |
| `provider_refund_id` | `varchar` | Có | Mã tham chiếu / Mã định danh |
| `gateway_fee_amount` | `bigint` | Có | Số tiền (VND) |
| `requested_by` | `uuid` | Có | ID người yêu cầu (Tham chiếu Identity) |
| `approved_by` | `uuid` | Có | ID người phê duyệt (Tham chiếu Identity) |
| `requested_at` | `timestamptz` | Có | Thời điểm yêu cầu được tạo |
| `completed_at` | `timestamptz` | Có | Thời điểm hoàn thành phiên đối soát |

### Bảng `refund_items`
**Mục đích:** Chi tiết các vé (order_item) được hoàn tiền trong yêu cầu gốc.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `refund_id` | `uuid` | Không | ID Yêu cầu hoàn tiền |
| `order_item_id` | `uuid` | Không | ID Vé trong Đơn hàng (Tham chiếu Booking) |
| `amount` | `bigint` | Có | Số tiền |

### Bảng `refund_status_history`
**Mục đích:** Lịch sử thay đổi trạng thái hoàn tiền.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `refund_id` | `uuid` | Không | ID Yêu cầu hoàn tiền |
| `from_status` | `refund_status` | Có | Trạng thái / Loại của bản ghi (Sử dụng Enum) |
| `to_status` | `refund_status` | Có | Trạng thái / Loại của bản ghi (Sử dụng Enum) |
| `note` | `varchar` | Có | Ghi chú |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |

### Bảng `reconciliation_runs`
**Mục đích:** Quản lý các phiên chạy Đối soát giao dịch (Reconciliation) hàng ngày.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `provider` | `varchar` | Có | Nhà cung cấp thanh toán (VD: MOMO, VNPAY) |
| `period_from` | `timestamptz` | Có | Bắt đầu kỳ đối soát |
| `period_to` | `timestamptz` | Có | Kết thúc kỳ đối soát |
| `status` | `reconciliation_run_status` | Có | Trạng thái / Loại của bản ghi (Sử dụng Enum) |
| `started_at` | `timestamptz` | Có | Thời điểm bắt đầu phiên đối soát |
| `finished_at` | `timestamptz` | Có | Thời điểm hoàn tất |
| `file_key` | `varchar` | Có | Đường dẫn file lưu trữ trên S3 |

### Bảng `reconciliation_items`
**Mục đích:** Lưu trữ từng giao dịch bị lệch (Mismatched/Missing) phát hiện được trong quá trình Đối soát để kế toán xử lý.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `run_id` | `uuid` | Không | ID Phiên đối soát (Reconciliation Run) |
| `transaction_id` | `uuid` | Có | ID Giao dịch thanh toán |
| `refund_id` | `uuid` | Có | ID Yêu cầu hoàn tiền |
| `transaction_type` | `reconciliation_transaction_type` | Có | Trạng thái / Loại của bản ghi (Sử dụng Enum) |
| `provider_ref` | `varchar` | Có | Mã tham chiếu từ nhà cung cấp |
| `internal_amount` | `bigint` | Có | Số tiền ghi nhận nội bộ |
| `provider_amount` | `bigint` | Có | Số tiền |
| `provider_fee` | `bigint` | Có | Phí nhà cung cấp |
| `result` | `reconciliation_result` | Có | Trạng thái / Loại của bản ghi (Sử dụng Enum) |
| `resolution_status` | `resolution_status` | Có | Trạng thái / Loại của bản ghi (Sử dụng Enum) |
| `resolved_by` | `uuid` | Có | ID User / Kế toán viên (Tham chiếu Identity) |
| `resolved_at` | `timestamptz` | Có | Thời điểm xử lý xong lệch đối soát |
| `note` | `text` | Có | Ghi chú |

### Bảng `outbox_events`
**Mục đích:** Bảng Outbox gửi Message Broker.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `aggregate_type` | `varchar` | Có | Trạng thái / Loại của bản ghi (Sử dụng Enum) |
| `aggregate_id` | `uuid` | Có | ID của Domain Aggregate gốc |
| `event_type` | `varchar` | Có | Trạng thái / Loại của bản ghi (Sử dụng Enum) |
| `payload` | `jsonb` | Có | Nội dung JSON của sự kiện |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |
| `published_at` | `timestamptz` | Có | Thời điểm đẩy event ra Message Broker |

### Bảng `inbox_events`
**Mục đích:** Bảng Inbox nhận Event từ service khác.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `consumer` | `varchar` | Không | Tên nhóm Consumer xử lý event (cho Inbox) |
| `event_id` | `uuid` | Không | ID Sự kiện (Tham chiếu Catalog) |
| `received_at` | `timestamptz` | Có | Thời điểm nhận được event |

### Bảng `audit_logs`
**Mục đích:** Bảng Audit log (nếu có).

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `actor_type` | `varchar` | Có | Trạng thái / Loại của bản ghi (Sử dụng Enum) |
| `actor_id` | `uuid` | Có | ID người thao tác |
| `action` | `varchar` | Có | Hành động thao tác (CREATE/UPDATE/DELETE) |
| `object_type` | `varchar` | Có | Trạng thái / Loại của bản ghi (Sử dụng Enum) |
| `object_id` | `uuid` | Có | ID thực thể bị tác động |
| `before` | `jsonb` | Có | Dữ liệu trước khi đổi |
| `after` | `jsonb` | Có | Dữ liệu sau khi đổi |
| `reason` | `varchar` | Có | Ghi chú / Lý do chi tiết |
| `source` | `varchar` | Có | Nguồn thao tác |
| `correlation_id` | `varchar` | Có | Mã truy vết liên dịch vụ |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |

## 4. State / Status / Type

Dưới đây là các State Machine được định nghĩa chặt chẽ trong DBML thông qua kiểu Enum, bao gồm vòng đời và luồng chuyển đổi trạng thái của từng đối tượng:

### 4.1. Trạng thái Giao dịch Thanh toán (`payment_status`)
- **Các trạng thái:** `PENDING`, `SUCCESS`, `FAILED`, `CANCELLED`
- **Bắt đầu:** `PENDING` (Vừa tạo request gửi sang Cổng thanh toán MoMo/VNPay).
- **Luồng chuyển đổi:**
  - `PENDING` ➔ `SUCCESS`: Webhook từ provider trả về xác nhận thanh toán thành công.
  - `PENDING` ➔ `FAILED`: Thanh toán thất bại (sai thẻ, không đủ số dư, lỗi hệ thống).
  - `PENDING` ➔ `CANCELLED`: Giao dịch hết hạn (timeout) hoặc user tự hủy bỏ thanh toán.
- **Kết thúc:** `SUCCESS`, `FAILED`, hoặc `CANCELLED`.

### 4.2. Trạng thái Xử lý Webhook (`webhook_status`)
- **Các trạng thái:** `RECEIVED`, `PROCESSING`, `PROCESSED`, `FAILED`, `IGNORED`
- **Bắt đầu:** `RECEIVED` (Hệ thống vừa nhận payload từ provider, chưa parse).
- **Luồng chuyển đổi:**
  - `RECEIVED` ➔ `PROCESSING`: Worker đang bốc ra xử lý và verify chữ ký.
  - `PROCESSING` ➔ `PROCESSED`: Xử lý thành công, cập nhật trạng thái payment tương ứng.
  - `PROCESSING` ➔ `FAILED`: Lỗi trong quá trình xử lý (VD: sai chữ ký, lỗi DB).
  - `PROCESSING` ➔ `IGNORED`: Sự kiện bị bỏ qua (VD: duplicate webhook, hoặc event không liên quan).

### 4.3. Trạng thái Hoàn tiền (`refund_status`)
- **Các trạng thái:** `PENDING`, `PROCESSING`, `SUCCESS`, `FAILED`, `CANCELLED`
- **Bắt đầu:** `PENDING` (Hệ thống ghi nhận yêu cầu hoàn tiền từ Booking Service).
- **Luồng chuyển đổi:**
  - `PENDING` ➔ `PROCESSING`: Đang gửi API hoàn tiền sang Cổng thanh toán.
  - `PROCESSING` ➔ `SUCCESS`: Provider xác nhận đã hoàn tiền.
  - `PROCESSING` ➔ `FAILED`: Gặp lỗi khi hoàn tiền (VD: quá thời hạn cho phép hoàn).
  - `PENDING` ➔ `CANCELLED`: Yêu cầu hoàn tiền bị hủy trước khi xử lý.

### 4.4. Trạng thái Chạy Đối soát (`reconciliation_run_status`)
- **Các trạng thái:** `PENDING`, `IN_PROGRESS`, `COMPLETED`, `FAILED`
- **Bắt đầu:** `PENDING` (Tạo phiên đối soát mới dựa trên file đối soát).
- **Luồng chuyển đổi:**
  - `PENDING` ➔ `IN_PROGRESS`: Đang parse file và so khớp dữ liệu.
  - `IN_PROGRESS` ➔ `COMPLETED`: Chạy xong và ra báo cáo các item lệch.
  - `IN_PROGRESS` ➔ `FAILED`: Lỗi đọc file hoặc lỗi hệ thống.

### 4.5. Kết quả Đối soát của từng Item (`reconciliation_result`)
- **Các trạng thái:** `MATCHED`, `MISMATCHED`, `MISSING_IN_DB`, `MISSING_IN_PROVIDER`
- **Ý nghĩa:**
  - `MATCHED`: Khớp 100% giữa DB và Provider.
  - `MISMATCHED`: Khớp mã giao dịch nhưng lệch số tiền.
  - `MISSING_IN_DB`: Có trong file của Provider nhưng không có trong DB.
  - `MISSING_IN_PROVIDER`: Có trong DB nhưng không có trong file Provider.

### 4.6. Trạng thái Xử lý Lệch Đối soát (`resolution_status`)
- **Các trạng thái:** `UNRESOLVED`, `RESOLVED`, `IGNORED`
- **Ý nghĩa:** Những item không `MATCHED` sẽ ở trạng thái `UNRESOLVED`. Kế toán sau khi xử lý thủ công (bù trừ) sẽ chuyển thành `RESOLVED` hoặc `IGNORED`.

### 4.7. Loại Giao dịch Đối soát (`reconciliation_transaction_type`)
- **Các loại:** `PAYMENT` (Thanh toán mua), `REFUND` (Hoàn tiền).

## 5. Flow chính
```text
payment_transactions (User bấm thanh toán)
   ↓
payment_webhook_events (Momo/VNPay gọi về báo kết quả)
   ↓
(Gửi Outbox Kafka Update Order)
```
- Khách bấm thanh toán -> Tạo `payment_transactions`, generate Payment Link.
- Khách chuyển khoản xong -> Cổng thanh toán bắn Webhook về hệ thống -> Hứng vào `payment_webhook_events` -> Cập nhật `payment_transactions` = SUCCESS -> Đẩy Message qua Kafka để Booking Service cập nhật Order = PAID.

## 6. Tóm tắt

| Table | Mục đích |
|-------|----------|
| `payment_methods` | Bảng dữ liệu nghiệp vụ Payment. |
| `payment_transactions` | Lưu trữ thông tin khởi tạo và trạng thái giao dịch thanh toán tổng (Payment Intent). |
| `payment_status_history` | Lịch sử thay đổi trạng thái của một giao dịch thanh toán. |
| `payment_webhook_events` | Lưu trữ Event/Webhook thô gửi về từ Cổng thanh toán (Momo) để đảm bảo Idempotency và truy vết. |
| `refunds` | Lưu trữ yêu cầu hoàn tiền. |
| `refund_items` | Chi tiết các vé (order_item) được hoàn tiền trong yêu cầu gốc. |
| `refund_status_history` | Lịch sử thay đổi trạng thái hoàn tiền. |
| `reconciliation_runs` | Quản lý các phiên chạy Đối soát giao dịch (Reconciliation) hàng ngày. |
| `reconciliation_items` | Lưu trữ từng giao dịch bị lệch (Mismatched/Missing) phát hiện được trong quá trình Đối soát để kế toán xử lý. |
| `outbox_events` | Bảng Outbox gửi Message Broker. |
| `inbox_events` | Bảng Inbox nhận Event từ service khác. |
| `audit_logs` | Bảng Audit log (nếu có). |
