# Tài liệu Database - Catalog Service

## 1. Tổng quan
* **Mục đích:** Catalog Service đóng vai trò là danh mục cốt lõi của hệ thống, quản lý thông tin tĩnh của Sự kiện (Events), Suất diễn (Sessions), Các hạng vé (Ticket Classes), Sơ đồ chỗ ngồi (Seat Maps) và Địa điểm (Venues).
* **Nhóm bảng chính:**
  - Nhóm Danh mục & Địa điểm (categories, cities, venues)
  - Nhóm Sự kiện (events, event_faqs, event_sessions)
  - Nhóm Vé & Giá (ticket_classes, ticket_class_zones, ticket_class_price_tiers)
  - Nhóm Sơ đồ ghế (seat_map_templates, seat_map_zones, seat_map_rows, seat_map_seats)
  - Nhóm Workflow duyệt/hủy (event_change_requests, event_cancellations, event_status_history)

## 2. Quan hệ giữa các bảng
* **Cách đọc:** Bắt đầu từ bảng danh mục gốc `categories`, `venues` -> đến trung tâm là bảng `events` -> chi nhánh ra `event_sessions` (thời gian) và `ticket_classes` (vé).
* **UUID ngoại lai (External References):** `org_id` trong bảng `events` và `ref_organizations` là tham chiếu đến Tổ chức ở Identity Service. Catalog không chứa logic User/Account.
* **Khóa ngoại nội bộ (Internal FK):** Catalog dùng FK rất chặt chẽ giữa Sự kiện ➔ Suất diễn ➔ Hạng vé.

## 3. Giải thích từng bảng
### Bảng `cities`
**Mục đích:** Danh mục thành phố.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `name` | `varchar` | Có | Tên hiển thị |

### Bảng `categories`
**Mục đích:** Danh mục các loại hình/chủ đề sự kiện (Âm nhạc, Thể thao...).

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `slug` | `varchar` | Có | Đường dẫn tĩnh thân thiện SEO (Ví dụ: le-hoi-am-nhac-2026) |
| `name_vi` | `varchar` | Có | Tên hiển thị (Tiếng Việt) |
| `name_en` | `varchar` | Có | Tên hiển thị (Tiếng Anh) |
| `display_order` | `int` | Có | Thứ tự hiển thị trên giao diện người dùng |
| `is_active` | `boolean` | Có | Cờ bật/tắt hiển thị (Active/Inactive) |

### Bảng `venues`
**Mục đích:** Danh mục địa điểm tổ chức sự kiện.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `name` | `varchar` | Có | Tên hiển thị |
| `address` | `varchar` | Có | Địa chỉ cụ thể (chuỗi) |
| `city_id` | `uuid` | Không | ID Thành phố |
| `latitude` | `float` | Có | Vĩ độ bản đồ |
| `longitude` | `float` | Có | Kinh độ bản đồ |
| `google_place_id` | `varchar` | Có | ID tham chiếu |
| `max_capacity` | `int` | Có | Sức chứa tối đa của toàn bộ địa điểm (Tránh bán lố vé) |

### Bảng `ref_organizations`
**Mục đích:** Bảng tham chiếu (snapshot) thông tin Ban tổ chức từ Identity Service.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `org_id` | `uuid` | Không | ID Ban tổ chức (tham chiếu sang Identity Service) |
| `display_name` | `varchar` | Có | Tên hiển thị công khai |
| `logo_key` | `varchar` | Có | Khóa S3 lưu trữ Logo |
| `status` | `organization_status` | Có | Trạng thái vòng đời của bản ghi (Enum) |

### Bảng `seat_map_templates`
**Mục đích:** Mẫu sơ đồ chỗ ngồi của một sự kiện/địa điểm.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `org_id` | `uuid` | Không | ID Ban tổ chức (tham chiếu sang Identity Service) |
| `name` | `varchar` | Có | Tên hiển thị |
| `version` | `int` | Có | Số phiên bản (Dùng cho Optimistic Locking) |
| `locked_at` | `timestamptz` | Có | Thời điểm khóa dữ liệu bản ghi |
| `created_by` | `uuid` | Có | ID người dùng thực hiện thao tác này (Tham chiếu Identity) |

