# Thiết kế cơ sở dữ liệu Analytics Service

> Tài liệu mô tả thiết kế cơ sở dữ liệu PostgreSQL cho Analytics Service, bao gồm quyết toán doanh thu, giải ngân và công nợ của ban tổ chức, chống xử lý trùng event Kafka và các bảng Read-Model phục vụ dashboard.

---

## 1. Bảng/Collections tổng hợp

| Bảng/Collections | Trách nhiệm chính |
|---|---|
| `settlements` | Phiên quyết toán tài chính cho từng sự kiện sau khi kết thúc |
| `settlement_lines` | Bảng kê chi tiết các khoản mục cấu thành số tiền quyết toán |
| `settlement_payouts` | Lịch sử chuyển khoản giải ngân cho BTC |
| `organizer_debts` | Công nợ BTC phải bồi hoàn cho Tickeasy |
| `organizer_debt_payments` | Ghi nhận các lần BTC thanh toán công nợ |
| `inbox_events` | Đánh dấu event Kafka đã xử lý để chống cộng dồn trùng |
| `event_sales_daily` | Read-Model doanh thu và vé bán theo ngày, theo hạng vé |
| `session_checkin_stats` | Read-Model tỷ lệ check-in theo suất diễn |
| `platform_daily_stats` | Read-Model chỉ số kinh doanh toàn sàn theo ngày |

---

## 2. Giải thích chi tiết các bảng / collection

**2.1. Bảng settlements**

Lưu phiên quyết toán tài chính của từng sự kiện sau khi kết thúc.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `event_id` | uuid | Có | Snapshot ID sự kiện, duy nhất |
| `org_id` | uuid | Có | Snapshot ID BTC nhận thanh toán |
| `status` | varchar(50) | Có | `CALCULATED`, `ON_HOLD`, `APPROVED`, `PARTIALLY_PAID`, `PAID`, `CANCELLED` |
| `currency` | varchar(10) | Không | Đơn vị tiền tệ, mặc định `VND` |
| `gross_amount` | bigint | Có | Tổng doanh thu gộp bán vé (P), mặc định 0 |
| `discount_amount` | bigint | Có | Tổng tiền giảm giá phân bổ trên vé, mặc định 0 |
| `platform_subsidy_amount` | bigint | Có | Khoản nền tảng tài trợ/bù ngân sách marketing, mặc định 0 |
| `platform_fee_amount` | bigint | Có | Tổng phí nền tảng Tickeasy thu (P * Rpf), mặc định 0 |
| `gateway_fee_amount` | bigint | Có | Tổng phí cổng thanh toán do provider thu/giả lập, mặc định 0 |
| `refunded_amount` | bigint | Có | Tổng tiền đã hoàn trả cho người mua, mặc định 0 |
| `org_net_amount` | bigint | Có | Doanh thu ròng BTC được nhận, mặc định 0 |
| `debt_amount` | bigint | Có | Khoản BTC phải bồi hoàn cho Tickeasy nếu có, mặc định 0 |
| `calculated_at` | timestamptz | Không | Thời điểm hệ thống tự động lập báo cáo (mốc D+3), mặc định `NOW()` |
| `finalized_at` | timestamptz | Không | Thời điểm admin duyệt chốt số liệu |
| `payout_due_at` | timestamptz | Không | Hạn chót giải ngân theo thỏa thuận (chậm nhất D+15) |
| `on_hold_reason` | varchar(255) | Không | Lý do tạm hoãn quyết toán (khiếu nại, tranh chấp) |
| `note` | text | Không | Ghi chú của kế toán |
| `created_at` | timestamptz | Không | Thời điểm tạo, mặc định `NOW()` |

**2.2. Bảng settlement_lines**

