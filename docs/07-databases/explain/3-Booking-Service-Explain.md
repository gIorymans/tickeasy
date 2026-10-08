# Tài liệu Database - Booking Service

## 1. Tổng quan
* **Mục đích:** Booking Service quản lý luồng tồn kho (Inventory) và quy trình Đặt vé (Ticketing/Booking) bao gồm việc giữ chỗ, tính toán giá, áp mã giảm giá, sinh đơn hàng và hủy vé. Service này là nơi xảy ra độ tranh chấp tài nguyên (Concurrency) cực cao.
* **Nhóm bảng chính:**
  - Nhóm Danh mục nội bộ (ref_events, ref_sessions, ref_session_ticket_classes...)
  - Nhóm Quản lý Tồn kho & Ghế (session_seats, ga_inventory, price_tier_counters)
  - Nhóm Giữ chỗ & Đơn hàng (reservations, orders, order_items...)
  - Nhóm Khuyến mãi (promotions, promotion_codes, promotion_usages...)
  - Nhóm Hoàn hủy vé (cancellation_requests...)
  - Nhóm System & Idempotency (idempotency_keys, outbox, inbox)

## 2. Quan hệ giữa các bảng
* **Cách đọc:** 
  1. User chọn vé -> Tác động vào `session_seats` (ghế ngồi) hoặc `ga_inventory` (vé đứng tự do) và sinh ra `reservations` (Phiên giữ chỗ).
  2. Bấm thanh toán -> Áp `promotions` (Giảm giá) -> Sinh ra `orders` (Đơn hàng).
* **UUID ngoại lai (External References):** Tuyệt đối không FK cross-service tới Catalog. Mọi bảng `ref_...` đều là snapshot hoặc nhận event sync từ Catalog. Các ID như `account_id` trỏ sang Identity Service.

## 3. Giải thích từng bảng
### Bảng `ref_events`
**Mục đích:** Snapshot dữ liệu Sự kiện từ Catalog.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `event_id` | `uuid` | Không | ID Sự kiện (tham chiếu UUID ngoại lai) |
| `org_id` | `uuid` | Có | ID Ban tổ chức (Tham chiếu Identity) |
| `status` | `event_status` | Có | Trạng thái vòng đời (sử dụng Enum) |
| `is_sale_paused` | `boolean` | Có | Cờ đánh dấu (Boolean) |
| `sale_start_at` | `timestamptz` | Có | Thời điểm mở bán vé |
| `sale_end_at` | `timestamptz` | Có | Thời điểm đóng bán vé |
| `max_tickets_per_account` | `int` | Có | Số lượng đếm |

### Bảng `ref_sessions`
**Mục đích:** Snapshot dữ liệu Suất diễn từ Catalog.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `session_id` | `uuid` | Không | ID Suất diễn |
| `event_id` | `uuid` | Không | ID Sự kiện (tham chiếu UUID ngoại lai) |
| `starts_at` | `timestamptz` | Có | Thời điểm bắt đầu |
| `status` | `session_status` | Có | Trạng thái vòng đời (sử dụng Enum) |

### Bảng `ref_ticket_classes`
**Mục đích:** Snapshot dữ liệu Hạng vé từ Catalog.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `ticket_class_id` | `uuid` | Không | ID Hạng vé |
| `event_id` | `uuid` | Không | ID Sự kiện (tham chiếu UUID ngoại lai) |
| `name` | `varchar` | Có | Tên hiển thị (Chuỗi) |
| `price` | `bigint` | Có | Giá bán |
| `max_per_order` | `int` | Có | Thông tin dữ liệu (chuỗi/số) |
| `sale_start_at` | `timestamptz` | Có | Thời điểm mở bán vé |
| `sale_end_at` | `timestamptz` | Có | Thời điểm đóng bán vé |

### Bảng `ref_price_tiers`
**Mục đích:** Snapshot dữ liệu Khung giá (Tiers) từ Catalog.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `tier_id` | `uuid` | Không | ID Khung giá |
| `ticket_class_id` | `uuid` | Không | ID Hạng vé |
| `tier_type` | `tier_type` | Có | Phân loại / Định dạng |
| `price` | `bigint` | Có | Giá bán |
| `starts_at` | `timestamptz` | Có | Thời điểm bắt đầu |
| `ends_at` | `timestamptz` | Có | Thời điểm kết thúc |
| `quantity_limit` | `int` | Có | Giới hạn (Số lượng tối đa) |
| `priority` | `int` | Có | Thông tin dữ liệu (chuỗi/số) |
| `exclusive_with_vouchers` | `boolean` | Có | Cờ đánh dấu (Boolean) |

