# Thiết kế cơ sở dữ liệu Booking Service

> Tài liệu thiết kế CSDL cho Booking Service (PostgreSQL & Redis). Quản lý quy trình đặt vé, tồn kho linh hoạt, khóa ghế và áp dụng khuyến mãi.

---

## 1. Nguyên lý thiết kế

**1.1. High Concurrency & Lock ghế tạm thời**

Sử dụng Redis làm nguồn trạng thái chính cho quá trình giữ ghế tạm thời (`HELD`) và tồn kho tạm thời. Tránh lock liên tục vào PostgreSQL gây nghẽn cổ chai trong lúc người dùng chọn/bỏ chọn ghế. PostgreSQL vẫn là nguồn dữ liệu bền vững cho đơn hàng, vé đã bán (`SOLD`) và ràng buộc chống bán trùng ghế.

Không lưu mọi lượt chọn ghế ngắn hạn vào PostgreSQL. Chỉ tạo dữ liệu đơn hàng trong PostgreSQL khi người dùng đã xác nhận đặt vé hoặc chuyển sang bước thanh toán.

**1.2. Snapshot dữ liệu**

Để giữ tính toàn vẹn của hóa đơn/đơn hàng, khi tạo đơn hàng, Booking Service sẽ lấy thông tin tĩnh từ Catalog và Identity (Giá vé, Tên hạng vé, Tên sự kiện, BTC, tỷ lệ phí nền tảng đã khóa) và lưu snapshot thẳng vào `orders` và `order_items`. Bỏ hoàn toàn các bảng đồng bộ chéo `ref_events`, `ref_sessions` cồng kềnh.

**1.3. Tập trung nghiệp vụ bán hàng**

Chịu trách nhiệm toàn bộ logic về Khuyến mãi (Vouchers/Promotions), tính toán giá tiền và quản lý vòng đời đơn hàng. Khi đơn hàng thanh toán thành công (`PAID`), service bắn sự kiện `ORDER_PAID` sang Kafka để Ticketing Service phụ trách phát hành vé điện tử và Analytics Service dùng snapshot đơn hàng để quyết toán.

---

## 2. Quản lý Tồn kho & Giữ chỗ (Redis)

**2.1. Cấu trúc Inventory và Reservations (Redis Cache/Lock)**

Sử dụng Redis Lock, Hashes và TTL để xử lý giữ chỗ.
- **Seat Locks:** Key `seat_lock:{sessionId}:{seatId}` -> Chứa ID của phiên mua. Có TTL (ví dụ 15 phút).
- **GA Inventory:** Key `inventory_ga:{sessionId}:{ticketClassId}` -> Chứa bộ đếm số vé còn lại bằng Lua script để giảm (decr) atomic.
- **Reservations:** Key `reservation:{reservationId}` -> Lưu thông tin giỏ hàng đang giữ, user sở hữu và thời gian hết hạn.

**2.2. Phân tầng trạng thái ghế**

Trạng thái ghế được tổng hợp theo từng suất diễn (`sessionId`), không lưu trong Catalog Service.
- **AVAILABLE:** Không có lock trong Redis và chưa có vé hợp lệ trong PostgreSQL.
- **HELD:** Có `seat_lock:{sessionId}:{seatId}` còn TTL trong Redis.
- **PENDING_PAYMENT:** Đã tạo đơn hàng chờ thanh toán trong PostgreSQL và lock Redis vẫn còn hiệu lực.
- **SOLD:** Đã có `order_items` hợp lệ thuộc đơn hàng `PAID` trong PostgreSQL.
- **RELEASED/EXPIRED:** Lock hết TTL, đơn hàng hết hạn hoặc thanh toán thất bại.

Redis chỉ là nguồn trạng thái cho phần giữ chỗ tạm thời. Khi cần hiển thị sơ đồ ghế cho người dùng, Booking Service tổng hợp `HELD` từ Redis và `SOLD` từ PostgreSQL, sau đó frontend tự suy ra các ghế còn lại là `AVAILABLE`.

**2.3. Luồng giữ ghế và chốt ghế**

- Khi người dùng chọn ghế, Booking Service dùng thao tác atomic như `SET seat_lock:{sessionId}:{seatId} reservationId NX EX 900`. Nếu key đã tồn tại thì ghế đang bị giữ bởi phiên khác.
- Khi người dùng bỏ chọn ghế hoặc hết hạn giữ chỗ, Booking Service xóa lock hoặc để TTL tự hết hạn.
- Khi người dùng xác nhận đặt vé/chuyển sang thanh toán, Booking Service tạo `orders` trạng thái `PENDING_PAYMENT` và `order_items` tương ứng trong PostgreSQL, nhưng lock Redis vẫn giữ quyền ưu tiên cho đơn hàng đó.
- Khi thanh toán thành công, Booking Service cập nhật `orders.status = PAID`, `order_items.status = VALID`; từ thời điểm này ghế được xem là `SOLD` theo PostgreSQL.
- Khi thanh toán thất bại, đơn hàng hết hạn hoặc bị hủy, Booking Service cập nhật trạng thái đơn hàng và giải phóng lock Redis nếu lock vẫn thuộc đơn hàng/reservation đó.

**2.4. Nguyên tắc chống bán trùng**

