# Báo cáo luồng yêu cầu hoàn tiền từ ban tổ chức

> Diễn giải cách ban tổ chức (BTC) yêu cầu hoàn 100% tiền cho một suất diễn hoặc cả sự kiện, cách admin phê duyệt hoặc từ chối, và cách hệ thống khóa quyết toán để tiền không bị giải ngân trong lúc đang hoàn. Nguồn thiết kế: [organizer-refund-request-flow.md](../03-architecture/organizer-refund-request-flow.md).

---

## 1. Tổng quan

**1.1. Mục tiêu**

Khi suất diễn bị hủy, sự kiện bị gián đoạn hoặc BTC muốn bồi hoàn cho khán giả, hệ thống phải:

- Tạm dừng bán vé ngay khi BTC gửi yêu cầu;
- Chờ admin nền tảng phê duyệt;
- Hoàn đủ 100% số tiền người mua thực trả;
- Không cho giải ngân tiền bán vé cho BTC trong lúc đang hoàn.

**1.2. Quy tắc nền**

- **Đơn vị xử lý là suất diễn.** Yêu cầu cho cả sự kiện được khai triển thành danh sách các suất, dùng chung một `refund_request_id`.
- **Luôn hoàn 100%** số tiền người mua thực trả, không có tỷ lệ tùy chỉnh.
- **Chỉ áp dụng khi tiền vẫn do nền tảng giữ.** Nếu quyết toán của sự kiện đã có bất kỳ lần giải ngân thành công nào (`paid_amount > 0`), yêu cầu bị từ chối.
- **Lý do hoàn quyết định cách đối xử với đơn và vé:**

| Lý do (`reason_type`) | Suất diễn và vé | Trạng thái đơn |
|---|---|---|
| `SESSION_CANCELLED`, `EVENT_CANCELLED`, `EVENT_INTERRUPTED` | Suất có thể chuyển `CANCELLED`, vé chưa dùng thành `VOIDED`, lịch sử check-in được giữ | `order_status` qua `CANCELLATION_PENDING` rồi `CANCELLED` |
| `ORGANIZER_COMPENSATION` (bồi hoàn) | Giữ nguyên trạng thái suất (kể cả `COMPLETED`), vé và check-in | Chỉ `refund_status` thay đổi, `order_status` giữ nguyên |

**1.3. Thành phần tham gia**

| Thành phần | Vai trò |
|---|---|
| Web App | BTC gửi yêu cầu, admin duyệt, hai bên theo dõi |
| Catalog Service | Sở hữu yêu cầu hoàn tiền, phạm vi suất, trạng thái duyệt, tạm dừng bán |
| Analytics Service | Xác nhận chưa giải ngân, đặt và gỡ khóa (hold) quyết toán |
| Booking Service | Nhận lệnh, chuẩn bị và chạy refund batch |
| Ticketing Service | Vô hiệu hóa vé khi suất bị hủy |
| Notification Service | Thông báo cho người mua |
| Kafka | Truyền sự kiện giữa các service |

---

## 2. Luồng chính

Luồng chính: BTC gửi yêu cầu hủy một suất diễn, quyết toán của sự kiện chưa tồn tại, phạm vi không trùng yêu cầu khác, admin phê duyệt.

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
    actor Org as Ban tổ chức
    actor Admin as Admin nền tảng
    participant Web as Web App
    participant CT as Catalog Service
    participant AN as Analytics Service
    participant KF as Kafka
    participant BK as Booking Service
    participant TK as Ticketing Service

    Org->>Web: Chọn suất cần hoàn, nhập lý do và nội dung gửi người mua
    Web->>CT: Gửi yêu cầu hoàn tiền qua Gateway
    CT->>CT: Khai triển phạm vi thành session_ids
    CT->>CT: Khóa các session theo thứ tự cố định, kiểm tra không giao request đang mở
    CT->>CT: Sinh refund_request_id
    CT->>AN: Kiểm tra paid_amount và đặt hold nếu settlement đã có
    AN-->>CT: Chưa giải ngân, cho phép tiếp nhận
    CT->>CT: Tạo request PENDING_APPROVAL, tạm dừng bán các suất, ghi outbox
    CT-->>Web: refund_request_id, trạng thái chờ duyệt

    Admin->>Web: Xem và phê duyệt
    Web->>CT: Gửi quyết định duyệt
    CT->>CT: Khóa request, kiểm tra PENDING_APPROVAL, chuyển APPROVED, ghi outbox
    CT-)KF: ORGANIZER_REFUND_APPROVED
    par Khởi tạo hoàn tiền
        KF-)BK: Tạo refund batch cho các order của suất
    and Giữ khóa quyết toán
        KF-)AN: Duy trì ON_HOLD nếu settlement đã tồn tại
    and Cập nhật vé
        KF-)TK: VOID vé VALID hoặc CANCELLATION_PENDING chưa check-in
    end
    BK-)KF: REFUND_BATCH_PROCESSING_STARTED, sau đó REFUND_BATCH_COMPLETED
    KF-)CT: Request PROCESSING rồi COMPLETED
