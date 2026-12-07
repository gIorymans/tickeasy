# Thiết kế cơ sở dữ liệu Analytics Service

> Tài liệu mô tả thiết kế cơ sở dữ liệu PostgreSQL cho Analytics Service, bao gồm quyết toán doanh thu, giải ngân và công nợ của ban tổ chức, chống xử lý trùng event Kafka và các bảng Read-Model phục vụ dashboard.

---

## 1. Bảng/Collections tổng hợp

| Bảng/Collections | Trách nhiệm chính |
|---|---|
| `settlement_financial_facts` | Lưu snapshot tài chính đã xác nhận từ event kết quả cấp order trước khi lập settlement |
| `settlements` | Phiên quyết toán tài chính cho từng sự kiện sau khi kết thúc |
| `settlement_lines` | Bảng kê chi tiết các khoản mục cấu thành số tiền quyết toán |
| `settlement_payouts` | Lịch sử chuyển khoản giải ngân cho BTC |
| `settlement_holds` | Từng nguyên nhân giữ settlement ở `ON_HOLD` |
| `settlement_approval_revocations` | Lịch sử approval bị thu hồi trước khi giải ngân |
| `organizer_debts` | Phần nghĩa vụ BTC còn thiếu sau khi đã bù trừ trong settlement cùng sự kiện |
| `organizer_debt_payments` | Ghi nhận các lần BTC thanh toán công nợ |
| `inbox_events` | Đánh dấu event Kafka đã xử lý để chống cộng dồn trùng |
| `event_sales_daily` | Read-Model doanh thu và vé bán theo ngày, theo hạng vé |
| `session_checkin_stats` | Read-Model tỷ lệ check-in theo suất diễn |
| `platform_daily_stats` | Read-Model chỉ số kinh doanh toàn sàn theo ngày |
| `system_parameters` | Tham số hệ thống nhóm quyết toán (`settlement`) do admin cấu hình |
| `system_parameter_changes` | Nhật ký append-only lịch sử thay đổi tham số quyết toán |

---

## 2. Giải thích chi tiết các bảng / collection

**2.1. Bảng settlement_financial_facts**

Lưu dữ kiện tài chính đã xác nhận mà Analytics Service consume từ Kafka. Mỗi bản ghi tương ứng với một nghiệp vụ tài chính của một order; bảng này là nguồn để lập settlement mà không cần gọi lại Booking Service hoặc Payment Service. Bản ghi không được sửa hoặc xóa sau khi tạo.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `source_event_id` | uuid | Có | ID event Kafka nguồn, duy nhất để chống ghi trùng |
| `fact_type` | varchar(50) | Có | `ORDER_PAID`, `ORDER_CANCELLED`, `ORGANIZER_REFUND_COMPLETED`, `SYSTEM_REFUND_COMPLETED` |
| `event_id` | uuid | Có | Snapshot ID sự kiện |
| `org_id` | uuid | Có | Snapshot ID BTC |
| `session_id` | uuid | Có | Snapshot ID suất diễn |
| `session_name` | varchar(255) | Có | Snapshot tên suất diễn |
| `session_start_at` | timestamptz | Có | Snapshot thời gian bắt đầu suất diễn |
| `order_id` | uuid | Có | Snapshot ID order |
| `voucher_id` | uuid | Không | Snapshot voucher đã áp dụng, dùng thống kê số lượt và giá trị tài trợ theo campaign |
| `payment_transaction_id` | uuid | Không | Snapshot ID giao dịch thanh toán, có với `ORDER_PAID` |
| `refund_ids` | uuid[] | Không | Danh sách refund `SUCCESS` cấu thành tổng tiền đã hoàn của fact |
| `order_cancellation_id` | uuid | Không | Snapshot ID cancellation, có với `ORDER_CANCELLED` |
| `refund_request_id` | uuid | Không | Snapshot ID yêu cầu refund của BTC |
| `refund_batch_id` | uuid | Không | Snapshot ID batch refund |
| `gross_amount` | bigint | Có | Giá trị vé trước giảm giá của fact, mặc định 0 |
| `organizer_discount_amount` | bigint | Có | Giảm giá do BTC tài trợ, mặc định 0 |
| `platform_discount_amount` | bigint | Có | Giảm giá do nền tảng tài trợ, mặc định 0 |
| `payable_amount` | bigint | Có | Số tiền người mua thực trả, mặc định 0 |
| `platform_subsidy_amount` | bigint | Có | Trợ giá nền tảng dự kiến trên `ORDER_PAID`; chỉ được cộng nếu order không bị hủy |
| `platform_fee_amount` | bigint | Có | Phí nền tảng đã snapshot, mặc định 0 |
| `gateway_payment_fee_amount` | bigint | Có | Phí thanh toán tính từ tỷ lệ snapshot, mặc định 0 |
| `refunded_amount` | bigint | Có | Tổng tiền đã hoàn thành công cho người mua tại thời điểm fact được chốt, mặc định 0 |
| `retained_amount` | bigint | Có | Phần `payable_amount` giữ lại khi người mua hủy order, mặc định 0 |
| `gateway_refund_fee_amount` | bigint | Có | Phí refund tính từ tỷ lệ snapshot, mặc định 0 |
| `organizer_liability_amount` | bigint | Có | Nghĩa vụ phí BTC phát sinh từ fact trước khi bù trừ settlement, mặc định 0 |
| `refund_reason_type` | varchar(100) | Không | Nguyên nhân refund, dùng xác định bên chịu phí |
| `cancellation_reason_type` | varchar(100) | Không | Nguyên nhân order bị hủy, dùng phân biệt người mua và BTC |
| `fee_config_version` | varchar(50) | Có | Phiên bản cấu hình phí đã dùng để tính các khoản phí |
| `currency` | varchar(10) | Có | Mã ISO 4217, mặc định `VND` |
| `occurred_at` | timestamptz | Có | Thời điểm nghiệp vụ tài chính được xác nhận |
| `created_at` | timestamptz | Có | Thời điểm Analytics ghi fact, mặc định `NOW()` |