Lưu các khoản mục chi tiết cấu thành số tiền quyết toán, phục vụ xuất biên bản cho BTC.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `settlement_id` | uuid | Có | Khóa ngoại |
| `item_type` | varchar(50) | Có | `TICKET_SALE`, `ORGANIZER_FUNDED_DISCOUNT`, `PLATFORM_FUNDED_DISCOUNT`, `PLATFORM_MARKETING_SUBSIDY`, `PLATFORM_FEE`, `GATEWAY_PAYMENT_FEE`, `GATEWAY_REFUND_FEE`, `REFUND_TO_BUYER`, `EVENT_CANCEL_DEBT`, `ADJUSTMENT` |
| `ticket_class_id` | uuid | Không | Snapshot ID hạng vé |
| `ticket_class_name` | varchar(100) | Không | Tên hạng vé (nếu là dòng doanh thu vé) |
| `quantity` | int | Không | Số lượng vé tương ứng, mặc định 0 |
| `unit_price` | bigint | Không | Đơn giá vé tương ứng, mặc định 0 |
| `amount` | bigint | Có | Tổng số tiền: số dương cho khoản nhận, số âm cho khoản khấu trừ |
| `currency` | varchar(10) | Không | Đơn vị tiền tệ, mặc định `VND` |
| `description` | varchar(255) | Không | Diễn giải chi tiết dòng mục trên biên bản |

**2.3. Bảng settlement_payouts**

Lưu từng lần chuyển khoản giải ngân cho BTC ngoài hệ thống.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `settlement_id` | uuid | Có | Khóa ngoại |
| `amount` | bigint | Có | Số tiền chuyển khoản |
| `currency` | varchar(10) | Không | Đơn vị tiền tệ, mặc định `VND` |
| `bank_code` | varchar(50) | Không | Mã ngân hàng nhận |
| `bank_account_no_enc` | varchar(255) | Không | Số tài khoản nhận (đã mã hóa) |
| `bank_account_holder` | varchar(255) | Không | Tên chủ tài khoản nhận |
| `bank_trans_ref` | varchar(100) | Có | Mã tham chiếu giao dịch ngân hàng, duy nhất |
| `proof_file_key` | varchar(255) | Không | Object key chứng từ chuyển khoản |
| `paid_at` | timestamptz | Có | Thời điểm chuyển khoản |
| `recorded_by` | uuid | Có | Người ghi nhận |
| `recorded_at` | timestamptz | Không | Thời điểm ghi nhận, mặc định `NOW()` |
| `note` | text | Không | Ghi chú |

**2.4. Bảng organizer_debts**

Lưu khoản công nợ BTC phải bồi hoàn cho Tickeasy.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `settlement_id` | uuid | Không | Khóa ngoại |
| `org_id` | uuid | Có | Snapshot ID BTC |
| `event_id` | uuid | Có | Snapshot ID sự kiện |
| `amount` | bigint | Có | Số tiền công nợ |
| `currency` | varchar(10) | Không | Đơn vị tiền tệ, mặc định `VND` |
| `reason` | varchar(100) | Có | `EVENT_CANCELLED_GATEWAY_FEE_COMPENSATION`, `ADJUSTMENT` |
| `status` | varchar(50) | Có | `UNPAID`, `PARTIALLY_PAID`, `PAID`, `CANCELLED` |
| `created_at` | timestamptz | Không | Thời điểm tạo, mặc định `NOW()` |
| `settled_at` | timestamptz | Không | Thời điểm tất toán |
| `note` | text | Không | Ghi chú |

**2.5. Bảng organizer_debt_payments**

Lưu từng lần BTC thanh toán lại công nợ cho Tickeasy.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `debt_id` | uuid | Có | Khóa ngoại |
| `amount` | bigint | Có | Số tiền thanh toán |
| `currency` | varchar(10) | Không | Đơn vị tiền tệ, mặc định `VND` |
| `bank_trans_ref` | varchar(100) | Không | Mã tham chiếu giao dịch ngân hàng |
| `paid_at` | timestamptz | Có | Thời điểm thanh toán |
| `recorded_by` | uuid | Có | Người ghi nhận |
| `recorded_at` | timestamptz | Không | Thời điểm ghi nhận, mặc định `NOW()` |
| `note` | text | Không | Ghi chú |

**2.6. Bảng inbox_events**

Đánh dấu event Kafka đã xử lý để chống cộng dồn trùng số liệu.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `consumer` | varchar(100) | Có | Khóa chính, tên consumer xử lý event |
| `event_id` | uuid | Có | Khóa chính, ID event Kafka |
| `event_type` | varchar(100) | Có | Loại event |
| `received_at` | timestamptz | Không | Thời điểm nhận, mặc định `NOW()` |
| `processed_at` | timestamptz | Không | Thời điểm xử lý xong |

**2.7. Bảng event_sales_daily**

