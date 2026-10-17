# Thiết kế cơ sở dữ liệu Ticketing Service

> Tài liệu mô tả thiết kế cơ sở dữ liệu cho Ticketing Service, bao gồm vé điện tử trên PostgreSQL, nhật ký quét và check-in tại cổng, cùng bộ đếm check-in thời gian thực trên Redis.

---

## 1. Bảng/Collections tổng hợp

| Bảng/Collections | Trách nhiệm chính |
|---|---|
| `tickets` | Vé điện tử đã phát hành, khóa bảo mật QR và thông tin tra cứu thủ công |
| `checkin_scans` | Nhật ký mọi lượt quét QR và check-in thủ công, hỗ trợ đồng bộ offline |
| `checkin_count:{sessionId}` (Redis) | Bộ đếm tổng số vé đã check-in theo suất diễn |
| `checkin_gate_count:{sessionId}:{gateName}` (Redis) | Bộ đếm lưu lượng khách theo từng cổng |

---

## 2. Giải thích chi tiết các bảng / collection

**2.1. Bảng tickets**

Lưu vé điện tử đã phát hành cùng khóa bảo mật QR và thông tin khách hàng phục vụ tra cứu thủ công.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `order_id` | uuid | Có | Snapshot ID đơn hàng từ Booking Service |
| `order_item_id` | uuid | Có | Snapshot ID chi tiết vé |
| `event_id` | uuid | Có | Snapshot ID sự kiện |
| `session_id` | uuid | Có | Snapshot ID suất diễn |
| `ticket_class_name` | varchar(100) | Không | Snapshot tên hạng vé (VIP, GA...) lúc mua |
| `seat_label` | varchar(50) | Không | Snapshot số ghế (A1, B2...) lúc mua |
| `customer_name` | varchar(255) | Không | Họ tên người nhận vé |
| `customer_phone` | varchar(50) | Có | Số điện thoại người nhận vé, khóa tra cứu chính |
| `customer_email` | varchar(255) | Không | Email người nhận vé, khóa tra cứu phụ |
| `qr_secret_hash` | varchar(255) | Có | Mã hash bí mật để sinh và kiểm tra QR động, chống chụp màn hình và gian lận |
| `status` | varchar(50) | Có | `VALID`, `CANCELLATION_PENDING`, `CHECKED_IN`, `VOIDED` |
| `issued_at` | timestamptz | Không | Thời điểm phát hành, mặc định `NOW()` |
| `checked_in_at` | timestamptz | Không | Thời điểm check-in thành công đầu tiên |

**2.2. Bảng checkin_scans**

Ghi nhận mọi lượt quét QR và check-in thủ công, phục vụ truy vết và đồng bộ offline theo First-Scan-Wins.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `ticket_id` | uuid | Có | Khóa ngoại |
| `staff_account_id` | uuid | Có | Nhân viên thực hiện quét/check-in (lấy từ JWT) |
| `gate_name` | varchar(50) | Không | Cổng soát vé (Cổng A, Cổng B, Khán đài VIP...) |
| `method` | varchar(20) | Có | `QR_SCAN`, `MANUAL` |
| `scanned_at` | timestamptz | Có | Thời điểm quét thực tế tại thiết bị, dùng cho First-Scan-Wins |
| `result` | varchar(50) | Có | `ACCEPTED`, `ALREADY_CHECKED_IN`, `WRONG_SESSION`, `INVALID`... |
| `sync_batch_id` | varchar(100) | Không | Mã lô đồng bộ offline nếu gửi sau khi mất mạng |
| `created_at` | timestamptz | Không | Thời điểm ghi nhận, mặc định `NOW()` |

**2.3. Bộ đếm check-in trên Redis**

Lưu bộ đếm check-in thời gian thực trên Redis phục vụ dashboard của BTC.

| Key | Kiểu dữ liệu | TTL | Ý nghĩa |
|---|---|---|---|
| `checkin_count:{sessionId}` | Counter | Không | Tổng số vé đã check-in theo suất, tăng `INCR` mỗi lượt có `result = 'ACCEPTED'` |
| `checkin_gate_count:{sessionId}:{gateName}` | Counter | Không | Lưu lượng khách đi qua từng cổng soát vé |

---

## 3. Trạng thái & State Machine.

**3.1. Vé điện tử (tickets.status)**

Danh sách trạng thái: `VALID`, `CANCELLATION_PENDING`, `CHECKED_IN`, `VOIDED`.

Luồng chuyển trạng thái:
```mermaid
stateDiagram-v2
    [*] --> VALID: Phát hành vé sau ORDER_PAID

    VALID --> CHECKED_IN: Check-in thành công
    VALID --> CANCELLATION_PENDING: Booking chuẩn bị hủy order
    VALID --> VOIDED: BTC hủy sự kiện hoặc suất diễn
    CANCELLATION_PENDING --> VOIDED: Nhận ORDER_CANCELLED

    CHECKED_IN --> [*]
    VOIDED --> [*]
```

Thao tác chuẩn bị hủy theo `cancellation_id` phải idempotent và thất bại toàn bộ nếu có bất kỳ vé nào của order đã `CHECKED_IN`. Vé `CANCELLATION_PENDING` không được check-in; nếu refund chưa hoàn tất thì tiếp tục bị khóa trong khi Payment query hoặc retry và hệ thống phát cảnh báo kỹ thuật khi quá ngưỡng.