`ORDER_PAID` ghi doanh thu, voucher, giảm giá, trợ giá dự kiến, phí nền tảng và phí thanh toán. `ORDER_CANCELLED` ghi kết quả người mua hủy order, kể cả trường hợp refund bằng 0. `ORGANIZER_REFUND_COMPLETED` ghi kết quả cuối do Booking xác nhận sau khi tổng refund thành công bằng `payable_amount`; fact chứa tổng phí của mọi refund thành công trên order, kể cả refund buyer cancellation trước đó. `SYSTEM_REFUND_COMPLETED` dùng cho refund do lỗi hệ thống. Analytics không ghi trực tiếp `REFUND_SUCCEEDED` từ Payment khi Booking còn phải chốt kết quả nghiệp vụ cấp order.

`voucher_id` cùng `organizer_discount_amount`, `platform_discount_amount` và kết quả cancellation cho phép Analytics thống kê số tiền giảm đã áp dụng, trợ giá nền tảng đủ điều kiện và trợ giá không được xác lập do order bị hủy mà không cần sao chép thêm sponsor vào order.

Các cột tiền trong fact lưu giá trị không âm. Analytics nhóm facts theo `order_id` trước khi cộng lên `event_id`: order không hủy được cộng trợ giá nền tảng; order chỉ do người mua hủy dùng `retained_amount` để bù phí và chỉ ghi nghĩa vụ nếu phí vượt phần giữ lại; order có `ORGANIZER_REFUND_COMPLETED` luôn có doanh thu BTC bằng 0 và fact này thay thế cách phân loại từ `ORDER_CANCELLED` trước đó. Các fact cũ không bị sửa hoặc xóa. `organizer_liability_amount` là nghĩa vụ phí phát sinh, chưa phải công nợ phải thu chính thức.

Khi đủ điều kiện lập quyết toán, Analytics tổng hợp các cột tiền theo `event_id`, tạo `settlements` và `settlement_lines`, sau đó đặt settlement ở `CALCULATED`. Nếu settlement chưa tồn tại trong lúc refund chạy, Catalog Service giữ trạng thái yêu cầu refund để chặn lập quyết toán và giải ngân; Analytics không tạo sớm settlement chỉ để chứa dữ liệu tạm.

**2.2. Bảng settlements**