### Bảng `ref_session_ticket_classes`
**Mục đích:** Bảng cấu hình Hạng vé bán theo từng Suất diễn cụ thể.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `session_ticket_class_id` | `uuid` | Không | ID Mapped Hạng vé theo Suất diễn |
| `session_id` | `uuid` | Không | ID Suất diễn |
| `ticket_class_id` | `uuid` | Không | ID Hạng vé |
| `name` | `varchar` | Có | Tên hiển thị (Chuỗi) |
| `price` | `bigint` | Có | Giá bán |
| `max_per_order` | `int` | Có | Thông tin dữ liệu (chuỗi/số) |
| `sale_start_at` | `timestamptz` | Có | Thời điểm mở bán vé |
| `sale_end_at` | `timestamptz` | Có | Thời điểm đóng bán vé |
| `status` | `ticket_class_status` | Có | Trạng thái vòng đời (sử dụng Enum) |

### Bảng `session_seats`
**Mục đích:** Danh sách từng ghế vật lý của suất diễn và trạng thái giữ ghế.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `session_id` | `uuid` | Không | ID Suất diễn |
| `template_seat_id` | `uuid` | Có | ID Ghế trên Sơ đồ Catalog |
| `ticket_class_id` | `uuid` | Không | ID Hạng vé |
| `zone_name` | `varchar` | Có | Tên hiển thị (Chuỗi) |
| `row_label` | `varchar` | Có | Thông tin dữ liệu (chuỗi/số) |
| `seat_label` | `varchar` | Có | Thông tin dữ liệu (chuỗi/số) |
| `status` | `ticket_class_status` | Có | Trạng thái vòng đời (sử dụng Enum) |
| `reservation_id` | `uuid` | Có | ID Phiên giữ chỗ |
| `version` | `int` | Có | Số phiên bản phục vụ Optimistic Locking chặn conflict |

### Bảng `ga_inventory`
**Mục đích:** Kho chứa số lượng vé đứng (General Admission), dùng Optimistic Locking để chống bán lố.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `session_ticket_class_id` | `uuid` | Không | ID Mapped Hạng vé theo Suất diễn |
| `total_qty` | `int` | Có | Số lượng |
| `held_qty` | `int` | Có | Số lượng |
| `sold_qty` | `int` | Có | Số lượng |
| `version` | `int` | Có | Số phiên bản phục vụ Optimistic Locking chặn conflict |

### Bảng `price_tier_counters`
**Mục đích:** Bộ đếm số lượng vé đã bán theo từng khung giá.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `tier_id` | `uuid` | Không | ID Khung giá |
| `session_ticket_class_id` | `uuid` | Không | ID Mapped Hạng vé theo Suất diễn |
| `sold_qty` | `int` | Có | Số lượng |

### Bảng `account_event_purchase_counters`
**Mục đích:** Bộ đếm số vé mà mỗi User đã mua cho sự kiện (để chặn giới hạn mua).

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `account_id` | `uuid` | Không | ID Khách hàng / Tài khoản mua (Tham chiếu Identity) |
| `event_id` | `uuid` | Không | ID Sự kiện (tham chiếu UUID ngoại lai) |
| `active_qty` | `int` | Có | Số lượng |

### Bảng `reservations`
**Mục đích:** Phiên giữ chỗ tạm thời (Giữ inventory trong 15 phút).

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `buyer_account_id` | `uuid` | Có | ID Khách hàng / Tài khoản mua (Tham chiếu Identity) |
| `session_id` | `uuid` | Không | ID Suất diễn |
| `order_id` | `uuid` | Có | ID Đơn hàng |
| `status` | `seat_status` | Có | Trạng thái vòng đời (sử dụng Enum) |
| `expires_at` | `timestamptz` | Có | Thời điểm hết hạn (Giữ chỗ/Thanh toán) |
| `grace_until` | `timestamptz` | Có | Thông tin dữ liệu (chuỗi/số) |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |

### Bảng `reservation_status_history`
**Mục đích:** Lịch sử thay đổi trạng thái của phiên giữ chỗ.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `reservation_id` | `uuid` | Không | ID Phiên giữ chỗ |
| `from_status` | `reservation_status` | Có | Trạng thái vòng đời (sử dụng Enum) |
| `to_status` | `reservation_status` | Có | Trạng thái vòng đời (sử dụng Enum) |
| `reason` | `varchar` | Có | Lý do |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |

### Bảng `reservation_items`
**Mục đích:** Chi tiết các vé (và ghế) đang được giữ trong phiên.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `reservation_id` | `uuid` | Không | ID Phiên giữ chỗ |
| `ticket_class_id` | `uuid` | Không | ID Hạng vé |
| `session_seat_id` | `uuid` | Có | ID Ghế vật lý của suất diễn |
| `quantity` | `int` | Không | Số lượng mua |

### Bảng `orders`
**Mục đích:** Đơn hàng chính thức (được sinh ra khi tiến hành thanh toán).

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `order_no` | `varchar` | Có | Mã đơn hàng hiển thị cho khách |
| `buyer_account_id` | `uuid` | Có | ID Khách hàng / Tài khoản mua (Tham chiếu Identity) |
| `event_id` | `uuid` | Không | ID Sự kiện (tham chiếu UUID ngoại lai) |
| `session_id` | `uuid` | Không | ID Suất diễn |
| `reservation_id` | `uuid` | Không | ID Phiên giữ chỗ |
| `status` | `order_status` | Có | Trạng thái vòng đời (sử dụng Enum) |
| `contact_name` | `varchar` | Có | Tên người liên hệ |
| `contact_email_enc` | `varchar` | Có | Email liên hệ (Mã hóa) |
| `contact_phone_enc` | `varchar` | Có | Số điện thoại liên hệ (Mã hóa) |
| `contact_phone_hash` | `varchar` | Có | Số điện thoại liên hệ (Hash để tìm kiếm) |
| `currency` | `varchar` | Có | Dữ liệu đã được mã hóa bảo mật |
| `subtotal_amount` | `bigint` | Có | Tổng tiền trước khi giảm giá |
| `discount_amount` | `bigint` | Có | Số tiền được giảm giá |
| `payable_amount` | `bigint` | Có | Số tiền khách thực sự phải trả |
| `refund_policy_template_id` | `uuid` | Có | Mã tham chiếu / Mã định danh |
| `refund_policy_snapshot` | `jsonb` | Có | Lưu bản Snapshot JSON chính sách hoàn tiền để đối soát nếu BTC đổi chính sách |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |
| `paid_at` | `timestamptz` | Có | Thời điểm khách thanh toán xong |
| `expires_at` | `timestamptz` | Có | Thời điểm hết hạn (Giữ chỗ/Thanh toán) |

### Bảng `order_buyer_identities`
**Mục đích:** Thông tin định danh của người mua đơn hàng (nếu bắt buộc KYC).

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `order_id` | `uuid` | Không | ID Đơn hàng |
| `id_number_enc` | `varchar` | Có | Mã định danh/CMND khách hàng (Mã hóa) |

### Bảng `order_items`
**Mục đích:** Chi tiết từng chiếc vé trong đơn hàng.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `order_id` | `uuid` | Không | ID Đơn hàng |
| `ticket_class_id` | `uuid` | Không | ID Hạng vé |
| `price_tier_id` | `uuid` | Không | ID Khung giá |
| `session_seat_id` | `uuid` | Có | ID Ghế vật lý của suất diễn |
| `quantity` | `int` | Không | Số lượng mua |
| `list_price` | `bigint` | Có | Giá niêm yết (Gốc) lúc khách hàng đặt mua |
| `discount_allocated` | `bigint` | Có | Số tiền được giảm giá |
| `paid_price` | `bigint` | Có | Số tiền khách thực sự phải trả |
| `status` | `order_item_status` | Có | Trạng thái vòng đời (sử dụng Enum) |

### Bảng `order_status_history`
**Mục đích:** Lịch sử chuyển đổi trạng thái của Đơn hàng.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `order_id` | `uuid` | Không | ID Đơn hàng |
| `from_status` | `reservation_status` | Có | Trạng thái vòng đời (sử dụng Enum) |
| `to_status` | `order_status` | Có | Trạng thái vòng đời (sử dụng Enum) |
| `reason` | `varchar` | Có | Lý do |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |

### Bảng `promotions`
**Mục đích:** Cấu hình chương trình Khuyến mãi/Mã giảm giá.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `name` | `varchar` | Có | Tên hiển thị (Chuỗi) |
| `promo_type` | `promo_type` | Có | Phân loại / Định dạng |
| `funded_by` | `varchar` | Có | Thông tin dữ liệu (chuỗi/số) |
| `org_id` | `uuid` | Có | ID Ban tổ chức (Tham chiếu Identity) |
| `event_id` | `uuid` | Có | ID Sự kiện (tham chiếu UUID ngoại lai) |
| `discount_kind` | `discount_kind` | Có | Số lượng đếm |
| `discount_value` | `bigint` | Có | Số lượng đếm |
| `max_discount_cap` | `bigint` | Có | Mức giảm giá tối đa (Ví dụ: Giảm 10% nhưng tối đa 50K) |
| `min_order_amount` | `bigint` | Có | Giá trị đơn hàng tối thiểu để áp dụng khuyến mãi |
| `min_quantity` | `int` | Có | Thông tin dữ liệu (chuỗi/số) |
| `starts_at` | `timestamptz` | Có | Thời điểm bắt đầu |
| `ends_at` | `timestamptz` | Có | Thời điểm kết thúc |
| `total_usage_limit` | `int` | Có | Giới hạn (Số lượng tối đa) |
| `per_account_limit` | `int` | Có | Số lượng đếm |
| `exclusive_with_price_tiers` | `boolean` | Có | Cờ đánh dấu (Boolean) |
| `status` | `promotion_status` | Có | Trạng thái vòng đời (sử dụng Enum) |
| `created_by` | `uuid` | Có | ID Người thao tác (Tham chiếu Identity) |

### Bảng `promotion_codes`
**Mục đích:** Các mã Code chuỗi để khách nhập.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `promotion_id` | `uuid` | Không | ID Chương trình khuyến mãi |
| `code` | `varchar` | Có | Mã tham chiếu / Mã định danh |

### Bảng `promotion_ticket_classes`
**Mục đích:** Giới hạn Khuyến mãi chỉ được áp dụng cho Hạng vé nào.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `promotion_id` | `uuid` | Không | ID Chương trình khuyến mãi |
| `ticket_class_id` | `uuid` | Không | ID Hạng vé |

### Bảng `promotion_usage_counters`
**Mục đích:** Bộ đếm tổng số lượt dùng của cả chương trình Khuyến mãi.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `promotion_id` | `uuid` | Không | ID Chương trình khuyến mãi |
| `used_qty` | `int` | Có | Số lượng |

### Bảng `promotion_account_counters`
**Mục đích:** Bộ đếm lượt dùng khuyến mãi trên mỗi User.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `promotion_id` | `uuid` | Không | ID Chương trình khuyến mãi |
| `account_id` | `uuid` | Không | ID Khách hàng / Tài khoản mua (Tham chiếu Identity) |
| `used_qty` | `int` | Có | Số lượng |

### Bảng `promotion_usages`
**Mục đích:** Lịch sử sử dụng khuyến mãi của một Đơn hàng.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `promotion_id` | `uuid` | Không | ID Chương trình khuyến mãi |
| `account_id` | `uuid` | Có | ID Khách hàng / Tài khoản mua (Tham chiếu Identity) |
| `order_id` | `uuid` | Không | ID Đơn hàng |
| `status` | `promotion_usage_status` | Có | Trạng thái vòng đời (sử dụng Enum) |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |
| `updated_at` | `timestamptz` | Có | Thời điểm cập nhật bản ghi |

### Bảng `order_promotion_applications`
**Mục đích:** Record lưu Đơn hàng đã áp dụng Khuyến mãi nào.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `order_id` | `uuid` | Không | ID Đơn hàng |
| `promotion_id` | `uuid` | Không | ID Chương trình khuyến mãi |
| `promotion_code_id` | `uuid` | Không | ID Mã Code khuyến mãi |
| `funded_by` | `varchar` | Có | Thông tin dữ liệu (chuỗi/số) |
| `discount_amount` | `bigint` | Có | Số tiền được giảm giá |