Redis xử lý cạnh tranh ở bước giữ ghế tạm thời. PostgreSQL xử lý cạnh tranh lần cuối ở bước chốt vé đã bán. Vì vậy dữ liệu ghế đã bán phải có ràng buộc unique theo `sessionId` và `seatId`, tránh trường hợp Redis mất dữ liệu, hết TTL sai thời điểm hoặc có callback thanh toán đến đồng thời.

---

## 3. Hệ thống Đơn hàng (PostgreSQL)

**3.1. Bảng orders (Đơn hàng chính thức)**

Lưu trữ thông tin đơn hàng và tổng tiền.
```sql
CREATE TABLE orders (
  id uuid PRIMARY KEY,
  buyer_account_id uuid NOT NULL,
  event_id uuid NOT NULL, -- Snapshot Reference ID
  org_id uuid NOT NULL, -- Snapshot Reference ID BTC sở hữu sự kiện
  session_id uuid NOT NULL, -- Snapshot Reference ID
  status varchar(50) NOT NULL, -- DRAFT, PENDING_PAYMENT, PAID, CANCELLED, REFUNDED
  contact_name varchar(255),
  contact_email varchar(255),
  contact_phone varchar(50),
  subtotal_amount bigint NOT NULL,
  discount_amount bigint DEFAULT 0,
  platform_discount_amount bigint DEFAULT 0,
  organizer_discount_amount bigint DEFAULT 0,
  payable_amount bigint NOT NULL,
  created_at timestamptz DEFAULT NOW(),
  paid_at timestamptz,
  expires_at timestamptz
);
```

**3.2. Bảng order_items (Chi tiết vé)**

Lưu trữ từng chiếc vé kèm snapshot giá gốc và ghế ngồi.
```sql
CREATE TABLE order_items (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES orders(id),
  session_id uuid NOT NULL, -- Snapshot Reference ID, dùng để chống bán trùng ghế theo suất diễn
  ticket_class_id uuid NOT NULL, -- Snapshot Reference ID
  ticket_class_name varchar(255), -- Snapshot Tên Hạng vé lúc mua
  session_seat_id varchar(100), -- ID của ghế trên Template (Nếu là vé NUMBERED)
  seat_label varchar(50), -- Snapshot Tên ghế lúc mua
  quantity int NOT NULL DEFAULT 1,
  list_price bigint NOT NULL, -- Giá niêm yết (Gốc) lúc khách hàng đặt mua
  sale_price bigint NOT NULL, -- Giá bán hiện hành trước voucher, ví dụ sau Early Bird
  discount_allocated bigint DEFAULT 0,
  paid_price bigint NOT NULL,
  platform_fee_rate_bp int NOT NULL, -- Snapshot tỷ lệ phí nền tảng đã khóa của sự kiện
  platform_fee_amount bigint NOT NULL DEFAULT 0, -- Phí nền tảng dự kiến trên vé này
  status varchar(50) -- VALID, REFUNDED, CANCELLED
);
```

```sql
CREATE UNIQUE INDEX ux_order_items_valid_numbered_seat
ON order_items (session_id, session_seat_id)
WHERE session_seat_id IS NOT NULL AND status = 'VALID';
```

> `paid_price` là số tiền thực trả phân bổ cho vé sau khi trừ discount. Khi BTC sửa giá vé sau khi đã có người mua, các bản ghi `order_items` cũ không thay đổi.

> Với vé GA, không dùng `session_seat_id`; việc chống bán vượt số lượng dựa trên bộ đếm Redis khi giữ vé và tổng số vé hợp lệ trong PostgreSQL khi kiểm tra/phục hồi.

---

## 4. Quản lý Khuyến mãi (Promotions)

**4.1. Bảng vouchers (Cấu hình Mã giảm giá)**

Chuyển từ Catalog sang Booking Service.
```sql
CREATE TABLE vouchers (
  id uuid PRIMARY KEY,
  event_id uuid, -- NULL nếu áp dụng toàn hệ thống
  code varchar(50) UNIQUE NOT NULL,
  sponsor_type varchar(50) NOT NULL, -- ORGANIZER, PLATFORM
  discount_type varchar(50) NOT NULL, -- PERCENTAGE, FIXED_AMOUNT
  discount_value bigint NOT NULL,
  max_usage int,
  used_count int DEFAULT 0,
  valid_from timestamptz,
  valid_until timestamptz,
  is_active boolean DEFAULT true
);
```

**4.2. Bảng voucher_usages (Lịch sử sử dụng)**

Lưu vết đơn hàng nào đã dùng voucher nào.
```sql
CREATE TABLE voucher_usages (
  id uuid PRIMARY KEY,
  voucher_id uuid NOT NULL REFERENCES vouchers(id),
  account_id uuid NOT NULL,
  order_id uuid NOT NULL REFERENCES orders(id),
  discount_amount bigint NOT NULL,
  sponsor_type varchar(50) NOT NULL, -- Snapshot từ vouchers để phục vụ hoàn tiền và quyết toán
  used_at timestamptz DEFAULT NOW()
);
```

> Voucher do BTC tài trợ làm giảm doanh thu của BTC và phí nền tảng được tính trên số tiền thực thu sau giảm. Voucher do nền tảng tài trợ không làm giảm doanh thu gốc của BTC; Analytics ghi nhận phần này như khoản bù ngân sách marketing của Tickeasy khi quyết toán.


