# Báo cáo luồng xử lý hoàn tiền hàng loạt

> Diễn giải cách hệ thống hoàn tiền cho toàn bộ đơn của các suất diễn sau khi yêu cầu hoàn tiền của ban tổ chức được duyệt: chia việc thành từng đơn, gọi cổng thanh toán, thử lại khi lỗi và báo cáo tiến độ. Nguồn thiết kế: [refund-batch-processing-flow.md](../03-architecture/refund-batch-processing-flow.md).

---

## 1. Tổng quan

**1.1. Mục tiêu**

Hoàn đủ tiền cho có thể hàng nghìn đơn một cách bất đồng bộ. Không đơn nào bị hoàn trùng hoặc hoàn thiếu, và một đơn lỗi không làm hỏng cả đợt.

**1.2. Khái niệm chính**

- **Refund batch:** một đợt hoàn tiền ứng với một `refund_request_id`.
- **Refund item:** một đơn đã thanh toán thành công thuộc phạm vi hoàn. Mỗi item có khóa idempotency tạo từ `refund_request_id` và `order_id`.
- **Số tiền cần hoàn của mỗi đơn:**

```text
target_refund_amount    = order.payable_amount
remaining_refund_amount = max(target_refund_amount - successful_refunded_amount, 0)
```

`successful_refunded_amount` là tổng mọi lệnh hoàn `SUCCESS` trên giao dịch, bất kể do người mua hủy hay BTC hoàn. Vì vậy một lệnh hoàn của batch có thể chỉ là phần bổ sung.

**1.3. Phân chia trách nhiệm**

| Thành phần | Trách nhiệm |
|---|---|
| Booking Service | Sở hữu batch và item, tính số tiền mục tiêu, phát kết quả cuối theo từng đơn |
| Payment Service | Sở hữu từng lệnh hoàn, gọi cổng thanh toán, thử lại, bảo đảm không hoàn vượt số đã thu |
| Analytics Service | Xác nhận nguồn tiền còn do nền tảng giữ, ghi số liệu tài chính từ kết quả cuối của Booking |
| Ticketing Service | Vô hiệu hóa vé khi lý do là hủy suất hoặc hủy sự kiện |
| Notification Service | Báo người mua đã được hoàn đủ |

**1.4. Phí cổng thanh toán khi hoàn**

Payment chụp lại tỷ lệ phí hoàn `refund_gateway_fee_rate_bp` theo phiên bản cấu hình đã duyệt và tính ngay `gateway_fee_amount` khi tạo lệnh hoàn. Phí này không phụ thuộc số phí cổng thanh toán báo về, và không điều chỉnh sau đối soát.

---

## 2. Luồng chính

Luồng chính: lý do là hủy suất diễn, quyết toán chưa giải ngân, mọi đơn đều chưa từng được hoàn và cổng thanh toán hoàn thành công ngay.

```mermaid
---
config:
  theme: neutral
  look: classic
  sequence:
    mirrorActors: false
---
sequenceDiagram
    autonumber
    participant KF as Kafka
    participant BK as Booking Service
    participant AN as Analytics Service
    participant PM as Payment Service
    participant Provider as Cổng thanh toán
    participant NT as Notification Service
    actor Buyer as Người mua

    KF-)BK: ORGANIZER_REFUND_APPROVED
    BK->>BK: Tạo batch PREPARING
    loop Phân trang order theo session_id
        BK->>BK: Tạo item PENDING với target_refund_amount
    end
    BK->>BK: Batch AWAITING_FUNDING
    BK-)KF: REFUND_BATCH_PREPARED
    KF-)AN: Tổng số đơn và tổng tiền cần hoàn
    AN->>AN: Xác nhận paid_amount bằng 0 và hold của request còn ACTIVE
    AN-)KF: REFUND_FUNDING_AVAILABLE
    KF-)BK: Cho phép bắt đầu
    BK->>BK: Batch PROCESSING
    BK-)KF: REFUND_BATCH_PROCESSING_STARTED

    loop Worker lấy từng nhóm nhỏ item PENDING
        BK->>BK: Khóa item và order, đọc tổng đã hoàn
        BK->>BK: Item PROCESSING, refund_status PENDING, order CANCELLATION_PENDING
        BK-)KF: ORDER_REFUND_REQUESTED
        KF-)PM: order_id, số tiền còn thiếu, idempotency_key, snapshot phí
        PM->>PM: Khóa giao dịch, kiểm tra hạn mức, tạo refund
        PM->>Provider: Hoàn phần tiền còn thiếu
        Provider-->>PM: Thành công
        PM-)KF: REFUND_SUCCEEDED
        KF-)BK: REFUND_SUCCEEDED
        BK->>BK: Item SUCCEEDED, refund_status FULLY_REFUNDED, order CANCELLED
        BK-)KF: ORGANIZER_ORDER_REFUND_COMPLETED
        par Ghi sổ
            KF-)AN: Ghi financial fact ORGANIZER_REFUND_COMPLETED
        and Thông báo
            KF-)NT: Đơn đã được hoàn đủ
            NT-->>Buyer: Tổng tiền đã hoàn
        end
    end

    BK->>BK: Mọi item SUCCEEDED, batch COMPLETED
    BK-)KF: REFUND_BATCH_COMPLETED
    KF-)AN: Gỡ hold theo refund_request_id
```