### Bảng `seat_map_zones`
**Mục đích:** Khu vực (Zone) trong một sơ đồ (Ví dụ: Khán đài A, Khu VIP).

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `template_id` | `uuid` | Không | ID Mẫu sơ đồ ghế gốc |
| `name` | `varchar` | Có | Tên hiển thị |
| `zone_type` | `zone_type` | Có | Phân loại bản ghi (sử dụng Enum) |
| `ga_capacity` | `int` | Có | Sức chứa tối đa của khu vực General Admission (Vé đứng tự do) |
| `geometry` | `text` | Có | Mã SVG Path để render hình họa sơ đồ (Frontend) |
| `display_order` | `int` | Có | Thứ tự hiển thị trên giao diện người dùng |

### Bảng `seat_map_rows`
**Mục đích:** Hàng ghế (Row) trong một khu vực.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `zone_id` | `uuid` | Không | ID Khu vực (Zone) |
| `label` | `varchar` | Có | Nhãn hiển thị chung (Tên Zone/Row) |
| `display_order` | `int` | Có | Thứ tự hiển thị trên giao diện người dùng |

### Bảng `seat_map_seats`
**Mục đích:** Ghế ngồi (Seat) cụ thể trong một hàng.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `row_id` | `uuid` | Không | ID Hàng ghế (Row) |
| `seat_label` | `varchar` | Có | Nhãn định danh ghế (Ví dụ: A1, B2) |
| `seat_no` | `int` | Có | Số thứ tự của ghế |
| `x` | `float` | Có | Tọa độ X của ghế trên bản vẽ SVG |
| `y` | `float` | Có | Tọa độ Y của ghế trên bản vẽ SVG |

### Bảng `events`
**Mục đích:** Thông tin chính của một Sự kiện.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `org_id` | `uuid` | Không | ID Ban tổ chức (tham chiếu sang Identity Service) |
| `category_id` | `uuid` | Không | ID Thể loại sự kiện |
| `venue_id` | `uuid` | Không | ID Địa điểm tổ chức |
| `name` | `varchar` | Có | Tên hiển thị |
| `status` | `event_status` | Có | Trạng thái vòng đời của bản ghi (Enum) |
| `is_sale_paused` | `boolean` | Có | Cờ đánh dấu sự kiện đang bị ngưng bán vé tạm thời |
| `paused_by` | `uuid` | Có | ID người dùng thực hiện thao tác này (Tham chiếu Identity) |
| `paused_at` | `timestamptz` | Có | Thời điểm bị tạm ngưng mở bán |
| `sale_start_at` | `timestamptz` | Có | Giờ bắt đầu mở bán vé |
| `sale_end_at` | `timestamptz` | Có | Giờ đóng bán vé |
| `fee_rate_bp` | `int` | Có | Tỷ lệ phí nền tảng thu của sự kiện (Basis Point: 100 = 1%) |
| `fee_locked_at` | `timestamptz` | Có | Thời điểm chốt cứng phí nền tảng |
| `first_approved_at` | `timestamptz` | Có | Thời điểm được duyệt lần đầu tiên |
| `created_by` | `uuid` | Có | ID người dùng thực hiện thao tác này (Tham chiếu Identity) |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |

### Bảng `event_contents`
**Mục đích:** Bảng dữ liệu nghiệp vụ.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `event_id` | `uuid` | Không | ID Sự kiện |
| `description` | `text` | Có | Mô tả chi tiết |
| `banner_key` | `varchar` | Có | Khóa S3 lưu trữ Banner sự kiện |

### Bảng `event_faqs`
**Mục đích:** Các câu hỏi thường gặp (FAQ) của sự kiện.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `event_id` | `uuid` | Không | ID Sự kiện |
| `question` | `text` | Có | Câu hỏi thường gặp (FAQ) |
| `answer` | `text` | Có | Câu trả lời (FAQ) |
| `display_order` | `int` | Có | Thứ tự hiển thị trên giao diện người dùng |

### Bảng `event_sessions`
**Mục đích:** Các suất diễn (Session) cụ thể của một sự kiện.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `event_id` | `uuid` | Không | ID Sự kiện |
| `session_no` | `int` | Có | Số thứ tự suất diễn |
| `starts_at` | `timestamptz` | Có | Thời gian bắt đầu (của suất diễn/mức giá) |
| `ends_at` | `timestamptz` | Có | Thời gian kết thúc |
| `checkin_opens_at` | `timestamptz` | Có | Giờ mở cổng soát vé check-in |
| `checkin_closes_at` | `timestamptz` | Có | Giờ đóng cổng soát vé |
| `seat_map_template_id` | `uuid` | Không | ID Mẫu sơ đồ ghế gốc |
| `status` | `session_status` | Có | Trạng thái vòng đời của bản ghi (Enum) |
| `approval_status` | `approval_status` | Có | Trạng thái phê duyệt kiểm duyệt (Enum) |