Lưu phiên quyết toán tài chính của từng sự kiện sau khi kết thúc.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `event_id` | uuid | Có | Snapshot ID sự kiện, duy nhất |
| `org_id` | uuid | Có | Snapshot ID BTC nhận thanh toán |
| `settlement_number` | varchar(32) | Có | Mã quyết toán dạng `STL-YYYYMM-NNNN` (sinh từ `settlement_number_seq`, duy nhất) |
| `event_name_vi` | varchar(500) | Không | Snapshot tên sự kiện tiếng Việt tại thời điểm lập quyết toán |
| `event_name_en` | varchar(500) | Không | Snapshot tên sự kiện tiếng Anh tại thời điểm lập quyết toán |
| `organizer_name` | varchar(255) | Không | Snapshot tên BTC tại thời điểm lập quyết toán |
| `status` | varchar(50) | Có | `CALCULATED`, `ON_HOLD`, `APPROVED`, `PARTIALLY_PAID`, `PAID`, `CANCELLED` |
| `currency` | varchar(10) | Không | Đơn vị tiền tệ, mặc định `VND` |
| `gross_amount` | bigint | Có | Tổng doanh thu gộp bán vé (P), mặc định 0 |
| `discount_amount` | bigint | Có | Tổng tiền giảm giá phân bổ trên vé, mặc định 0 |
| `organizer_discount_amount` | bigint | Có | Tổng giảm giá do BTC tài trợ, mặc định 0 |
| `platform_discount_amount` | bigint | Có | Tổng giảm giá do nền tảng tài trợ, mặc định 0 |
| `platform_subsidy_amount` | bigint | Có | Tổng trợ giá marketing đủ điều kiện của các order không bị hủy, mặc định 0 |
| `platform_fee_amount` | bigint | Có | Tổng phí nền tảng Tickeasy thu (P * Rpf), mặc định 0 |
| `gateway_fee_amount` | bigint | Có | Tổng phí thanh toán và refund tính từ tỷ lệ snapshot, mặc định 0 |
| `refunded_amount` | bigint | Có | Tổng tiền đã hoàn trả cho người mua, mặc định 0 |
| `organizer_receivable_amount` | bigint | Có | Số tiền BTC được nhận trước khi bù nghĩa vụ do hủy suất hoặc sự kiện, mặc định 0 |
| `organizer_liability_amount` | bigint | Có | Tổng nghĩa vụ phí của BTC trước khi bù trừ, mặc định 0 |
| `org_net_amount` | bigint | Có | Số tiền giải ngân cho BTC sau khi bù nghĩa vụ cùng sự kiện, không âm, mặc định 0 |
| `debt_amount` | bigint | Có | Phần nghĩa vụ còn thiếu sau bù trừ cùng sự kiện, không âm, mặc định 0 |
| `calculated_at` | timestamptz | Không | Thời điểm hệ thống tự động lập báo cáo (mốc D+3), mặc định `NOW()` |
| `finalized_at` | timestamptz | Không | Thời điểm admin duyệt chốt số liệu; về null khi approval bị thu hồi |
| `approved_by` | uuid | Không | Admin duyệt approval đang có hiệu lực; về null khi approval bị thu hồi |
| `last_session_ends_at` | timestamptz | Không | Mốc D: thời điểm kết thúc suất diễn cuối cùng không bị hủy; null khi mọi suất bị hủy |
| `payout_due_at` | timestamptz | Không | Hạn chót giải ngân theo thỏa thuận (chậm nhất D+15) |
| `on_hold_reason` | varchar(255) | Không | Lý do tạm hoãn quyết toán (khiếu nại, tranh chấp) |
| `note` | text | Không | Ghi chú của kế toán |
| `created_at` | timestamptz | Không | Thời điểm tạo, mặc định `NOW()` |

**2.3. Bảng settlement_lines**

