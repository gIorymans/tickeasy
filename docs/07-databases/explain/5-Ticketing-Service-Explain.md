# Tài liệu Database - Ticketing Service

## 1. Tổng quan
* **Mục đích:** Ticketing Service chỉ quản lý chuyên biệt vòng đời của những chiếc vé (Ticket Lifecycle), cấp QR Code (Credentials) và giải quyết bài toán Kiểm soát vé tại cổng (Check-in / Scanning) - bao gồm cả việc đồng bộ dữ liệu khi thiết bị offline (mất mạng).
* **Nhóm bảng chính:**
  - Nhóm Vé gốc (tickets, ticket_qr_credentials, ticket_status_history)
  - Nhóm Quét & Đồng bộ thiết bị (scanner_devices, device_sync_batches, checkin_scans)
  - Nhóm Danh mục & Ủy quyền (ref_events, ref_sessions, ref_staff_event_access)
  - Nhóm System (outbox, inbox)

## 2. Quan hệ giữa các bảng
* **Cách đọc:** 
  1. Vé được sinh ra: Tạo `tickets` -> Cấp QR tại `ticket_qr_credentials`.
  2. Tại cổng: Đăng ký `scanner_devices` -> Quét QR sinh ra `checkin_scans` -> Đóng gói qua `device_sync_batches` để đồng bộ lên Server.
* **UUID ngoại lai (External References):** Tuyệt đối không FK cross-service. `order_id` / `order_item_id` trỏ sang Booking Service. `event_id` / `session_id` trỏ sang Catalog Service. Các bảng nội bộ Ticketing được FK cực kỳ chặt chẽ.

## 3. Giải thích từng bảng
### Bảng `ref_events`
**Mục đích:** Snapshot dữ liệu Sự kiện từ Catalog.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `event_id` | `uuid` | Không | ID Sự kiện (Tham chiếu Catalog) |
| `org_id` | `uuid` | Có | ID Ban tổ chức (Tham chiếu Identity) |
| `status` | `event_status` | Có | Trạng thái / Kết quả (Sử dụng Enum) |

### Bảng `ref_sessions`
**Mục đích:** Snapshot dữ liệu Suất diễn từ Catalog.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `session_id` | `uuid` | Không | ID Suất diễn (Tham chiếu Catalog) |
| `event_id` | `uuid` | Không | ID Sự kiện (Tham chiếu Catalog) |
| `starts_at` | `timestamptz` | Có | Thời điểm bắt đầu |
| `status` | `session_status` | Có | Trạng thái / Kết quả (Sử dụng Enum) |

### Bảng `ref_staff_event_access`
**Mục đích:** Danh sách nhân viên (Staff) được quyền truy cập soát vé cho sự kiện cụ thể.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `account_id` | `uuid` | Không | ID User sở hữu vé / Nhân viên (Tham chiếu Identity) |
| `event_id` | `uuid` | Không | ID Sự kiện (Tham chiếu Catalog) |
| `status` | `access_status` | Có | Trạng thái / Kết quả (Sử dụng Enum) |

### Bảng `tickets`
**Mục đích:** Lưu trữ thông tin và trạng thái (VALID/CHECKED_IN) của từng chiếc vé điện tử.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `order_id` | `uuid` | Có | ID Đơn hàng mua vé (Tham chiếu Booking) |
| `order_item_id` | `uuid` | Có | ID Item trong Đơn hàng (Tham chiếu Booking) |
| `event_id` | `uuid` | Không | ID Sự kiện (Tham chiếu Catalog) |
| `session_id` | `uuid` | Không | ID Suất diễn (Tham chiếu Catalog) |
| `ticket_class_id` | `uuid` | Có | ID Hạng vé (Tham chiếu Catalog) |
| `owner_account_id` | `uuid` | Có | ID User sở hữu vé / Nhân viên (Tham chiếu Identity) |
| `ticket_class_name` | `varchar` | Có | Tên hạng vé (Snapshot từ Catalog) |
| `ticket_price` | `bigint` | Có | Giá vé đã mua (Snapshot từ Booking) |
| `currency` | `varchar` | Có | Đơn vị tiền tệ (VD: VND) |
| `seat_label` | `varchar` | Có | Ký hiệu ghế hiển thị lên vé (VD: A1) |
| `status` | `ticket_status` | Có | Trạng thái / Kết quả (Sử dụng Enum) |
| `issued_at` | `timestamptz` | Có | Thời điểm phát hành vé |

### Bảng `ticket_qr_credentials`
**Mục đích:** Lưu trữ chuỗi khóa bảo mật để cấp QR Code cho vé (hỗ trợ cả QR tĩnh và QR động TOTP).

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `ticket_id` | `uuid` | Không | ID Vé gốc |
| `secret_hash` | `varchar` | Có | Chuỗi Secret bị băm Hash (dùng cho TOTP Dynamic QR chống chụp ảnh) |
| `key_version` | `int` | Có | Phiên bản mã khóa |
| `rotated_at` | `timestamptz` | Có | Thời điểm đổi khóa gần nhất |