### Bảng `ticket_classes`
**Mục đích:** Các hạng vé (Ticket Class) được bán ra.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `event_id` | `uuid` | Không | ID Sự kiện |
| `name` | `varchar` | Có | Tên hiển thị |
| `price` | `bigint` | Có | Số tiền / Phí / Giá vé |
| `total_quantity` | `int` | Có | Số lượng |
| `max_per_order` | `int` | Có | Giới hạn số lượng vé tối đa được mua trên 1 đơn hàng |
| `sale_start_at` | `timestamptz` | Có | Giờ bắt đầu mở bán vé |
| `sale_end_at` | `timestamptz` | Có | Giờ đóng bán vé |
| `display_order` | `int` | Có | Thứ tự hiển thị trên giao diện người dùng |
| `approval_status` | `approval_status` | Có | Trạng thái phê duyệt kiểm duyệt (Enum) |

### Bảng `ticket_class_zones`
**Mục đích:** Liên kết giữa Hạng vé và Khu vực sơ đồ ghế.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `ticket_class_id` | `uuid` | Không | ID Hạng vé |
| `zone_id` | `uuid` | Không | ID Khu vực (Zone) |

### Bảng `ticket_class_price_tiers`
**Mục đích:** Các mức giá theo từng khung thời gian/số lượng (Ví dụ: Early Bird).

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `ticket_class_id` | `uuid` | Không | ID Hạng vé |
| `tier_type` | `tier_type` | Có | Phân loại bản ghi (sử dụng Enum) |
| `price` | `bigint` | Có | Số tiền / Phí / Giá vé |
| `starts_at` | `timestamptz` | Có | Thời gian bắt đầu (của suất diễn/mức giá) |
| `ends_at` | `timestamptz` | Có | Thời gian kết thúc |
| `quantity_limit` | `int` | Có | Số lượng |
| `priority` | `int` | Có | Độ ưu tiên xử lý / hiển thị |
| `exclusive_with_vouchers` | `boolean` | Có | Chặn dùng chung với mã giảm giá (Boolean) |

### Bảng `event_change_requests`
**Mục đích:** Yêu cầu thay đổi thông tin sự kiện từ BTC (cần duyệt).

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `event_id` | `uuid` | Không | ID Sự kiện |
| `status` | `change_request_status` | Có | Trạng thái vòng đời của bản ghi (Enum) |
| `submitted_by` | `uuid` | Có | ID người dùng thực hiện thao tác này (Tham chiếu Identity) |
| `submitted_at` | `timestamptz` | Có | Thời điểm nộp yêu cầu |
| `reviewed_by` | `uuid` | Có | ID người dùng thực hiện thao tác này (Tham chiếu Identity) |
| `reviewed_at` | `timestamptz` | Có | Thời điểm Admin chốt duyệt yêu cầu |
| `review_note` | `text` | Có | Ghi chú phản hồi của Admin khi xét duyệt |

### Bảng `event_change_items`
**Mục đích:** Chi tiết các trường dữ liệu bị thay đổi trong yêu cầu.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `change_request_id` | `uuid` | Không | ID Yêu cầu thay đổi |
| `entity_type` | `varchar` | Có | Phân loại bản ghi (sử dụng Enum) |
| `entity_id` | `uuid` | Có | ID tham chiếu |
| `operation` | `varchar` | Có | Hành động cập nhật (CREATE/UPDATE/DELETE) |
| `field_name` | `varchar` | Có | Tên trường thông tin (column) bị thay đổi |
| `old_value` | `text` | Có | Giá trị dữ liệu cũ trước khi thay đổi (JSON) |
| `new_value` | `text` | Có | Giá trị dữ liệu mới yêu cầu cập nhật (JSON) |

### Bảng `event_status_history`
**Mục đích:** Lịch sử thay đổi trạng thái của sự kiện/suất diễn.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `event_id` | `uuid` | Không | ID Sự kiện |
| `session_id` | `uuid` | Không | ID Suất diễn |
| `action` | `varchar` | Có | Hành động được thực hiện (VD: CREATE, UPDATE, DELETE) |
| `from_status` | `varchar` | Có | Trạng thái bản ghi (sử dụng Enum) |
| `to_status` | `varchar` | Có | Trạng thái bản ghi (sử dụng Enum) |
| `actor_id` | `uuid` | Có | ID Người thực hiện (Tham chiếu sang Identity Service) |
| `reason` | `text` | Có | Lý do thực hiện hành động (Hủy bỏ/Đổi trạng thái) |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |

### Bảng `event_cancellations`
**Mục đích:** Lịch sử hủy sự kiện/suất diễn.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `event_id` | `uuid` | Không | ID Sự kiện |
| `session_id` | `uuid` | Không | ID Suất diễn |
| `cancelled_by` | `uuid` | Có | ID người dùng thực hiện thao tác này (Tham chiếu Identity) |
| `otp_verified_at` | `timestamptz` | Có | Thời điểm xác thực mã OTP thành công |
| `reason` | `text` | Có | Lý do thực hiện hành động (Hủy bỏ/Đổi trạng thái) |
| `announcement_text` | `text` | Có | Dòng thông báo ngắn ghim trên trang sự kiện |
| `cancelled_at` | `timestamptz` | Có | Thời điểm thao tác hủy sự kiện |

### Bảng `outbox_events`
**Mục đích:** Bảng Outbox pattern để gửi event ra Message Broker.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `aggregate_type` | `varchar` | Có | Phân loại bản ghi (sử dụng Enum) |
| `aggregate_id` | `uuid` | Có | ID tham chiếu |
| `event_type` | `varchar` | Có | Phân loại bản ghi (sử dụng Enum) |
| `payload` | `jsonb` | Có | Dữ liệu JSON của event |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |
| `published_at` | `timestamptz` | Có | Thời điểm phát hành công khai sự kiện |

### Bảng `inbox_events`
**Mục đích:** Bảng Inbox pattern để chống xử lý lặp event.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `consumer` | `varchar` | Không | Tên nhóm Consumer xử lý event (cho Inbox) |
| `event_id` | `uuid` | Không | ID Sự kiện |
| `received_at` | `timestamptz` | Có | Thời điểm ghi nhận received |

### Bảng `audit_logs`
**Mục đích:** Lưu vết lịch sử thay đổi (Audit).

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `actor_type` | `varchar` | Có | Phân loại bản ghi (sử dụng Enum) |
| `actor_id` | `uuid` | Có | ID Người thực hiện (Tham chiếu sang Identity Service) |
| `action` | `varchar` | Có | Hành động được thực hiện (VD: CREATE, UPDATE, DELETE) |
| `object_type` | `varchar` | Có | Phân loại bản ghi (sử dụng Enum) |
| `object_id` | `uuid` | Có | ID tham chiếu |
| `before` | `jsonb` | Có | Dữ liệu JSON trước khi đổi |
| `after` | `jsonb` | Có | Dữ liệu JSON sau khi đổi |
| `reason` | `varchar` | Có | Lý do thực hiện hành động (Hủy bỏ/Đổi trạng thái) |
| `source` | `varchar` | Có | Nguồn gốc thao tác hệ thống |
| `correlation_id` | `varchar` | Có | ID tham chiếu |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |

## 4. State / Status / Type

Dưới đây là các State Machine được định nghĩa chặt chẽ trong DBML thông qua kiểu Enum, bao gồm vòng đời và luồng chuyển đổi trạng thái của từng đối tượng:

### 4.1. Trạng thái Sự kiện (`event_status`)
- **Các trạng thái:** `DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `PUBLISHED`, `CANCELLED`, `COMPLETED`
- **Bắt đầu:** `DRAFT` (BTC đang soạn thảo, chưa mở bán).
- **Luồng chuyển đổi:**
  - `DRAFT` ➔ `PENDING_APPROVAL`: BTC gửi yêu cầu duyệt sự kiện lên Admin.
  - `PENDING_APPROVAL` ➔ `APPROVED`: Admin duyệt. Sự kiện đã hợp lệ nhưng có thể chưa public.
  - `APPROVED` ➔ `PUBLISHED`: Sự kiện chính thức hiển thị trên sàn và bắt đầu bán vé.
  - Bất kỳ trạng thái nào ➔ `CANCELLED`: Sự kiện bị hủy bỏ hoàn toàn (cần Refund cho khách).
  - `PUBLISHED` ➔ `COMPLETED`: Sự kiện đã diễn ra xong và kết thúc.
- **Kết thúc:** `CANCELLED` hoặc `COMPLETED`.

### 4.2. Trạng thái Suất diễn (`session_status`)
- **Các trạng thái:** `SCHEDULED`, `ONGOING`, `COMPLETED`, `CANCELLED`
- **Bắt đầu:** `SCHEDULED` (Đã được lên lịch).
- **Luồng chuyển đổi:**
  - `SCHEDULED` ➔ `ONGOING`: Suất diễn bắt đầu (giờ check-in mở).
  - `ONGOING` ➔ `COMPLETED`: Suất diễn kết thúc.
  - `SCHEDULED` ➔ `CANCELLED`: Suất diễn bị hủy (hoàn tiền hoặc dời lịch).
- **Kết thúc:** `COMPLETED` hoặc `CANCELLED`.

### 4.3. Trạng thái Phê duyệt (`approval_status`)
- **Áp dụng cho:** `event_sessions`, `ticket_classes`.
- **Các trạng thái:** `PENDING`, `APPROVED`, `REJECTED`
- **Bắt đầu:** `PENDING` (Đang chờ Admin duyệt).
- **Luồng chuyển đổi:** Admin có thể chuyển từ `PENDING` sang `APPROVED` (Cho phép hiển thị/bán vé) hoặc `REJECTED` (Từ chối).

### 4.4. Trạng thái Yêu cầu thay đổi Sự kiện (`change_request_status`)
- **Các trạng thái:** `PENDING`, `APPROVED`, `REJECTED`
- **Bắt đầu:** `PENDING` (BTC yêu cầu cập nhật thông tin sự kiện sau khi đã duyệt).
- **Luồng chuyển đổi:** Chuyển sang `APPROVED` (áp dụng thay đổi) hoặc `REJECTED`.

### 4.5. Phân loại Khối ghế / Loại vé (`zone_type`, `tier_type`)
- **`zone_type`:** `SEATED` (Vé có số ghế cụ thể), `GA` (General Admission - Vé đứng tự do, không số ghế).
- **`tier_type`:** `EARLY_BIRD` (Vé mua sớm, giá rẻ), `REGULAR` (Vé giá thường), `VIP` (Vé đặc biệt).

## 5. Flow chính
```text
ref_organizations
   ↓
events (Tạo sự kiện)
   ↓
event_sessions & ticket_classes
```
- BTC (nằm trong `ref_organizations`) tạo mới `events` (Sự kiện).
- Sự kiện được chia thành nhiều `event_sessions` (Suất diễn/Khung giờ) và `ticket_classes` (Loại vé).
- Khi khách hàng truy cập sàn thương mại, dữ liệu hiển thị chủ yếu được lấy từ 3 bảng này. Khi khách hàng nhấn "Mua vé", Booking Service sẽ tham chiếu sang ID của Catalog.

## 6. Tóm tắt

| Table | Mục đích |
|-------|----------|
| `cities` | Danh mục thành phố. |
| `categories` | Danh mục các loại hình/chủ đề sự kiện (Âm nhạc, Thể thao...). |
| `venues` | Danh mục địa điểm tổ chức sự kiện. |
| `ref_organizations` | Bảng tham chiếu (snapshot) thông tin Ban tổ chức từ Identity Service. |
| `seat_map_templates` | Mẫu sơ đồ chỗ ngồi của một sự kiện/địa điểm. |
| `seat_map_zones` | Khu vực (Zone) trong một sơ đồ (Ví dụ: Khán đài A, Khu VIP). |
| `seat_map_rows` | Hàng ghế (Row) trong một khu vực. |
| `seat_map_seats` | Ghế ngồi (Seat) cụ thể trong một hàng. |
| `events` | Thông tin chính của một Sự kiện. |
| `event_contents` | Bảng dữ liệu nghiệp vụ. |
| `event_faqs` | Các câu hỏi thường gặp (FAQ) của sự kiện. |
| `event_sessions` | Các suất diễn (Session) cụ thể của một sự kiện. |
| `ticket_classes` | Các hạng vé (Ticket Class) được bán ra. |
| `ticket_class_zones` | Liên kết giữa Hạng vé và Khu vực sơ đồ ghế. |
| `ticket_class_price_tiers` | Các mức giá theo từng khung thời gian/số lượng (Ví dụ: Early Bird). |
| `event_change_requests` | Yêu cầu thay đổi thông tin sự kiện từ BTC (cần duyệt). |
| `event_change_items` | Chi tiết các trường dữ liệu bị thay đổi trong yêu cầu. |
| `event_status_history` | Lịch sử thay đổi trạng thái của sự kiện/suất diễn. |
| `event_cancellations` | Lịch sử hủy sự kiện/suất diễn. |
| `outbox_events` | Bảng Outbox pattern để gửi event ra Message Broker. |
| `inbox_events` | Bảng Inbox pattern để chống xử lý lặp event. |
| `audit_logs` | Lưu vết lịch sử thay đổi (Audit). |