**Diễn giải từng bước**

1. **Chuẩn bị batch.** Booking nhận `ORGANIZER_REFUND_APPROVED` và tạo batch `PREPARING`. Booking duyệt theo trang các đơn có giao dịch thanh toán thành công của từng suất (không tải hết vào bộ nhớ) và tạo item `PENDING` cho mỗi đơn. Tạo đủ item thì batch chuyển `AWAITING_FUNDING`.
2. **Xác nhận nguồn tiền.** Booking phát `REFUND_BATCH_PREPARED` kèm số đơn và tổng tiền. Analytics chỉ phát `REFUND_FUNDING_AVAILABLE` khi quyết toán chưa giải ngân (`paid_amount = 0`) và hold của đúng `refund_request_id` vẫn `ACTIVE`. Điều này bảo đảm tiền hoàn lấy từ khoản nền tảng đang tạm giữ.
3. **Bắt đầu chạy.** Batch chuyển `PROCESSING` và phát `REFUND_BATCH_PROCESSING_STARTED`. Catalog nhận sự kiện này và đưa request sang `PROCESSING`.
4. **Xử lý từng item.** Worker lấy item theo nhóm nhỏ, khóa item và order, đọc lại tình trạng hủy đơn của người mua và tổng tiền đã hoàn. Khi còn tiền phải hoàn:
   - Item chuyển `PROCESSING`, `refund_status` thành `PENDING`. Với lý do hủy suất, `order_status` chuyển `CANCELLATION_PENDING`.
   - Booking phát `ORDER_REFUND_REQUESTED` qua outbox.
5. **Payment hoàn tiền.** Payment khóa giao dịch thanh toán, tính lại số tiền còn được phép hoàn, rồi tạo hoặc đọc lại lệnh hoàn theo `idempotency_key` và gọi cổng thanh toán.
6. **Chốt từng đơn.** Khi có `REFUND_SUCCEEDED`, Booking cập nhật item `SUCCEEDED`, `refund_status` thành `FULLY_REFUNDED`, order thành `CANCELLED`, rồi phát `ORGANIZER_ORDER_REFUND_COMPLETED`. Event này mang cả `order_status`, `refund_status`, `reason_type` và các số tiền tích lũy. Analytics dùng nó để ghi số liệu cuối, Notification dùng nó để báo người mua.
7. **Hoàn tất batch.** Khi mọi item `SUCCEEDED`, batch chuyển `COMPLETED` và phát `REFUND_BATCH_COMPLETED`. Catalog đóng request, Analytics gỡ hold và thử lập quyết toán.

---

## 3. Các trường hợp riêng

**3.1. Đơn đã được hoàn đủ từ trước**