### Bảng `ticket_status_history`
**Mục đích:** Lịch sử thay đổi trạng thái của chiếc vé.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `ticket_id` | `uuid` | Không | ID Vé gốc |
| `from_status` | `ticket_status` | Có | Trạng thái / Kết quả (Sử dụng Enum) |
| `to_status` | `ticket_status` | Có | Trạng thái / Kết quả (Sử dụng Enum) |
| `source` | `varchar` | Có | Nguồn thao tác |
| `correlation_id` | `varchar` | Có | Mã truy vết liên dịch vụ |
| `reason` | `varchar` | Có | Lý do |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |

### Bảng `ticket_order_contact_snapshots`
**Mục đích:** Bảng dữ liệu nghiệp vụ Ticketing.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `order_id` | `uuid` | Không | ID Đơn hàng mua vé (Tham chiếu Booking) |
| `contact_name` | `varchar` | Có | Tên người liên hệ |
| `contact_phone_hash` | `varchar` | Có | Số điện thoại liên hệ (Hash để tìm kiếm) |
| `contact_phone_enc` | `varchar` | Có | Số điện thoại liên hệ (Mã hóa) |
| `contact_email_enc` | `varchar` | Có | Email liên hệ (Mã hóa) |

### Bảng `scanner_devices`
**Mục đích:** Đăng ký các thiết bị điện thoại / app của nhân viên được dùng để quét vé.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `event_id` | `uuid` | Không | ID Sự kiện (Tham chiếu Catalog) |
| `assigned_to_account_id` | `uuid` | Có | ID nhân viên được gán (Tham chiếu Identity) |
| `device_name` | `varchar` | Có | Tên thiết bị điện thoại (VD: iPhone 15 Pro) |
| `app_version` | `varchar` | Có | Phiên bản Scanner App |
| `registered_at` | `timestamptz` | Có | Thời điểm đăng ký thiết bị |
| `status` | `device_status` | Có | Trạng thái / Kết quả (Sử dụng Enum) |
| `last_active_at` | `timestamptz` | Có | Thời điểm thiết bị hoạt động gần nhất |

### Bảng `device_sync_batches`
**Mục đích:** Quản lý các Phiên (Batch) đồng bộ dữ liệu quét offline từ thiết bị lên Server.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `device_id` | `uuid` | Không | ID Thiết bị quét mã |
| `client_batch_id` | `varchar` | Không | Mã Batch ID tự sinh tại Client (để chặn sync trùng lặp - Idempotency) |
| `status` | `batch_status` | Có | Trạng thái / Kết quả (Sử dụng Enum) |
| `scan_count` | `int` | Có | Số lượng quét |
| `error_count` | `int` | Có | Số lượng quét lỗi |
| `received_at` | `timestamptz` | Có | Thời điểm Client gửi batch đồng bộ lên Server |
| `processed_at` | `timestamptz` | Có | Thời điểm xử lý xong |

### Bảng `checkin_scans`
**Mục đích:** Lưu trữ từng lượt quét mã QR (bao gồm cả thành công và thất bại) để đối soát.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `ticket_id` | `uuid` | Không | ID Vé gốc |
| `device_id` | `uuid` | Không | ID Thiết bị quét mã |
| `batch_id` | `uuid` | Có | ID Phiên (Batch) đồng bộ offline |
| `scanned_at` | `timestamptz` | Có | Thời điểm thực tế quét mã (Dựa trên đồng hồ máy quét) |
| `received_at` | `timestamptz` | Có | Thời điểm Client gửi batch đồng bộ lên Server |
| `processed_at` | `timestamptz` | Có | Thời điểm xử lý xong |
| `result` | `scan_result` | Có | Trạng thái / Kết quả (Sử dụng Enum) |
| `gate_name` | `varchar` | Có | Tên cổng check-in |

### Bảng `outbox_events`
**Mục đích:** Bảng Outbox gửi Message Broker.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `aggregate_type` | `varchar` | Có | Loại Domain Aggregate |
| `aggregate_id` | `uuid` | Có | ID của Domain Aggregate gốc |
| `event_type` | `varchar` | Có | Loại Sự kiện Kafka |
| `payload` | `jsonb` | Có | Nội dung JSON của sự kiện |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |
| `published_at` | `timestamptz` | Có | Thời điểm phát hành event |

### Bảng `inbox_events`
**Mục đích:** Bảng Inbox nhận Event từ service khác.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `consumer` | `varchar` | Không | Tên nhóm Consumer xử lý event (cho Inbox) |
| `event_id` | `uuid` | Không | ID Sự kiện (Tham chiếu Catalog) |
| `received_at` | `timestamptz` | Có | Thời điểm Client gửi batch đồng bộ lên Server |

## 4. State / Status / Type

Dưới đây là các State Machine được định nghĩa chặt chẽ trong DBML thông qua kiểu Enum, bao gồm vòng đời và luồng chuyển đổi trạng thái của từng đối tượng:

### 4.1. Trạng thái Vé (`ticket_status`)
- **Các trạng thái:** `VALID`, `CHECKED_IN`, `VOIDED`
- **Bắt đầu:** `VALID` (Vé được phát hành thành công sau khi khách thanh toán).
- **Luồng chuyển đổi:**
  - `VALID` ➔ `CHECKED_IN`: Khách quét mã QR tại cổng thành công, vé được sử dụng.
  - `VALID` ➔ `VOIDED`: Vé bị hủy (do khách yêu cầu hoàn vé, hoặc phát hiện gian lận).
  - `CHECKED_IN` ➔ `VOIDED`: Hủy vé sau khi đã check-in (ít xảy ra, thường do xử lý sai sót).
- **Kết thúc:** `CHECKED_IN` hoặc `VOIDED`.

### 4.2. Kết quả Quét mã (`scan_result`)
- **Các kết quả:** `ACCEPTED`, `ALREADY_CHECKED_IN`, `INVALID`, `VOIDED`, `WRONG_SESSION`, `EXPIRED`, `DUPLICATE_SYNC`
- **Ý nghĩa:**
  - `ACCEPTED`: Vé hợp lệ, cho phép qua cổng.
  - `ALREADY_CHECKED_IN`: Vé đã được quét trước đó (cảnh báo vé giả / quét lại).
  - `INVALID`: Mã QR không hợp lệ, không giải mã được hoặc không tồn tại trong hệ thống.
  - `VOIDED`: Vé đã bị hủy không thể sử dụng.
  - `WRONG_SESSION`: Quét vé đúng nhưng sai suất diễn (VD: vé xem thứ 7 nhưng đi thứ 6).
  - `EXPIRED`: Vé đã hết hạn sử dụng.
  - `DUPLICATE_SYNC`: Kết quả quét offline bị trùng lặp khi sync lại lên server.

### 4.3. Trạng thái Thiết bị Quét mã (`device_status`)
- **Các trạng thái:** `ACTIVE`, `IN_ACTIVE`
- **Luồng chuyển đổi:** Bật tắt quyền truy cập của thiết bị vào sự kiện. Nếu `IN_ACTIVE`, thiết bị không thể sync dữ liệu hoặc verify vé online.

### 4.4. Trạng thái Đồng bộ Offline (`batch_status`)
- **Các trạng thái:** `PENDING`, `PROCESSING`, `COMPLETED`, `FAILED`
- **Bắt đầu:** `PENDING` (Thiết bị vừa đẩy một batch scan offline lên server).
- **Luồng chuyển đổi:**
  - `PENDING` ➔ `PROCESSING`: Worker đang xử lý batch.
  - `PROCESSING` ➔ `COMPLETED`: Xử lý thành công toàn bộ.
  - `PROCESSING` ➔ `FAILED`: Batch bị lỗi (sai định dạng, mất kết nối DB).

### 4.5. Quyền truy cập Sự kiện của Nhân viên (`access_status`)
- **Các trạng thái:** `ACTIVE`, `IN_ACTIVE`
- **Ý nghĩa:** Quản lý xem nhân viên có quyền vào dashboard Ticketing của sự kiện hay không.

## 5. Flow chính
```text
Thanh toán thành công (Kafka Event)
   ↓
Tạo vé (tickets, ticket_qr_credentials)
   ↓
Quét QR (checkin_scans, device_sync_batches)
   ↓
Update (tickets = CHECKED_IN)
```
- Thanh toán đơn hàng thành công -> Ticketing bắt được event -> Sinh bản ghi vào bảng `tickets` và cấp mã bảo mật ở `ticket_qr_credentials`.
- Thiết bị (app điện thoại của soát vé) quét QR tại cổng -> Ghi nhận lượt quét vào `checkin_scans` qua Batch Đồng Bộ `device_sync_batches` (giúp app vẫn chạy mượt kể cả mất mạng) -> Cập nhật trạng thái vé `CHECKED_IN`.

## 6. Tóm tắt

| Table | Mục đích |
|-------|----------|
| `ref_events` | Snapshot dữ liệu Sự kiện từ Catalog. |
| `ref_sessions` | Snapshot dữ liệu Suất diễn từ Catalog. |
| `ref_staff_event_access` | Danh sách nhân viên (Staff) được quyền truy cập soát vé cho sự kiện cụ thể. |
| `tickets` | Lưu trữ thông tin và trạng thái (VALID/CHECKED_IN) của từng chiếc vé điện tử. |
| `ticket_qr_credentials` | Lưu trữ chuỗi khóa bảo mật để cấp QR Code cho vé (hỗ trợ cả QR tĩnh và QR động TOTP). |
| `ticket_status_history` | Lịch sử thay đổi trạng thái của chiếc vé. |
| `ticket_order_contact_snapshots` | Bảng dữ liệu nghiệp vụ Ticketing. |
| `scanner_devices` | Đăng ký các thiết bị điện thoại / app của nhân viên được dùng để quét vé. |
| `device_sync_batches` | Quản lý các Phiên (Batch) đồng bộ dữ liệu quét offline từ thiết bị lên Server. |
| `checkin_scans` | Lưu trữ từng lượt quét mã QR (bao gồm cả thành công và thất bại) để đối soát. |
| `outbox_events` | Bảng Outbox gửi Message Broker. |
| `inbox_events` | Bảng Inbox nhận Event từ service khác. |