### Bảng `order_item_discount_allocations`
**Mục đích:** Chia tỉ lệ (Allocate) tiền giảm giá xuống từng vé cụ thể trong Đơn hàng.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `order_item_id` | `uuid` | Không | ID Vé trong Đơn hàng |
| `application_id` | `uuid` | Không | ID Lượt áp dụng khuyến mãi |
| `amount` | `bigint` | Có | Số tiền (VND) |

### Bảng `cancellation_requests`
**Mục đích:** Yêu cầu hủy/hoàn vé từ khách hàng.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `order_id` | `uuid` | Không | ID Đơn hàng |
| `requested_by` | `uuid` | Có | ID Người thao tác (Tham chiếu Identity) |
| `cause` | `varchar` | Có | Lý do / Nguyên nhân |
| `policy_tier_id` | `uuid` | Có | ID tham chiếu |
| `refund_percent` | `int` | Có | Mã tham chiếu / Mã định danh |
| `status` | `cancellation_status` | Có | Trạng thái vòng đời (sử dụng Enum) |
| `requested_at` | `timestamptz` | Có | Thời điểm yêu cầu được tạo |
| `decided_at` | `timestamptz` | Có | Thời điểm ghi nhận decided |
| `reject_reason` | `varchar` | Có | Lý do / Nguyên nhân |

### Bảng `cancellation_request_items`
**Mục đích:** Chi tiết số tiền được hoàn lại cho từng vé.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `cancellation_request_id` | `uuid` | Không | ID Yêu cầu hủy đơn |
| `order_item_id` | `uuid` | Không | ID Vé trong Đơn hàng |
| `refund_amount` | `bigint` | Có | Số tiền (VND) |
| `penalty_amount` | `bigint` | Có | Số tiền (VND) |

### Bảng `idempotency_keys`
**Mục đích:** Bảng chặn Request trùng lặp (Idempotency) từ thiết bị của User.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `account_id` | `uuid` | Có | ID Khách hàng / Tài khoản mua (Tham chiếu Identity) |
| `idempotency_key` | `varchar` | Có | Dữ liệu đã được mã hóa bảo mật |
| `operation` | `varchar` | Có | Hành động (VD: CREATE, UPDATE) |
| `request_hash` | `varchar` | Có | Chuỗi băm (Hash) để bảo mật/tìm kiếm |
| `response_status` | `int` | Có | Trạng thái vòng đời (sử dụng Enum) |
| `response_body` | `jsonb` | Có | Nội dung dữ liệu JSON/Text |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |
| `expires_at` | `timestamptz` | Có | Thời điểm hết hạn (Giữ chỗ/Thanh toán) |

### Bảng `outbox_events`
**Mục đích:** Bảng Outbox gửi Message Broker.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `aggregate_type` | `varchar` | Có | Loại Domain Aggregate |
| `aggregate_id` | `uuid` | Có | ID của Domain Aggregate gốc |
| `event_type` | `varchar` | Có | Loại Sự kiện Kafka |
| `payload` | `jsonb` | Có | Dữ liệu nội dung Event gửi ra ngoài |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |
| `published_at` | `timestamptz` | Có | Thời điểm đẩy event ra Message Broker |

### Bảng `inbox_events`
**Mục đích:** Bảng Inbox nhận Event từ service khác.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `consumer` | `varchar` | Không | Tên nhóm Consumer xử lý event (cho Inbox) |
| `event_id` | `uuid` | Không | ID Sự kiện (tham chiếu UUID ngoại lai) |
| `received_at` | `timestamptz` | Có | Thời điểm nhận được event |

### Bảng `audit_logs`
**Mục đích:** Bảng Audit log (nếu có).

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `actor_type` | `varchar` | Có | Phân loại / Định dạng |
| `actor_id` | `uuid` | Có | ID người thao tác |
| `action` | `varchar` | Có | Hành động thao tác (CREATE/UPDATE/DELETE) |
| `object_type` | `varchar` | Có | Phân loại / Định dạng |
| `object_id` | `uuid` | Có | ID thực thể bị tác động |
| `before` | `jsonb` | Có | Dữ liệu trước khi đổi |
| `after` | `jsonb` | Có | Dữ liệu sau khi đổi |
| `reason` | `varchar` | Có | Lý do |
| `source` | `varchar` | Có | Nguồn thao tác |
| `correlation_id` | `varchar` | Có | Mã truy vết liên dịch vụ |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |

## 4. State / Status / Type

Dưới đây là các State Machine được định nghĩa chặt chẽ trong DBML thông qua kiểu Enum, bao gồm vòng đời và luồng chuyển đổi trạng thái của từng đối tượng quan trọng trong Booking:

### 4.1. Trạng thái Đơn hàng (`order_status`)
- **Các trạng thái:** `DRAFT`, `PENDING_PAYMENT`, `PAID`, `CANCELLED`, `REFUNDED`
- **Bắt đầu:** `DRAFT` (Giữ chỗ thành công, đang nhập thông tin) hoặc `PENDING_PAYMENT` (Chuyển sang bước thanh toán).
- **Luồng chuyển đổi:**
  - `DRAFT` ➔ `PENDING_PAYMENT`: Khách đã điền xong thông tin, tạo payment link.
  - `PENDING_PAYMENT` ➔ `PAID`: Khách thanh toán thành công qua MoMo/VNPay (Webhook trả về).
  - `PENDING_PAYMENT` ➔ `CANCELLED`: Quá hạn thanh toán (TTL Expired) hoặc khách hủy đơn.
  - `PAID` ➔ `REFUNDED`: Đơn hàng bị hoàn tiền một phần hoặc toàn bộ (do sự kiện bị hủy hoặc khách yêu cầu).
- **Kết thúc:** `PAID`, `CANCELLED` hoặc `REFUNDED`.

### 4.2. Trạng thái Giữ chỗ (`reservation_status`)
- **Các trạng thái:** `PENDING`, `HELD`, `CONFIRMED`, `CANCELLED`, `EXPIRED`
- **Bắt đầu:** `PENDING` (Đang cố gắng acquire inventory).
- **Luồng chuyển đổi:**
  - `PENDING` ➔ `HELD`: Giữ vé (trừ quota) và giữ ghế thành công. Bắt đầu đếm ngược thời gian.
  - `HELD` ➔ `CONFIRMED`: Khách thanh toán đơn hàng thành công (Đồng bộ từ `order_status = PAID`).
  - `HELD` ➔ `EXPIRED`: Quá hạn 15 phút nhưng không thanh toán. Inventory được nhả lại.
  - `HELD` ➔ `CANCELLED`: Khách/Hệ thống chủ động hủy giữ chỗ.
- **Kết thúc:** `CONFIRMED`, `CANCELLED` hoặc `EXPIRED`.

### 4.3. Trạng thái Ghế / Vé có vị trí (`seat_status`)
- **Các trạng thái:** `AVAILABLE`, `HELD`, `SOLD`
- **Bắt đầu:** `AVAILABLE` (Ghế trống).
- **Luồng chuyển đổi:**
  - `AVAILABLE` ➔ `HELD`: Ghế bị đưa vào một Reservation đang `HELD`.
  - `HELD` ➔ `SOLD`: Đơn hàng chứa ghế này đã được thanh toán.
  - `HELD` ➔ `AVAILABLE`: Reservation hết hạn hoặc bị hủy, ghế được nhả lại cho người khác mua.
- **Kết thúc:** `SOLD` (nhưng có thể hoàn lại thành `AVAILABLE` nếu khách refund trả vé).

### 4.4. Trạng thái Item Đơn hàng (`order_item_status`)
- **Các trạng thái:** `VALID`, `REFUNDED`, `CANCELLED`
- **Luồng chuyển đổi:** Mặc định khi mua xong là `VALID`. Nếu một vé trong đơn bị yêu cầu hoàn hủy thì item đó chuyển thành `REFUNDED` / `CANCELLED`.

### 4.5. Trạng thái Mã giảm giá (`promotion_status`)
- **Các trạng thái:** `ACTIVE`, `IN_ACTIVE`, `EXPIRED`
- **Luồng chuyển đổi:** `ACTIVE` (đang có hiệu lực) có thể chuyển sang `IN_ACTIVE` (Admin tắt đi) hoặc tự động thành `EXPIRED` khi quá hạn.

### 4.6. Phân loại Khuyến mãi (`promo_type`, `discount_kind`)
- **`promo_type`:** `CODE` (Khách phải nhập mã text), `AUTOMATIC` (Tự động áp dụng nếu đủ điều kiện).
- **`discount_kind`:** `PERCENTAGE` (Giảm theo % giá vé), `FIXED_AMOUNT` (Giảm tiền mặt cố định).

