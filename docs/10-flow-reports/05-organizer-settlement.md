# Báo cáo luồng quyết toán và công nợ ban tổ chức

> Diễn giải cách Analytics Service tính số tiền trả cho ban tổ chức (BTC) theo từng sự kiện, cách admin duyệt và ghi nhận giải ngân, và cách xử lý khi BTC thành ra nợ nền tảng. Nguồn thiết kế: [organizer-settlement-flow.md](../03-architecture/organizer-settlement-flow.md).

---

## 1. Tổng quan

**1.1. Mục tiêu**

Sau khi sự kiện kết thúc, nền tảng tính chính xác số tiền phải trả cho BTC từ doanh thu bán vé đã trừ phí và các khoản hoàn tiền. Admin duyệt con số này rồi chuyển khoản. Nếu các khoản phí BTC phải chịu lớn hơn số tiền BTC được nhận, phần chênh lệch trở thành công nợ để BTC thanh toán.

**1.2. Quy tắc nền**

- **Mỗi sự kiện có một quyết toán (settlement).** Hủy cả sự kiện được xử lý như nhiều suất cùng được hoàn tiền, cùng tham chiếu về settlement này.
- **Số liệu được ghi trước, tính sau.** Analytics ghi từng sự kiện tài chính vào `settlement_financial_facts` ngay khi nhận. Các bản ghi này bất biến và không bị sửa hay xóa. Khi lập quyết toán, Analytics chỉ tổng hợp từ đây, không gọi lại Booking hay Payment.
- **Chỉ giải ngân khi không còn tiền hoàn đang xử lý.** Cơ chế khóa (hold) chặn giải ngân trong lúc đang hoàn tiền.
- **Giải ngân có thể chia nhiều lần.** Chỉ các lần chuyển khoản đã xác nhận mới được cộng vào `paid_amount`.
- **D+3 và D+15 chỉ là mốc nhắc việc**, không phải điều kiện bắt buộc để lập quyết toán: D+3 nhắc admin kiểm tra báo cáo, D+15 cảnh báo quyết toán chưa được giải ngân.

**1.3. Nguồn số liệu**

| Khoản mục | Lấy từ |
|---|---|
| Doanh thu gộp, giảm giá, tiền thực trả | Snapshot trên `ORDER_PAID` |
| Phần giảm giá do BTC và do nền tảng tài trợ | `organizer_discount_amount`, `platform_discount_amount` trên order |
| Người mua hủy đơn | `ORDER_CANCELLED` từ Booking |
| BTC hoàn tiền bắt buộc theo từng đơn, kèm tổng phí hoàn | `ORGANIZER_ORDER_REFUND_COMPLETED` từ Booking |
| Phí nền tảng | Snapshot trên order item |
| Phí thanh toán | Snapshot trên giao dịch thanh toán thành công |

**1.4. Cách tính tiền**

*Bước 1: số tiền gốc BTC được nhận cho từng đơn*

```text
Đơn bình thường:          organizer_base_amount = payable_amount + platform_discount_amount
Người mua hủy đơn:        organizer_base_amount = retained_amount
BTC hoàn tiền bắt buộc:   organizer_base_amount = 0
```

Phần trợ giá của nền tảng (`platform_discount_amount`) chỉ được cộng cho đơn không bị hủy hoặc hoàn tiền.

*Bước 2: trừ phí cho từng đơn*

- **Đơn bình thường:** trừ phí nền tảng và phí thanh toán.
- **Đơn người mua hủy:** trừ từ `retained_amount`:

```text
total_fee_amount            = platform_fee_amount + gateway_payment_fee_amount + gateway_refund_fee_amount
organizer_receivable_amount = max(retained_amount - total_fee_amount, 0)
organizer_liability_amount  = max(total_fee_amount - retained_amount, 0)
```

- **Đơn BTC hoàn bắt buộc:** phí nền tảng bằng 0. Phí thanh toán và phí hoàn trở thành nghĩa vụ của BTC (`organizer_liability_amount`).

*Bước 3: bù trừ trên toàn sự kiện*

```text
settlement_balance    = organizer_receivable_amount - organizer_liability_amount
payout_amount         = max(settlement_balance, 0)
remaining_debt_amount = max(-settlement_balance, 0)
```

---

## 2. Luồng chính