Read-Model tổng hợp vé bán, vé hoàn và doanh thu theo ngày của từng hạng vé (FR37).

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `event_id` | uuid | Có | Khóa chính, snapshot ID sự kiện |
| `ticket_class_id` | uuid | Có | Khóa chính, snapshot ID hạng vé |
| `sales_date` | date | Có | Khóa chính, ngày ghi nhận số liệu |
| `ticket_class_name` | varchar(100) | Không | Tên hạng vé để hiển thị trực tiếp |
| `tickets_sold` | int | Không | Số vé bán thành công trong ngày, mặc định 0 |
| `tickets_refunded` | int | Không | Số vé hoàn hủy trong ngày, mặc định 0 |
| `gross_amount` | bigint | Không | Doanh thu gộp trong ngày, mặc định 0 |
| `refunded_amount` | bigint | Không | Số tiền hoàn trong ngày, mặc định 0 |
| `net_amount` | bigint | Không | Doanh thu thực tế trong ngày (gross - refund), mặc định 0 |
| `currency` | varchar(10) | Không | Đơn vị tiền tệ, mặc định `VND` |
| `updated_at` | timestamptz | Không | Thời điểm cập nhật, mặc định `NOW()` |

**2.8. Bảng session_checkin_stats**

Read-Model tổng số vé phát hành và số vé check-in theo suất diễn (FR37).

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `session_id` | uuid | Có | Khóa chính, snapshot ID suất diễn |
| `event_id` | uuid | Có | Snapshot ID sự kiện |
| `total_tickets` | int | Không | Tổng số vé đã phát hành của suất, mặc định 0 |
| `checked_in_tickets` | int | Không | Số vé đã check-in thành công, mặc định 0 |
| `updated_at` | timestamptz | Không | Thời điểm cập nhật, mặc định `NOW()` |

**2.9. Bảng platform_daily_stats**

Read-Model chỉ số kinh doanh toàn sàn theo ngày cho Admin Dashboard (FR06).

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `report_date` | date | Có | Khóa chính, ngày thống kê |
| `gmv` | bigint | Không | Tổng giá trị giao dịch toàn sàn (Gross Merchandise Volume), mặc định 0 |
| `total_orders` | int | Không | Tổng số đơn thanh toán thành công, mặc định 0 |
| `tickets_sold` | int | Không | Tổng số vé bán thành công, mặc định 0 |
| `tickets_refunded` | int | Không | Tổng số vé bị hoàn trả, mặc định 0 |
| `platform_fee_revenue` | bigint | Không | Tổng doanh thu phí nền tảng, mặc định 0 |
| `new_organizers_count` | int | Không | Số BTC mới tham gia sàn, mặc định 0 |
| `new_events_count` | int | Không | Số sự kiện mới được tạo, mặc định 0 |
| `updated_at` | timestamptz | Không | Thời điểm cập nhật, mặc định `NOW()` |

---

## 3. Trạng thái & State Machine.

**3.1. Phiên quyết toán (settlements.status)**

Danh sách trạng thái: `CALCULATED`, `ON_HOLD`, `APPROVED`, `PARTIALLY_PAID`, `PAID`, `CANCELLED`

Luồng chuyển trạng thái:
```mermaid
stateDiagram-v2
    [*] --> CALCULATED: Tự động lập quyết toán tại D+3

    CALCULATED --> APPROVED: Admin duyệt chốt số liệu
    CALCULATED --> ON_HOLD: Có khiếu nại, tranh chấp hoặc cần kiểm tra
    ON_HOLD --> APPROVED: Đã xử lý xong lý do tạm hoãn

    APPROVED --> PARTIALLY_PAID: Đã chi một phần
    APPROVED --> PAID: Đã chi đủ
    PARTIALLY_PAID --> PAID: Đã chi đủ

    PAID --> [*]
```

**3.2. Công nợ ban tổ chức (organizer_debts.status)**

Danh sách trạng thái: `UNPAID`, `PARTIALLY_PAID`, `PAID`, `CANCELLED`

Luồng chuyển trạng thái:
```mermaid
stateDiagram-v2
    [*] --> UNPAID: Phát sinh công nợ

    UNPAID --> PARTIALLY_PAID: BTC trả một phần
    UNPAID --> PAID: BTC trả đủ
    PARTIALLY_PAID --> PAID: BTC trả đủ

    PAID --> [*]
```