### 4.7. Trạng thái Yêu cầu hủy/hoàn vé (`cancellation_status`)
- **Các trạng thái:** `PENDING`, `APPROVED`, `REJECTED`
- **Bắt đầu:** `PENDING` (Khách nộp đơn xin hoàn vé).
- **Luồng chuyển đổi:** Chuyển sang `APPROVED` (Tiến hành gọi Payment để refund) hoặc `REJECTED` (Từ chối).

## 5. Flow chính
```text
Tồn kho (session_seats, ga_inventory)
   ↓
Giữ chỗ (reservations)
   ↓
Tạo Đơn (orders, order_items)
   ↓
Thanh toán (Update orders = PAID)
```
- Khách yêu cầu mua -> Booking API dùng Optimistic Locking (dựa vào cờ `version`) trừ `ga_inventory` và cấp ghế `session_seats` -> Tạo `reservations`.
- Khách xác nhận -> Sinh `orders` -> Thanh toán. Nếu thanh toán lỗi / timeout -> Hủy `orders`, thả `reservations` trả tồn kho về trạng thái `AVAILABLE`.

## 6. Tóm tắt

| Table | Mục đích |
|-------|----------|
| `ref_events` | Snapshot dữ liệu Sự kiện từ Catalog. |
| `ref_sessions` | Snapshot dữ liệu Suất diễn từ Catalog. |
| `ref_ticket_classes` | Snapshot dữ liệu Hạng vé từ Catalog. |
| `ref_price_tiers` | Snapshot dữ liệu Khung giá (Tiers) từ Catalog. |
| `ref_session_ticket_classes` | Bảng cấu hình Hạng vé bán theo từng Suất diễn cụ thể. |
| `session_seats` | Danh sách từng ghế vật lý của suất diễn và trạng thái giữ ghế. |
| `ga_inventory` | Kho chứa số lượng vé đứng (General Admission), dùng Optimistic Locking để chống bán lố. |
| `price_tier_counters` | Bộ đếm số lượng vé đã bán theo từng khung giá. |
| `account_event_purchase_counters` | Bộ đếm số vé mà mỗi User đã mua cho sự kiện (để chặn giới hạn mua). |
| `reservations` | Phiên giữ chỗ tạm thời (Giữ inventory trong 15 phút). |
| `reservation_status_history` | Lịch sử thay đổi trạng thái của phiên giữ chỗ. |
| `reservation_items` | Chi tiết các vé (và ghế) đang được giữ trong phiên. |
| `orders` | Đơn hàng chính thức (được sinh ra khi tiến hành thanh toán). |
| `order_buyer_identities` | Thông tin định danh của người mua đơn hàng (nếu bắt buộc KYC). |
| `order_items` | Chi tiết từng chiếc vé trong đơn hàng. |
| `order_status_history` | Lịch sử chuyển đổi trạng thái của Đơn hàng. |
| `promotions` | Cấu hình chương trình Khuyến mãi/Mã giảm giá. |
| `promotion_codes` | Các mã Code chuỗi để khách nhập. |
| `promotion_ticket_classes` | Giới hạn Khuyến mãi chỉ được áp dụng cho Hạng vé nào. |
| `promotion_usage_counters` | Bộ đếm tổng số lượt dùng của cả chương trình Khuyến mãi. |
| `promotion_account_counters` | Bộ đếm lượt dùng khuyến mãi trên mỗi User. |
| `promotion_usages` | Lịch sử sử dụng khuyến mãi của một Đơn hàng. |
| `order_promotion_applications` | Record lưu Đơn hàng đã áp dụng Khuyến mãi nào. |
| `order_item_discount_allocations` | Chia tỉ lệ (Allocate) tiền giảm giá xuống từng vé cụ thể trong Đơn hàng. |
| `cancellation_requests` | Yêu cầu hủy/hoàn vé từ khách hàng. |
| `cancellation_request_items` | Chi tiết số tiền được hoàn lại cho từng vé. |
| `idempotency_keys` | Bảng chặn Request trùng lặp (Idempotency) từ thiết bị của User. |
| `outbox_events` | Bảng Outbox gửi Message Broker. |
| `inbox_events` | Bảng Inbox nhận Event từ service khác. |
| `audit_logs` | Bảng Audit log (nếu có). |