Lưu các khoản mục chi tiết cấu thành số tiền quyết toán, phục vụ xuất biên bản cho BTC.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `settlement_id` | uuid | Có | Khóa ngoại |
| `item_type` | varchar(50) | Có | `TICKET_SALE`, `ORGANIZER_FUNDED_DISCOUNT`, `PLATFORM_FUNDED_DISCOUNT`, `PLATFORM_MARKETING_SUBSIDY`, `BUYER_CANCELLATION_RETENTION`, `PLATFORM_FEE`, `GATEWAY_PAYMENT_FEE`, `GATEWAY_REFUND_FEE`, `REFUND_TO_BUYER`, `ORGANIZER_CANCELLATION_LIABILITY` |
| `session_id` | uuid | Không | Snapshot ID suất diễn nếu dòng chỉ thuộc một suất |
| `session_name` | varchar(255) | Không | Snapshot tên suất diễn để hiển thị báo cáo |
| `session_start_at` | timestamptz | Không | Snapshot thời gian bắt đầu suất diễn |
| `ticket_class_id` | uuid | Không | Snapshot ID hạng vé |
| `ticket_class_name` | varchar(100) | Không | Tên hạng vé (nếu là dòng doanh thu vé) |
| `quantity` | int | Không | Số lượng vé tương ứng, mặc định 0 |
| `unit_price` | bigint | Không | Đơn giá vé tương ứng, mặc định 0 |
| `amount` | bigint | Có | Tổng số tiền: số dương cho khoản nhận, số âm cho khoản khấu trừ |
| `currency` | varchar(10) | Không | Đơn vị tiền tệ, mặc định `VND` |
| `description` | varchar(255) | Không | Diễn giải chi tiết dòng mục trên biên bản |

**2.4. Bảng settlement_payouts**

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

**2.5. Bảng organizer_debts**

Lưu khoản công nợ BTC phải bồi hoàn cho Tickeasy.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `settlement_id` | uuid | Có | Khóa ngoại duy nhất; mỗi settlement có tối đa một debt còn lại |
| `org_id` | uuid | Có | Snapshot ID BTC |
| `event_id` | uuid | Có | Snapshot ID sự kiện |
| `amount` | bigint | Có | Phần số dư âm còn lại sau khi settlement đã bù trừ doanh thu và nghĩa vụ phí |
| `currency` | varchar(10) | Không | Đơn vị tiền tệ, mặc định `VND` |
| `reason` | varchar(100) | Có | `EVENT_CANCELLED_GATEWAY_FEE_COMPENSATION`, `BUYER_CANCELLATION_FEE_SHORTFALL` |
| `status` | varchar(50) | Có | `UNPAID`, `PAID` |
| `created_at` | timestamptz | Không | Thời điểm tạo, mặc định `NOW()` |
| `settled_at` | timestamptz | Không | Thời điểm tất toán |
| `note` | text | Không | Ghi chú |

Debt chỉ được tạo sau settlement và chỉ khi `settlements.debt_amount` lớn hơn 0. Các `refund_request_id` và `refund_batch_id` nguồn được truy vết qua `settlement_financial_facts`.

**2.6. Bảng organizer_debt_payments**

Lưu từng lần BTC thanh toán lại công nợ cho Tickeasy.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `debt_id` | uuid | Có | Khóa ngoại |
| `amount` | bigint | Có | Số tiền thanh toán |
| `currency` | varchar(10) | Không | Đơn vị tiền tệ, mặc định `VND` |
| `bank_trans_ref` | varchar(100) | Có | Mã tham chiếu giao dịch ngân hàng, duy nhất |
| `proof_file_key` | varchar(255) | Có | Object key chứng từ BTC tải lên |
| `paid_at` | timestamptz | Có | Thời điểm thanh toán |
| `status` | varchar(50) | Có | `PENDING_VERIFICATION`, `VERIFIED`, `REJECTED` |
| `submitted_by` | uuid | Có | Tài khoản BTC gửi thông tin thanh toán |
| `verified_by` | uuid | Không | Kế toán hoặc admin tài chính xác minh |
| `verified_at` | timestamptz | Không | Thời điểm xác minh thành công |
| `rejected_reason` | varchar(255) | Không | Lý do từ chối nếu thông tin không khớp |
| `recorded_at` | timestamptz | Không | Thời điểm ghi nhận, mặc định `NOW()` |
| `note` | text | Không | Ghi chú |

**2.7. Bảng inbox_events**

Đánh dấu event Kafka đã xử lý để chống cộng dồn trùng số liệu.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `consumer` | varchar(100) | Có | Khóa chính, tên consumer xử lý event |
| `event_id` | uuid | Có | Khóa chính, ID event Kafka |
| `event_type` | varchar(100) | Có | Loại event |
| `received_at` | timestamptz | Không | Thời điểm nhận, mặc định `NOW()` |
| `processed_at` | timestamptz | Không | Thời điểm xử lý xong |