Luồng chính: sự kiện diễn ra bình thường, không có yêu cầu hoàn tiền đang chạy, số dư dương và admin chuyển khoản một lần đủ tiền.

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
    participant AN as Analytics Service
    participant DB as Analytics DB
    participant Scheduler as Settlement Scheduler
    participant NT as Notification Service
    actor Admin as Admin nền tảng
    actor Org as Ban tổ chức

    KF-)AN: ORDER_PAID của từng đơn
    AN->>DB: Ghi financial fact ORDER_PAID
    KF-)AN: ORDER_CANCELLED nếu có người mua hủy
    AN->>DB: Ghi financial fact ORDER_CANCELLED

    AN->>AN: Sự kiện đủ điều kiện, không còn doanh thu hoặc refund phát sinh
    AN->>DB: Tổng hợp facts theo order, sau đó theo sự kiện
    AN->>DB: Tạo settlement CALCULATED với payout_amount
    AN-)KF: SETTLEMENT_CALCULATED
    KF-)NT: Thông báo nội bộ cho admin

    Scheduler->>AN: Kiểm tra mốc D+3
    AN-->>NT: Nhắc admin kiểm tra báo cáo, idempotent

    Admin->>AN: Kiểm tra và phê duyệt
    AN->>DB: CALCULATED thành APPROVED
    AN-->>Org: Cho xem báo cáo đã duyệt

    Admin->>Admin: Chuyển khoản cho BTC ngoài hệ thống
    Admin->>AN: Ghi nhận số tiền, mã giao dịch ngân hàng, chứng từ
    AN->>DB: Khóa settlement, kiểm tra không có hold ACTIVE
    AN->>DB: Tạo settlement_payout, tính lại paid_amount
    AN->>DB: paid_amount bằng payout_amount, settlement PAID
    AN-)KF: SETTLEMENT_PAID