- **Khi nào xảy ra:** tổng tiền hoàn thành công của đơn đã bằng `payable_amount`.
- **Cách xử lý:** item chuyển thẳng `SUCCEEDED` mà không tạo lệnh hoàn mới. `refund_status` thành `FULLY_REFUNDED`, `order_status` giữ nguyên. Booking vẫn phát `ORGANIZER_ORDER_REFUND_COMPLETED`.
- **Kết quả:** Analytics vẫn nhận kết quả cuối của đơn và tiến độ batch không thiếu đơn nào.

**3.2. Đơn người mua đã tự hủy và được hoàn một phần**

- **Khi nào xảy ra:** đơn đã `CANCELLED` do người mua hủy với tỷ lệ hoàn dưới 100%.
- **Cách xử lý:** đơn vẫn được đưa vào batch vì `remaining_refund_amount > 0`. Batch chỉ hoàn phần còn thiếu. `order_status` giữ `CANCELLED`, `refund_status` lên `FULLY_REFUNDED`.
- **Kết quả:** người mua nhận đủ 100%. Với quyết toán, kết quả hoàn của BTC thay thế cách phân loại "người mua hủy" trước đó.

**3.3. Đơn đang có lệnh hoàn chưa xong**

- **Khi nào xảy ra:** người mua đang hủy đơn và lệnh hoàn của họ còn `PENDING`, hoặc đơn đang `CANCELLATION_PENDING`.
- **Cách xử lý:** item chuyển `WAITING_EXISTING_REFUND`, không tạo lệnh hoàn song song. Khi Booking nhận `REFUND_SUCCEEDED` hoặc `REFUND_FAILED` của lệnh cũ, item quay lại `PENDING` và worker tính lại từ tổng tiền hoàn thành công.
- **Kết quả:** không bao giờ có hai lệnh hoàn cùng lúc trên một đơn.

**3.4. Lệnh hoàn của người mua đã thất bại**

- **Khi nào xảy ra:** cancellation của người mua ở trạng thái `FAILED`.
- **Cách xử lý:** trong cùng transaction tạo lệnh hoàn của BTC, Payment chuyển lệnh cũ sang `SUPERSEDED` và phát `REFUND_SUPERSEDED`. Booking chuyển cancellation của người mua sang `SUPERSEDED`.
- **Kết quả:** lệnh cũ không thể bị thử lại về sau. Mọi lần thử lại chỉ diễn ra trên lệnh hoàn của BTC.

**3.5. Cổng thanh toán không xác định được kết quả**

- **Khi nào xảy ra:** timeout hoặc phản hồi mơ hồ, không biết tiền đã được hoàn hay chưa.
- **Cách xử lý:** Payment đặt lệnh hoàn `WAITING_PROVIDER_CONFIRMATION` và phát `REFUND_STATUS_UNKNOWN`. Booking đặt item cùng trạng thái. **Không được thử lại** cho tới khi Payment truy vấn hoặc đối soát xác định được lệnh cũ chưa thành công. Kết quả truy vấn đưa item sang:
  - `SUCCEEDED`: cổng thanh toán xác nhận đã hoàn;
  - `RETRY_SCHEDULED`: xác nhận chưa hoàn và còn được thử lại;
  - `ACTION_REQUIRED`: hết thời gian đối soát mà vẫn không rõ.
- **Kết quả:** tránh hoàn hai lần cho cùng một đơn.

**3.6. Lỗi tạm thời và biết chắc chưa hoàn**

- **Khi nào xảy ra:** cổng thanh toán báo lỗi có thể thử lại và còn lượt.
- **Cách xử lý:** lệnh hoàn giữ `PENDING`, `attempt_count` tăng lên, Payment phát `REFUND_RETRY_SCHEDULED` kèm `next_retry_at`. Item chuyển `RETRY_SCHEDULED`, đến hạn thì quay lại `PROCESSING`. Thử lại luôn trên chính bản ghi cũ, không tạo lệnh thay thế.
- **Kết quả:** lỗi chập chờn tự được khắc phục mà không cần người can thiệp.

**3.7. Lỗi vĩnh viễn hoặc hết lượt thử**