**2.8. Bảng event_sales_daily**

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

**2.9. Bảng session_checkin_stats**

Read-Model tổng số vé phát hành và số vé check-in theo suất diễn (FR37).

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `session_id` | uuid | Có | Khóa chính, snapshot ID suất diễn |
| `event_id` | uuid | Có | Snapshot ID sự kiện |
| `total_tickets` | int | Không | Tổng số vé đã phát hành của suất, mặc định 0 |
| `checked_in_tickets` | int | Không | Số vé đã check-in thành công, mặc định 0 |
| `updated_at` | timestamptz | Không | Thời điểm cập nhật, mặc định `NOW()` |

**2.10. Bảng platform_daily_stats**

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

**2.11. Bảng settlement_holds**

Mỗi bản ghi là một nguyên nhân giữ settlement. Settlement ở `ON_HOLD` khi còn ít nhất một hold `ACTIVE`; release một hold không ảnh hưởng các hold khác.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `settlement_id` | uuid | Có | Khóa ngoại |
| `reason_type` | varchar(50) | Có | `REFUND_REQUEST` |
| `reference_id` | uuid | Có | ID nguồn của nguyên nhân, với `REFUND_REQUEST` là `refund_request_id` |
| `status` | varchar(20) | Có | `ACTIVE`, `RELEASED` |
| `created_at` | timestamptz | Có | Thời điểm tạo hold |
| `released_at` | timestamptz | Không | Thời điểm release |

Cặp `reason_type`, `reference_id` là duy nhất để tạo và release hold idempotent. Index `(settlement_id, status)` phục vụ kiểm tra còn hold `ACTIVE`.

**2.12. Bảng settlement_approval_revocations**

Dấu vết bất biến của approval bị thu hồi khi phát sinh yêu cầu hoàn tiền trên settlement `APPROVED` chưa có payout. Bản ghi không được sửa, xóa hoặc dùng làm căn cứ giải ngân.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `settlement_id` | uuid | Có | Khóa ngoại |
| `approved_by` | uuid | Không | Admin đã duyệt approval bị thu hồi |
| `approved_at` | timestamptz | Không | Thời điểm duyệt, lấy từ `settlements.finalized_at` |
| `revoked_at` | timestamptz | Có | Thời điểm thu hồi |
| `revoke_reason` | varchar(255) | Có | Lý do thu hồi, ví dụ `ORGANIZER_REFUND_REQUESTED` |
| `refund_request_id` | uuid | Không | Yêu cầu hoàn tiền kích hoạt việc thu hồi |

**2.13. Bảng system_parameters**

Lưu tham số cấu hình nhóm `settlement` của Analytics Service (`settlementReminderBusinessDays=3`, `payoutDeadlineBusinessDays=15`). Cặp (`param_group`, `param_key`) là duy nhất.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `param_group` | varchar(40) | Có | Mã nhóm tham số (`settlement`) |
| `param_key` | varchar(80) | Có | Tên tham số (camelCase khớp DTO API) |
| `param_value` | int | Có | Giá trị nguyên hiện hành |
| `updated_by` | uuid | Không | UUID tài khoản admin cập nhật gần nhất (không FK sang Identity) |
| `updated_at` | timestamptz | Có | Thời điểm cập nhật gần nhất |

**2.14. Bảng system_parameter_changes**

Nhật ký bất biến (append-only) ghi lại lịch sử thay đổi tham số quyết toán, đánh index `(param_group, occurred_at DESC)`.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `param_group` | varchar(40) | Có | Mã nhóm tham số |
| `param_key` | varchar(80) | Có | Tên tham số thay đổi |
| `previous_value` | int | Không | Giá trị trước khi đổi |
| `new_value` | int | Có | Giá trị sau khi đổi |
| `actor_account_id` | uuid | Không | UUID tài khoản admin thực hiện |
| `occurred_at` | timestamptz | Có | Thời điểm thay đổi |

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

Danh sách trạng thái: `UNPAID`, `PAID`

Luồng chuyển trạng thái:
```mermaid
stateDiagram-v2
    [*] --> UNPAID: Phát sinh công nợ

    UNPAID --> PAID: BTC trả đủ

    PAID --> [*]
```