```

**Diễn giải từng bước**

1. **BTC gửi yêu cầu.** Yêu cầu gồm phạm vi (một số suất hoặc cả sự kiện), lý do và nội dung thông báo cho người mua.
2. **Catalog kiểm tra điều kiện tiếp nhận:**
   - Người gửi thuộc BTC sở hữu sự kiện và có quyền gửi yêu cầu;
   - Phạm vi có ít nhất một suất;
   - Có lý do và nội dung thông báo;
   - Không suất nào trong phạm vi thuộc một yêu cầu khác chưa kết thúc (`PENDING_APPROVAL`, `APPROVED`, `PROCESSING`, `ACTION_REQUIRED`).

   Catalog khai triển yêu cầu cấp sự kiện thành `session_ids`, khóa các session theo thứ tự ổn định rồi mới kiểm tra giao nhau. Nhờ vậy hai yêu cầu gửi cùng lúc không thể cùng chiếm một suất.
3. **Hỏi Analytics.** Catalog sinh `refund_request_id` trước, rồi gọi Analytics để xác nhận `paid_amount = 0`. Nếu quyết toán đã tồn tại, Analytics đặt hold gắn với `refund_request_id` này (chi tiết ở 3.2).
4. **Tạo yêu cầu.** Catalog lưu yêu cầu `PENDING_APPROVAL`, tạm dừng bán các suất còn bán được và ghi outbox `REFUND_REQUEST_SUBMITTED` trong cùng transaction. Suất đã diễn xong không bị đổi trạng thái.
5. **Admin duyệt.** Catalog khóa request, kiểm tra còn `PENDING_APPROVAL`, chuyển sang `APPROVED`, rồi phát `ORGANIZER_REFUND_APPROVED` (kèm `session_ids`, `reason_type`, `fee_config_version`).
6. **Các service phản ứng song song:**
   - Booking tạo refund batch và hoàn tiền từng đơn, xem [04-refund-batch-processing.md](04-refund-batch-processing.md);
   - Analytics duy trì khóa quyết toán;
   - Ticketing vô hiệu hóa vé chưa dùng khi lý do là hủy suất hoặc hủy sự kiện.
7. **Theo dõi tiến độ.** Catalog cập nhật trạng thái request theo sự kiện từ Booking:

| Sự kiện nhận được | Trạng thái request |
|---|---|
| `REFUND_BATCH_PROCESSING_STARTED` | `PROCESSING` |
| `REFUND_BATCH_ACTION_REQUIRED` | `ACTION_REQUIRED` |
| `REFUND_BATCH_RETRY_STARTED` | Trở lại `PROCESSING` |
| `REFUND_BATCH_COMPLETED` | `COMPLETED` |

   Khi batch hoàn tất, Analytics gỡ đúng hold của `refund_request_id`.

---

## 3. Các trường hợp riêng

**3.1. Yêu cầu không đạt điều kiện tiếp nhận**

- **Khi nào xảy ra:** người gửi không có quyền, phạm vi rỗng, thiếu lý do hoặc nội dung thông báo, hoặc có suất đang thuộc một yêu cầu khác chưa kết thúc.
- **Cách xử lý:** Catalog từ chối ngay, không tạo request và không gọi Analytics.
- **Kết quả:** không có yêu cầu nào được tạo, bán vé không bị tạm dừng.

**3.2. Quyết toán của sự kiện đang ở các trạng thái khác nhau**

- **Khi nào xảy ra:** tùy thời điểm BTC gửi yêu cầu, quyết toán có thể chưa tồn tại hoặc đang ở một trạng thái bất kỳ.
- **Cách xử lý:**

| Trạng thái settlement | Cách xử lý |
|---|---|
| Chưa tồn tại | Tiếp nhận. Không tạo sớm settlement hay hold. Chính trạng thái request trong Catalog sẽ chặn việc lập quyết toán và giải ngân về sau |
| `CALCULATED` | Analytics tạo hold `REFUND_REQUEST` và chuyển thẳng sang `ON_HOLD` |
| `APPROVED`, `paid_amount = 0` | Analytics khóa settlement, ghi lịch sử thu hồi phê duyệt, chuyển `APPROVED → CALCULATED → ON_HOLD` trong cùng transaction. Phê duyệt cũ được giữ để audit nhưng hết hiệu lực |
| `ON_HOLD` | Thêm hold mới cho request này, giữ nguyên `ON_HOLD` |
| `PARTIALLY_PAID`, `PAID` hoặc đã có payout | Từ chối yêu cầu, không khởi tạo hoàn tiền |

- **Kết quả:** không tồn tại khoảnh khắc nào mà quyết toán có thể bị giải ngân bằng phê duyệt cũ trong lúc đang hoàn tiền.

**3.3. Analytics không phản hồi**

- **Khi nào xảy ra:** lời gọi kiểm tra từ Catalog sang Analytics lỗi hoặc timeout.
- **Cách xử lý:** Catalog không tạo request, vì phải có xác nhận thành công từ Analytics. Theo chiều ngược lại, khi Analytics lập settlement hoặc ghi nhận giải ngân mà Catalog không phản hồi, thao tác giải ngân cũng bị từ chối.
- **Kết quả:** hệ thống chọn an toàn: không hoàn tiền và không chuyển tiền khi chưa xác định được trạng thái.

**3.4. Catalog lưu thất bại sau khi Analytics đã đặt hold**

- **Khi nào xảy ra:** Analytics đã tạo hold, nhưng transaction của Catalog bị lỗi.
- **Cách xử lý:** Catalog gọi thao tác bù trừ (compensation) idempotent để Analytics gỡ đúng hold theo `refund_request_id`.
- **Kết quả:** không có hold "mồ côi" khóa quyết toán vô thời hạn.

**3.5. Admin từ chối yêu cầu**

- **Khi nào xảy ra:** admin xem xét và không đồng ý.
- **Cách xử lý:**
  1. Catalog chuyển request `PENDING_APPROVAL → REJECTED`, ghi lý do và phát `ORGANIZER_REFUND_REJECTED`.
  2. Analytics gỡ hold của request này. Settlement chỉ về `CALCULATED` khi không còn hold `ACTIVE` nào khác, ngược lại vẫn giữ `ON_HOLD`.
  3. Trạng thái tạm dừng bán **được giữ nguyên**. BTC phải chủ động bấm mở bán lại. Catalog kiểm tra quyền và trạng thái suất rồi mới bỏ tạm dừng.
- **Kết quả:** không có tiền nào được hoàn. Việc mở bán lại là quyết định có chủ đích của BTC. Nếu settlement từng bị thu hồi phê duyệt, admin phải duyệt lại trước khi giải ngân.

**3.6. Suất đã diễn, vé đã check-in hoặc đơn đã được người mua hủy**

- **Khi nào xảy ra:** BTC yêu cầu bồi hoàn cho suất đã diễn xong, hoặc trong phạm vi có đơn người mua đã tự hủy.
- **Cách xử lý:** các tình huống này không phải lý do từ chối. Booking xem xét từng đơn khi chuẩn bị batch:
  - Đơn đã được hoàn một phần: chỉ hoàn bổ sung phần còn thiếu;
  - Đơn đang có lệnh hoàn chạy dở: chờ lệnh đó có kết quả rồi mới tính phần bổ sung.
- **Kết quả:** mọi người mua đều nhận đủ `payable_amount`, không ai bị hoàn trùng.

**3.7. Người mua hủy đơn cùng lúc với BTC hoàn tiền**

- **Khi nào xảy ra:** sau khi request được duyệt, refund batch và cancellation của người mua cùng chạm vào một đơn.
- **Cách xử lý:** Booking khóa order trong cả hai flow, flow đến sau đọc lại trạng thái mới. Quy tắc phân xử:
  - Lệnh hoàn của người mua đang `PENDING`: item của BTC chuyển sang `WAITING_EXISTING_REFUND`;
  - Lệnh hoàn của người mua đã `SUCCESS`: BTC chỉ hoàn phần còn thiếu, hoặc hoàn tất không cần lệnh mới nếu đã đủ;
  - Lệnh hoàn của người mua `FAILED`: chuyển `SUPERSEDED` trong cùng transaction Payment tạo lệnh của BTC.

  Payment khóa giao dịch thanh toán và tự kiểm tra lại tổng tiền hoàn, không chỉ tin số do Booking gửi.
- **Kết quả:** không có hai lệnh hoàn song song trên một đơn, tổng hoàn không vượt số tiền đã thu.

**3.8. Các service nhận sự kiện phê duyệt theo thứ tự khác nhau**

- **Khi nào xảy ra:** Ticketing có thể xử lý `ORGANIZER_REFUND_APPROVED` trước Booking.
- **Cách xử lý:** mọi consumer xử lý idempotent và không giả định thứ tự. Nếu Ticketing đã `VOIDED` vé, yêu cầu hủy của người mua đến sau nhận phản hồi rằng đơn đang thuộc diện hoàn bắt buộc và không tạo lệnh hoàn riêng. Với lý do hủy suất, Ticketing chuyển cả vé `VALID` lẫn vé `CANCELLATION_PENDING` chưa check-in sang `VOIDED`.
- **Kết quả:** vé không bị kẹt ở `CANCELLATION_PENDING` khi lệnh hoàn của người mua thất bại và BTC tiếp quản.

**3.9. Refund batch gặp lỗi cần admin can thiệp**

- **Khi nào xảy ra:** một số đơn không thể tự hoàn tiền (lỗi vĩnh viễn từ cổng thanh toán, hết lượt thử).
- **Cách xử lý:** request chuyển `ACTION_REQUIRED`. Hold quyết toán vẫn `ACTIVE`. Request vẫn được tính là chưa kết thúc nên tiếp tục chặn các yêu cầu mới trùng suất. Khi admin cho phép xử lý tiếp, request quay lại `PROCESSING`.
- **Kết quả:** quyết toán không thể giải ngân cho đến khi mọi đơn được hoàn xong.

**3.10. Giới hạn của trạng thái ON_HOLD**

- **Khi nào xảy ra:** admin chuyển khoản cho BTC trực tiếp qua ngân hàng, bỏ qua Tickeasy.
- **Cách xử lý:** việc giải ngân diễn ra thủ công ngoài hệ thống. `ON_HOLD` chỉ cảnh báo admin, không cho xác nhận đã giải ngân và không cho settlement chuyển sang `PAID` trên Tickeasy.
- **Kết quả:** hệ thống không thể chặn một giao dịch ngân hàng thực hiện bên ngoài. Đây là giới hạn đã được chấp nhận và cần tuân thủ bằng quy trình vận hành.

---

## 4. Tóm tắt trạng thái yêu cầu

| Trạng thái | Ý nghĩa |
|---|---|
| `PENDING_APPROVAL` | BTC đã gửi; các suất trong phạm vi đã thuộc về request này, không request khác chiếm được, và đang tạm dừng bán |
| `APPROVED` | Admin đã duyệt, Booking đang chuẩn bị batch và chờ Analytics xác nhận nguồn tiền |
| `REJECTED` | Admin từ chối; BTC tự mở bán lại nếu cần |
| `PROCESSING` | Refund batch đang chạy |
| `ACTION_REQUIRED` | Còn đơn cần admin xử lý; vẫn chặn quyết toán và chặn yêu cầu trùng suất |
| `COMPLETED` | Mọi đơn đã được hoàn thành công |

---

## 5. Đối chiếu với code

> Đối chiếu ngày 18/12/2026 trên nhánh `main` (commit `5b2f079`). Mục này chỉ ghi những chỗ code khác thiết kế. Các bước không được nhắc tới đã khớp với nội dung ở trên.

**5.1. Chưa triển khai hoặc chưa nối xong**

| Vấn đề | Chi tiết | Hệ quả |
|---|---|---|
| Yêu cầu không bao giờ kết thúc | Catalog không nhận `REFUND_BATCH_PROCESSING_STARTED`, `REFUND_BATCH_ACTION_REQUIRED`, `REFUND_BATCH_RETRY_STARTED` hay `REFUND_BATCH_COMPLETED`. Không đoạn code nào chuyển request sang `PROCESSING`, `ACTION_REQUIRED` hoặc `COMPLETED` | Request đã duyệt giữ `APPROVED` mãi. Bản ghi chiếm suất (`RefundRequestSessionClaim`) không được giải phóng nên các suất đó không thể có yêu cầu mới. gRPC `CheckEventPendingRefunds` luôn báo còn yêu cầu chưa xong, khiến Analytics không bao giờ lập hay duyệt được quyết toán của sự kiện (xem [05-organizer-settlement.md](05-organizer-settlement.md)) |
| Tạm dừng bán chưa tới Booking | Catalog chỉ đặt cờ `isSalePaused` trên từng suất. Booking chỉ đọc cờ `sales_paused` cấp sự kiện, lấy từ `EVENT_APPROVED` (`SaleRules.saleBlocker`), và không nhận `EVENT_SALES_PAUSED` | Bước 4 và mục 1.3: khi gọi thẳng API, Booking vẫn cho giữ chỗ và tạo đơn cho suất đang chờ hoàn tiền. Chưa kiểm tra giao diện có ẩn nút mua hay không |
| Không mở bán lại được sau khi bị từ chối | `DELETE /api/v1/organizations/current/events/{eventId}/sales-pause` chỉ gỡ cờ cấp sự kiện (`SalesPauseAndModerationServiceImpl`). Không có thao tác nào gỡ cờ `isSalePaused` mà yêu cầu hoàn tiền đặt trên từng suất | Trường hợp 3.5: sau khi admin từ chối, các suất bị tạm dừng mãi trên Catalog |
| Người mua không được báo | Notification không nhận `ORGANIZER_REFUND_APPROVED` hay `ORGANIZER_ORDER_REFUND_COMPLETED` | Người mua không nhận thông báo khi yêu cầu được duyệt hoặc khi đã được hoàn tiền |

**5.2. Khác thiết kế nhưng vẫn xử lý được**

| Điểm | Thiết kế | Code hiện tại |
|---|---|---|
| API | Chưa nêu | BTC: `GET /api/v1/organizations/current/events/{eventId}/refund-impact` (xem trước), `POST` và `GET .../refund-requests`. Admin: `GET /api/v1/admin/refund-requests`, `POST .../{id}/approve`, `POST .../{id}/rejections` |
| Chống trùng phạm vi | Khóa session rồi kiểm tra giao nhau | Mỗi suất được ghi một bản ghi claim trong MongoDB với id chính là `sessionId`, ghi theo thứ tự id. Suất đã thuộc request khác thì ghi lỗi trùng khóa và API trả `409 CATALOG_REFUND_REQUEST_SCOPE_CONFLICT` |
| Điều kiện bổ sung | — | Sự kiện phải ở `APPROVED`, `PUBLISHED` hoặc `COMPLETED`. Lý do hoàn phải phù hợp với phạm vi (`validateReasonType`) |
| Hủy suất và sự kiện | Ticketing vô hiệu hóa vé sau khi nhận sự kiện | Catalog chuyển suất (gồm cả suất `COMPLETED` khi lý do là hủy) sang `CANCELLED`, và chuyển sự kiện sang `CANCELLED` khi lý do là `EVENT_CANCELLED`, ngay lúc admin duyệt |
| Bù trừ hold | Như thiết kế | Đã có: Catalog đăng ký gỡ hold trước khi gọi Analytics (`releaseHoldUnlessCommitted`), nên khi transaction không commit, hold được gỡ |