- **Khi nào xảy ra:** cổng thanh toán từ chối hoàn, hoặc đã thử hết `max_attempts`.
- **Cách xử lý:**
  1. Payment ghi lệnh `FAILED` và phát `REFUND_FAILED`. Item chuyển `ACTION_REQUIRED`.
  2. Batch vẫn `PROCESSING` nếu còn item khác tự chạy được. Batch chỉ chuyển `ACTION_REQUIRED` (phát `REFUND_BATCH_ACTION_REQUIRED`) khi không còn item nào tự tiến triển.
  3. Admin xác minh an toàn rồi cho xử lý tiếp: item về `PENDING`, batch về `PROCESSING` và phát `REFUND_BATCH_RETRY_STARTED`.
  4. Phạm vi tối thiểu cho thao tác tay:
     - Đối soát với cổng thanh toán trước khi thử lại;
     - Chỉ thử lại khi chắc chắn lệnh cũ chưa thành công, và vẫn dùng cùng idempotency key;
     - Phát lại message gốc nếu lỗi nằm ở retry topic hoặc DLQ;
     - Hoàn thủ công phải đi qua Payment Service, có mã tham chiếu, chứng từ và audit log.
  5. Admin **không được** tự sửa item thành `SUCCEEDED`. Booking chỉ nhận thành công từ Payment.
- **Kết quả:** hold quyết toán giữ `ACTIVE` suốt quá trình, nên BTC không thể nhận tiền khi còn người mua chưa được hoàn. Thiết kế chi tiết các thao tác tay để lại cho phase sau.

**3.8. Lý do là bồi hoàn (ORGANIZER_COMPENSATION)**

- **Khi nào xảy ra:** BTC hoàn tiền để bồi thường nhưng suất diễn vẫn diễn ra hoặc đã diễn xong.
- **Cách xử lý:** các bước như luồng chính, nhưng chỉ thay đổi `refund_status` (`PENDING → FULLY_REFUNDED`). `order_status`, vé và lịch sử check-in giữ nguyên.
- **Kết quả:** người mua được hoàn đủ mà lịch sử tham dự không bị xóa. Giao diện phải đọc cả hai trục trạng thái, không gắn nhãn "đã hủy" chỉ vì đơn đã được hoàn đủ.

**3.9. Booking gửi số tiền đã lạc hậu**

- **Khi nào xảy ra:** giữa lúc Booking tính số tiền còn thiếu và lúc Payment xử lý, có một lệnh hoàn khác vừa thành công.
- **Cách xử lý:** Payment khóa giao dịch, tự tính lại và bảo đảm tổng `refund_amount` của các lệnh `PENDING` hoặc `SUCCESS` không vượt `payment_transactions.amount`.
- **Kết quả:** Payment là lớp bảo vệ cuối cùng chống hoàn vượt số tiền đã thu.

**3.10. Sự kiện bị gửi trùng, lỗi hoặc đến sai thứ tự**

- **Khi nào xảy ra:** Kafka giao lại message, consumer lỗi, hoặc các service nhận `ORGANIZER_REFUND_APPROVED` theo thứ tự khác nhau.
- **Cách xử lý:**
  - Consumer dùng inbox hoặc khóa duy nhất theo `event_id`;
  - Lệnh hoàn có khóa duy nhất theo cặp `refund_request_id`, `order_id`;
  - Partition key là `refund_request_id` cho sự kiện cấp batch và `order_id` cho sự kiện cấp lệnh hoàn;
  - Message lỗi đi qua retry topic rồi DLQ, giữ nguyên `event_id` khi phát lại. Lỗi hoàn tiền nghiệp vụ được lưu bằng trạng thái `ACTION_REQUIRED`, không đẩy vào DLQ.
- **Kết quả:** mỗi đơn chỉ được hoàn một lần trong cùng yêu cầu, dù hạ tầng có giao lại message.

**3.11. Nguồn tiền không còn đủ điều kiện**

- **Khi nào xảy ra:** quyết toán đã có giải ngân.
- **Cách xử lý:** trường hợp này đã bị chặn từ bước tiếp nhận yêu cầu (xem [03-organizer-refund-request.md](03-organizer-refund-request.md)). Analytics chỉ phát `REFUND_FUNDING_AVAILABLE` khi đủ điều kiện nên batch không bắt đầu được.
- **Kết quả:** phiên bản hiện tại không có trạng thái chờ BTC nộp lại tiền để hoàn sau khi đã giải ngân.