```

**Diễn giải từng bước**

1. **Ghi số liệu liên tục.** Mỗi khi có đơn được thanh toán, bị hủy hoặc được hoàn, Analytics ghi một financial fact. Fact chống trùng bằng `source_event_id`, lấy từ `event_id` của envelope.
2. **Lập quyết toán.** Khi sự kiện không còn khả năng phát sinh doanh thu hay hoàn tiền, Analytics tổng hợp theo từng đơn (bước 1 và 2 ở mục 1.4) rồi cộng lên cấp sự kiện (bước 3). Settlement được tạo ở trạng thái `CALCULATED` và phát `SETTLEMENT_CALCULATED` để báo admin.
3. **Nhắc việc.** Scheduler kiểm tra các mốc D+3, D+15 và chỉ tạo lời nhắc idempotent. Scheduler không tự duyệt hay ghi nhận chuyển khoản.
4. **Duyệt.** Admin kiểm tra số liệu và duyệt: `CALCULATED → APPROVED`. BTC xem được báo cáo đã duyệt.
5. **Giải ngân.** Admin chuyển khoản ngoài hệ thống, sau đó ghi nhận số tiền, `bank_trans_ref` và chứng từ. Analytics khóa settlement, kiểm tra không còn hold `ACTIVE`, tạo `settlement_payouts` và tính lại `paid_amount`. Đủ tiền thì settlement thành `PAID`.

---

## 3. Các trường hợp riêng

**3.1. Giải ngân nhiều lần**

- **Khi nào xảy ra:** hạn mức ngân hàng hoặc kế hoạch dòng tiền buộc phải chia nhỏ khoản chuyển.
- **Cách xử lý:** mỗi lần chuyển tạo một `settlement_payouts`. Trạng thái settlement đi theo `paid_amount`:
  - `APPROVED` khi `paid_amount = 0`;
  - `PARTIALLY_PAID` khi đã trả nhưng chưa đủ (phát `SETTLEMENT_PARTIALLY_PAID`);
  - `PAID` khi `paid_amount` bằng `payout_amount`.

  `bank_trans_ref` là duy nhất và tổng payout không được vượt `payout_amount`.
- **Kết quả:** không ghi nhận một giao dịch ngân hàng hai lần, không trả thừa.

**3.2. Có đơn bị người mua hủy**

- **Khi nào xảy ra:** người mua hủy đơn và nền tảng giữ lại một phần tiền theo chính sách.
- **Cách xử lý:** BTC chỉ được tính trên `retained_amount`. Phí nền tảng, phí thanh toán và phí hoàn trừ vào phần này. Phần trợ giá của nền tảng bị loại khỏi đơn.
- **Kết quả:** khi phí lớn hơn `retained_amount`, phần thiếu thành nghĩa vụ của BTC và được bù trừ ở cấp sự kiện.

*Ví dụ minh họa:* đơn 1.000.000đ, người mua hủy và được hoàn 70%, nên `retained_amount = 300.000đ`. Giả sử tổng phí là 80.000đ. Khi đó BTC nhận 220.000đ từ đơn này và nghĩa vụ bằng 0.

**3.3. BTC hoàn tiền bắt buộc (hủy suất, hủy sự kiện, bồi hoàn)**

- **Khi nào xảy ra:** có `ORGANIZER_ORDER_REFUND_COMPLETED` cho đơn.
- **Cách xử lý:** BTC nhận 0 từ đơn đó, phí nền tảng bằng 0. Phí thanh toán ban đầu cùng phí của mọi lệnh hoàn thành công trên đơn trở thành nghĩa vụ của BTC. Analytics phân loại theo `reason_type` và `source_type` trên event, không dựa vào `order_status`. Vì vậy đơn bồi hoàn (`ORGANIZER_COMPENSATION`) vẫn được tính là BTC hoàn tiền dù `order_status` không đổi.
- **Kết quả:** BTC chịu chi phí của việc hủy hoặc bồi hoàn do mình quyết định.

**3.4. Đơn vừa bị người mua hủy vừa được BTC hoàn bổ sung**

- **Khi nào xảy ra:** người mua đã hủy và được hoàn một phần, sau đó BTC hủy suất và hoàn nốt phần còn lại.
- **Cách xử lý:** cùng `order_id` có cả fact `ORDER_CANCELLED` và `ORGANIZER_REFUND_COMPLETED`. Fact của BTC được ưu tiên: không cộng `retained_amount` vào doanh thu BTC, không thu phí nền tảng, và ghi nghĩa vụ từ phí thanh toán cùng tổng phí mọi lệnh hoàn. Fact cũ vẫn được giữ để audit.
- **Kết quả:** đơn được phân loại cuối cùng theo kết quả của BTC, không bị tính hai lần.

**3.5. Hoàn tiền tự động do thanh toán về trễ**

- **Khi nào xảy ra:** IPN thành công tới sau khi đơn đã bị hủy do hết hạn giữ chỗ (xem [01-ticket-reservation.md](01-ticket-reservation.md), trường hợp 3.18).
- **Cách xử lý:** đây là sự cố kỹ thuật của nền tảng. Giao dịch không ghi doanh thu, không thu phí nền tảng, và nền tảng tự chịu cả phí thu lẫn phí hoàn.
- **Kết quả:** BTC không bị ghi nợ vì lỗi không thuộc về mình.

**3.6. Số dư âm: phát sinh công nợ**

- **Khi nào xảy ra:** tổng nghĩa vụ phí lớn hơn tổng số BTC được nhận, ví dụ khi hủy cả sự kiện.
- **Cách xử lý:** settlement vẫn được tạo `CALCULATED` nhưng `payout_amount = 0`. Analytics tạo `organizer_debts` trạng thái `UNPAID` bằng phần âm và phát `ORGANIZER_DEBT_CREATED`. Sau khi duyệt, settlement giữ `APPROVED` và không có payout.
- **Kết quả:** công nợ được theo dõi riêng. Hệ thống **không** tự cấn trừ công nợ này vào quyết toán của sự kiện khác.

**3.7. BTC thanh toán công nợ**

- **Khi nào xảy ra:** BTC có công nợ `UNPAID` và đã chuyển khoản trả nợ.
- **Cách xử lý:**
  1. BTC xem công nợ và mã DEBT, tự chuyển khoản ngoài hệ thống.
  2. BTC nhập số tiền, mã giao dịch ngân hàng và tải chứng từ lên. Analytics lưu chứng từ vào MinIO và tạo bản ghi thanh toán `PENDING_VERIFICATION`.
  3. Kế toán đối chiếu sao kê ngân hàng:
     - **Khớp:** thanh toán thành `VERIFIED`, công nợ thành `PAID`, ghi `verified_by`, `verified_at` và phát `ORGANIZER_DEBT_PAID`;
     - **Không tìm thấy hoặc không khớp:** thanh toán thành `REJECTED`, công nợ giữ `UNPAID`, trả lý do để BTC gửi lại.
- **Kết quả:** chứng từ BTC tải lên không tự làm giảm nợ. Chỉ kế toán hoặc admin tài chính mới xác nhận được.
- **Ràng buộc an toàn:**
  - `bank_trans_ref` là duy nhất;
  - Số tiền phải bằng đúng số nợ còn lại, chưa hỗ trợ trả nợ một phần;
  - Bản ghi `VERIFIED` không được sửa hay xóa;
  - Xác nhận nhầm chưa có flow đảo ngược và phải xử lý theo quy trình vận hành riêng;
  - Mọi thao tác lưu người gửi, người xác minh, thời gian và audit log.

**3.8. Có yêu cầu hoàn tiền của BTC trong lúc quyết toán**

- **Khi nào xảy ra:** BTC gửi yêu cầu hoàn tiền (xem [03-organizer-refund-request.md](03-organizer-refund-request.md)) khi settlement đã tồn tại.
- **Cách xử lý:** mỗi nguyên nhân khóa là một bản ghi `settlement_holds` riêng, xác định bằng cặp `reason_type` và `reference_id` (duy nhất):

| Trạng thái settlement | Cách xử lý |
|---|---|
| `CALCULATED` | Tạo hold `ACTIVE`, chuyển `ON_HOLD` |
| `APPROVED`, chưa giải ngân | Ghi lịch sử thu hồi phê duyệt (người duyệt, thời điểm duyệt, thời điểm thu hồi, lý do, `refund_request_id`), chuyển `APPROVED → CALCULATED → ON_HOLD` trong cùng transaction |
| `ON_HOLD` | Thêm hold, giữ `ON_HOLD` |
| `PARTIALLY_PAID`, `PAID` | Từ chối yêu cầu hoàn tiền |

- **Kết quả:** gỡ một hold không làm mất các hold khác. Settlement chỉ về `CALCULATED` khi không còn hold `ACTIVE` và Analytics đã tính lại số liệu. Phê duyệt đã bị thu hồi không tự có hiệu lực lại, kể cả khi số tiền không đổi, nên admin phải duyệt lại.

**3.9. Hoàn tiền hàng loạt kết thúc**

- **Khi nào xảy ra:** Analytics nhận `REFUND_BATCH_COMPLETED`.
- **Cách xử lý:** Analytics gỡ hold của request và thử lập quyết toán:
  - Còn suất đang bán hoặc còn refund khác chưa xong: chỉ giữ facts, chưa tạo settlement hay công nợ;
  - Không còn gì phát sinh: lập settlement ngay, không chờ mốc D+3.
- **Kết quả:** sự kiện bị hủy toàn bộ được chốt sớm nhất có thể.

**3.10. Refund batch cần admin can thiệp**

- **Khi nào xảy ra:** Analytics nhận `REFUND_BATCH_ACTION_REQUIRED`.
- **Cách xử lý:** hold của request tiếp tục `ACTIVE`. Analytics không dùng sự kiện `REFUND_FAILED` cấp lệnh của Payment để thay đổi hold.
- **Kết quả:** settlement giữ `ON_HOLD` cho tới khi batch `COMPLETED`.

**3.11. Ghi nhận giải ngân khi không đủ điều kiện**

- **Khi nào xảy ra:** admin ghi nhận chuyển khoản trong lúc còn hold `ACTIVE`, khi Catalog còn yêu cầu hoàn tiền chưa kết thúc, hoặc khi Catalog không phản hồi.
- **Cách xử lý:** Analytics từ chối ghi nhận payout.
- **Kết quả:** không thể đánh dấu đã trả tiền cho BTC khi trạng thái hoàn tiền chưa rõ. `ON_HOLD` chỉ có hiệu lực trong Tickeasy và không ngăn được một lệnh chuyển khoản thực hiện trực tiếp ngoài hệ thống.

**3.12. Quá hạn mà chưa giải ngân**

- **Khi nào xảy ra:** đến mốc D+15 mà settlement chưa được giải ngân.
- **Cách xử lý:** scheduler tạo cảnh báo idempotent cho admin.
- **Kết quả:** admin được nhắc, không có thao tác tài chính tự động nào.

**3.13. Sự kiện Kafka trùng hoặc lỗi**

- **Khi nào xảy ra:** message bị giao lại, sai schema hoặc liên tục làm consumer lỗi.
- **Cách xử lý:** mỗi `source_event_id` chỉ tạo một fact. Message lỗi đi qua retry topic rồi DLQ, giữ nguyên `event_id` khi phát lại. Analytics không consume trực tiếp các sự kiện cấp lệnh của Payment (`REFUND_SUCCEEDED`, `REFUND_FAILED`, `REFUND_RETRY_SCHEDULED`, `REFUND_STATUS_UNKNOWN`).
- **Kết quả:** số liệu quyết toán không bị ghi trùng.

---

## 4. Tóm tắt trạng thái

| Settlement | Ý nghĩa |
|---|---|
| `CALCULATED` | Đã tính, chờ duyệt |
| `ON_HOLD` | Có ít nhất một hold `ACTIVE`, không được duyệt hay giải ngân |
| `APPROVED` | Admin đã duyệt; vẫn có thể bị thu hồi nếu chưa giải ngân |
| `PARTIALLY_PAID` | Đã giải ngân một phần |
| `PAID` | Đã giải ngân đủ |

| Công nợ BTC | Thanh toán công nợ |
|---|---|
| `UNPAID → PAID` khi kế toán xác nhận đã trả đủ | `PENDING_VERIFICATION → VERIFIED` hoặc `REJECTED` |

---

## 5. Đối chiếu với code

> Đối chiếu ngày 18/12/2026 trên nhánh `main` (commit `5b2f079`). Mục này chỉ ghi những chỗ code khác thiết kế. Các bước không được nhắc tới đã khớp với nội dung ở trên, gồm:
> - Ghi financial fact, tính và duyệt settlement, hold và thu hồi phê duyệt;
> - Giải ngân nhiều lần với `bank_trans_ref` duy nhất và chặn trả vượt;
> - Công nợ, nộp chứng từ lên MinIO (`TransferProofStorage`), xác minh hoặc từ chối.

**5.1. Chưa triển khai hoặc chưa nối xong**

| Vấn đề | Chi tiết | Hệ quả |
|---|---|---|
| Sự kiện từng có yêu cầu hoàn tiền được duyệt bị kẹt | Cả `SettlementCalculationServiceImpl.tryCalculateIfEligible` lẫn `AdminSettlementServiceImpl.approve` đều hỏi Catalog qua `CheckEventPendingRefunds`. Request của BTC không bao giờ rời `APPROVED` (xem [03-organizer-refund-request.md](03-organizer-refund-request.md)) | Trường hợp 3.3, 3.6 và 3.9: sự kiện không được lập quyết toán, và quyết toán đã lập cũng không duyệt được. BTC không nhận tiền, công nợ không được tạo |

**5.2. Khác thiết kế nhưng vẫn xử lý được**

| Điểm | Thiết kế | Code hiện tại |
|---|---|---|
| Thời điểm lập quyết toán | Khi không còn doanh thu hay refund phát sinh | `SettlementScheduler` chạy 5 phút một lần và lập quyết toán khi mọi suất đã kết thúc hoặc bị hủy, Booking không còn cancellation hay batch đang chạy, và Catalog không còn yêu cầu chưa xong. `REFUND_BATCH_COMPLETED` cũng kích hoạt cùng phép kiểm tra này |
| Mốc D+3 và D+15 | Ngày lịch | Tính theo ngày làm việc và lấy từ tham số hệ thống. D+3 tính từ lúc lập quyết toán. D+15 là hạn giải ngân `payoutDueAt`, tính từ lúc suất cuối kết thúc |
| Điều kiện duyệt | Không còn hold | Ngoài hold, còn từ chối khi có fact mới ghi sau lần tính gần nhất. Lỗi trả về: `ANALYTICS_SETTLEMENT_HAS_PENDING_REFUNDS` hoặc `ANALYTICS_SETTLEMENT_NOT_APPROVABLE` |
| Ghi nhận giải ngân | Kiểm tra lại Catalog | Chỉ kiểm tra không có hold `ACTIVE`; Catalog được kiểm tra ở bước duyệt. Trả vượt thì báo `ANALYTICS_SETTLEMENT_PAYOUT_EXCEEDS_DUE`, trùng mã ngân hàng thì báo `ANALYTICS_SETTLEMENT_PAYOUT_REF_TAKEN` |
| Thanh toán công nợ | BTC tự gửi | Ngoài BTC tự gửi, admin cũng có thể ghi nhận thay (`AdminDebtServiceImpl.recordPayment`), nhưng khoản này vẫn phải qua bước xác minh. Mỗi khoản nợ chỉ có một lần gửi đang chờ xác minh |