---

## 4. Giám sát tiến độ

Booking cung cấp cùng một bộ số liệu cho BTC và admin: `total_items`, `pending_items`, `waiting_existing_refund_items`, `processing_items`, `waiting_provider_confirmation_items`, `retry_scheduled_items`, `action_required_items`, `succeeded_items`, `total_target_refund_amount`, `total_additional_refund_amount`, `succeeded_target_refund_amount`. Chi tiết lỗi kỹ thuật chỉ admin xem được. BTC chỉ thấy trạng thái nghiệp vụ và số lượng đang xử lý.

## 5. Tóm tắt trạng thái

| Batch | Ý nghĩa |
|---|---|
| `PREPARING` | Đang lập danh sách đơn |
| `AWAITING_FUNDING` | Chờ Analytics xác nhận nguồn tiền |
| `PROCESSING` | Còn ít nhất một item tự chạy được |
| `ACTION_REQUIRED` | Chỉ còn item cần admin can thiệp; chưa phải trạng thái kết thúc |
| `COMPLETED` | Mọi item thành công |

| Item | Ý nghĩa |
|---|---|
| `PENDING` | Chờ worker |
| `WAITING_EXISTING_REFUND` | Chờ lệnh hoàn cũ có kết quả |
| `PROCESSING` | Đang gọi cổng thanh toán |
| `WAITING_PROVIDER_CONFIRMATION` | Chưa rõ kết quả, đang truy vấn hoặc đối soát |
| `RETRY_SCHEDULED` | Đã lên lịch thử lại |
| `ACTION_REQUIRED` | Cần admin can thiệp |
| `SUCCEEDED` | Đơn đã nhận đủ `payable_amount` |

---

## 6. Đối chiếu với code

> Đối chiếu ngày 18/12/2026 trên nhánh `main` (commit `5b2f079`). Mục này chỉ ghi những chỗ code khác thiết kế. Các bước không được nhắc tới đã khớp với nội dung ở trên, gồm:
> - Bước chờ Analytics xác nhận nguồn tiền (`REFUND_BATCH_PREPARED` rồi `REFUND_FUNDING_AVAILABLE`);
> - Các trạng thái `WAITING_EXISTING_REFUND`, `WAITING_PROVIDER_CONFIRMATION`, `RETRY_SCHEDULED` và `ACTION_REQUIRED`;
> - Chuyển lệnh hoàn cũ sang `SUPERSEDED`;
> - Analytics nhận `ORGANIZER_ORDER_REFUND_COMPLETED`.

**6.1. Chưa triển khai hoặc chưa nối xong**

| Vấn đề | Chi tiết | Hệ quả |
|---|---|---|
| Catalog không nhận sự kiện của batch | `REFUND_BATCH_PROCESSING_STARTED`, `REFUND_BATCH_ACTION_REQUIRED`, `REFUND_BATCH_RETRY_STARTED` và `REFUND_BATCH_COMPLETED` chỉ được Analytics nhận | Bước 3 và bước 7: request của BTC không đổi trạng thái theo batch (chi tiết ở [03-organizer-refund-request.md](03-organizer-refund-request.md)) |
| Người mua không được báo | Notification không nhận `ORGANIZER_ORDER_REFUND_COMPLETED` | Bước 6: người mua không nhận email báo đã được hoàn đủ |

**6.2. Khác thiết kế nhưng vẫn xử lý được**

| Điểm | Thiết kế | Code hiện tại |
|---|---|---|
| Xem tiến độ | BTC và admin xem cùng số liệu | Chỉ có API cho admin: `GET /api/v1/admin/refund-batches` (lọc theo yêu cầu hoàn tiền) và `GET /api/v1/admin/refund-batches/{refundBatchId}`. Chưa có API cho BTC |
| Admin cho xử lý tiếp | Chưa nêu API | `POST /api/v1/admin/refund-batches/{refundBatchId}/items/{itemId}/retry`. Chỉ item `ACTION_REQUIRED` được thử lại, item khác trả `409 BOOKING_REFUND_ITEM_NOT_RETRYABLE` |
