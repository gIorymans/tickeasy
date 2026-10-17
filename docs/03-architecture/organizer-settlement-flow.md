# Luồng quyết toán và công nợ ban tổ chức

> Tài liệu mô tả cách Analytics Service tính quyết toán theo sự kiện, xử lý các khoản hoàn tiền, ghi nhận công nợ và xác minh việc ban tổ chức thanh toán công nợ bằng chuyển khoản.

---

## 1. Phạm vi và nguyên tắc

**1.1. Một quyết toán cho mỗi sự kiện**

Mỗi sự kiện có một settlement chính. Huỷ toàn bộ sự kiện được xử lý như nhiều suất hoàn tiền cùng tham chiếu về settlement này. Nếu một số suất vẫn tổ chức bình thường, settlement đồng thời chứa doanh thu của các suất đó và các khoản hoàn của những suất được chọn.

**1.2. Số liệu tạm tính và số liệu được chốt**

Analytics Service ghi `ORDER_PAID`, `ORDER_CANCELLED`, `ORGANIZER_REFUND_COMPLETED` và refund hệ thống đã xác nhận vào `settlement_financial_facts` trước khi lập settlement. Nếu settlement đã tồn tại trong lúc refund chạy thì phải ở `ON_HOLD`; nếu chưa tồn tại thì Catalog Service giữ trạng thái yêu cầu refund để chặn việc lập settlement và giải ngân. Admin chỉ được duyệt khi không còn cancellation hoặc refund chưa được xử lý dứt điểm.

Analytics phân loại tài chính bằng `reason_type` và `source_type` trên event kết quả, không suy ra nguyên nhân từ `order_status`. `ORGANIZER_COMPENSATION` có thể làm order `FULLY_REFUNDED` trong khi `order_status` vẫn giữ nguyên; đây vẫn là kết quả organizer refund khi tính settlement.

Chỉ settlement `CALCULATED` được chuyển trực tiếp sang `ON_HOLD`. Nếu settlement đang `APPROVED`, chưa có payout thành công và phát sinh refund hoặc tranh chấp mới, Analytics Service phải thu hồi approval, chuyển `APPROVED → CALCULATED → ON_HOLD` trong cùng transaction khóa settlement và giữ nguyên lịch sử approval để audit. Approval đã thu hồi không được dùng để giải ngân; sau khi settlement được tính lại, admin phải duyệt lại số liệu mới. Settlement `PARTIALLY_PAID` hoặc `PAID` không được chuyển sang `ON_HOLD` trong phiên bản hiện tại.

`ON_HOLD` được suy ra từ các bản ghi `settlement_holds`, không thuộc riêng một request. Mỗi nguyên nhân có `reason_type` và `reference_id` riêng; release một nguyên nhân không làm mất các hold khác. Settlement chỉ trở về `CALCULATED` sau khi không còn hold `ACTIVE` và Analytics đã tính lại số liệu.

`REFUND_BATCH_COMPLETED` chỉ xác nhận batch của phạm vi suất được chọn đã hoàn tất. Analytics dùng event này để thử lập settlement: nếu vẫn còn suất hoạt động hoặc refund khác chưa hoàn tất thì chỉ giữ financial facts; nếu không còn khả năng phát sinh doanh thu hoặc refund thì tạo settlement ngay, không chờ mốc D+3.

**1.3. Giải ngân nhiều lần**

Một settlement có thể có nhiều `settlement_payouts` vì hạn mức ngân hàng hoặc kế hoạch dòng tiền. Chỉ payout đã được xác nhận thành công mới được cộng vào `paid_amount`.

```text
paid_amount = tổng amount của settlement_payouts thành công
remaining_payout_amount = payout_amount - paid_amount
```

Settlement giữ `APPROVED` khi `paid_amount` bằng 0, chuyển `PARTIALLY_PAID` khi `paid_amount` lớn hơn 0 nhưng nhỏ hơn `payout_amount`, và chuyển `PAID` khi hai giá trị bằng nhau. Tổng payout thành công không được vượt `payout_amount`. Sau payout thành công đầu tiên, organizer refund mới bị từ chối trong phiên bản hiện tại; trường hợp hoàn tiền sau giải ngân thuộc flow công nợ khác chưa nằm trong phạm vi tài liệu này.

**1.4. Mốc D+3 và D+15**

D+3 và D+15 là mốc nhắc việc, không phải điều kiện cứng để tạo settlement:

- D+3 nhắc admin kiểm tra báo cáo quyết toán;
- D+15 cảnh báo quyết toán chưa được giải ngân;
- Sự kiện có toàn bộ suất được hoàn có thể được chốt ngay sau khi tất cả refund batch hoàn tất;
- Scheduler chỉ tạo thông báo idempotent, không tự phê duyệt hoặc ghi nhận chuyển khoản.

---

## 2. Thành phần số tiền quyết toán

**2.1. Snapshot tài chính**

| Khoản mục | Nguồn dữ liệu |
|---|---|
| Doanh thu gộp, giảm giá và tiền thực trả | Snapshot trên `ORDER_PAID` |
| Nguồn tài trợ voucher | `organizer_discount_amount` và `platform_discount_amount` trên order |
| Kết quả người mua hủy order | `ORDER_CANCELLED` từ Booking Service |
| Kết quả hoàn bắt buộc theo order, gồm phần hoàn bổ sung và tổng phí refund | `ORGANIZER_ORDER_REFUND_COMPLETED` từ Booking Service |
| Phí nền tảng | Snapshot trên order item |
| Phí thanh toán | Snapshot trên payment transaction thành công |

Analytics không truy vấn lại voucher, policy hoặc service nguồn khi lập settlement.

**2.2. Tổng hợp theo order**

```text
order không bị hủy:
    organizer_base_amount = payable_amount + platform_discount_amount

người mua hủy order:
    organizer_base_amount = retained_amount

BTC hoàn tiền bắt buộc do hủy hoặc bồi hoàn:
    organizer_base_amount = 0
```

Nếu order đã có buyer cancellation trước khi BTC hủy suất, hủy sự kiện hoặc bồi hoàn, `ORGANIZER_REFUND_COMPLETED` là kết quả phân loại cuối. Analytics không cộng `retained_amount` của buyer cancellation vào doanh thu BTC, không thu phí nền tảng cho order và ghi nghĩa vụ BTC từ phí thanh toán cùng tổng phí của mọi lệnh refund thành công trên order. Quy tắc này dựa trên nguồn và lý do refund, không yêu cầu `order_status=CANCELLED`.

Trợ giá nền tảng chỉ được cộng cho order không có cancellation hoàn tất hoặc organizer refund hoàn tất. Người mua chủ động hủy thì phí nền tảng, phí thanh toán và phí refund được trừ từ `retained_amount`; phần còn lại mới là doanh thu BTC. Nếu các phí này vượt `retained_amount`, phần thiếu trở thành `organizer_liability_amount`. Khi BTC hoàn tiền bắt buộc do hủy hoặc bồi hoàn, phí nền tảng bằng 0, còn phí thanh toán và phí refund trở thành `organizer_liability_amount`.

```text
buyer cancellation:
    total_fee_amount = platform_fee_amount
        + gateway_payment_fee_amount
        + gateway_refund_fee_amount
    organizer_receivable_amount = max(retained_amount - total_fee_amount, 0)
    organizer_liability_amount = max(total_fee_amount - retained_amount, 0)
```

**2.3. Bù trừ cấp sự kiện**

Nghĩa vụ phí do BTC hủy suất hoặc sự kiện được bù trừ với số tiền BTC được nhận trong cùng settlement:

```text
settlement_balance = organizer_receivable_amount - organizer_liability_amount
payout_amount = max(settlement_balance, 0)
remaining_debt_amount = max(-settlement_balance, 0)
```

Chỉ `remaining_debt_amount` lớn hơn 0 mới tạo `organizer_debts`. Hệ thống không dùng khoản debt còn lại của sự kiện này để tự động cấn trừ với settlement của sự kiện khác.

---

## 3. Luồng tính và duyệt settlement

```mermaid
---
config:
  theme: neutral
  look: classic
---
sequenceDiagram
    autonumber
    participant Kafka as Kafka
    participant Catalog as Catalog Service
    participant Analytics as Analytics Service
    participant AnalyticsDB as Analytics DB
    participant Scheduler as Settlement Scheduler
    participant Notification as Notification Service
    actor Admin as Admin nền tảng
    actor Organizer as Ban tổ chức

    Kafka-->>Analytics: ORDER_PAID và các snapshot tài chính
    Analytics->>AnalyticsDB: Ghi ORDER_PAID financial fact
    Kafka-->>Analytics: ORDER_CANCELLED nếu người mua hủy order
    Analytics->>AnalyticsDB: Ghi ORDER_CANCELLED financial fact
    Catalog->>Analytics: Kiểm tra giải ngân khi tiếp nhận refund request
    alt Settlement đang CALCULATED
        Analytics->>AnalyticsDB: Tạo hold ACTIVE và chuyển CALCULATED thành ON_HOLD
    else Settlement đang APPROVED và paid_amount bằng 0
        Analytics->>AnalyticsDB: Ghi lịch sử thu hồi approval
        Analytics->>AnalyticsDB: APPROVED thành CALCULATED, tạo hold rồi ON_HOLD
    else Settlement đang ON_HOLD
        Analytics->>AnalyticsDB: Thêm hold ACTIVE và giữ ON_HOLD
    else Settlement PARTIALLY_PAID hoặc PAID
        Analytics-->>Catalog: Từ chối tiếp nhận refund request
    end
    Kafka-->>Analytics: ORGANIZER_REFUND_APPROVED
    Analytics->>AnalyticsDB: Duy trì ON_HOLD nếu settlement đã tồn tại

    loop Mỗi order hoàn bắt buộc đã nhận đủ payable_amount
        Kafka-->>Analytics: ORGANIZER_ORDER_REFUND_COMPLETED
        Analytics->>AnalyticsDB: Ghi ORGANIZER_REFUND_COMPLETED financial fact
        Analytics->>AnalyticsDB: Ghi nhận tổng phí refund và phân loại cuối của order
    end

    Kafka-->>Analytics: REFUND_BATCH_COMPLETED
    Analytics->>Analytics: Kiểm tra sự kiện đủ điều kiện settlement

    alt Còn suất hoạt động hoặc refund khác chưa hoàn tất
        Analytics->>AnalyticsDB: Giữ facts, chưa tạo settlement hoặc debt
    else Sự kiện đã đủ điều kiện settlement
        Analytics->>AnalyticsDB: Tổng hợp facts theo order, sau đó theo event
        Analytics->>AnalyticsDB: Tính settlement_balance
        alt settlement_balance lớn hơn hoặc bằng 0
            Analytics->>AnalyticsDB: Tạo hoặc tính lại settlement CALCULATED với payout_amount
        else settlement_balance nhỏ hơn 0
            Analytics->>AnalyticsDB: Tạo hoặc tính lại settlement CALCULATED, payout bằng 0
            Analytics->>AnalyticsDB: Tạo organizer_debt UNPAID bằng phần âm còn lại
            Analytics-->>Kafka: ORGANIZER_DEBT_CREATED
        end
        Analytics-->>Kafka: SETTLEMENT_CALCULATED
        Kafka-->>Notification: Tạo thông báo nội bộ cho admin
    end

    Scheduler->>Analytics: Kiểm tra mốc D+3 và D+15
    Analytics-->>Notification: Tạo lời nhắc idempotent nếu đến hạn

    Admin->>Analytics: Kiểm tra và phê duyệt settlement
    Analytics->>AnalyticsDB: CALCULATED thành APPROVED
    Analytics-->>Organizer: Cho phép xem báo cáo đã duyệt

    alt Có tiền cần giải ngân cho BTC
        loop Mỗi giao dịch chuyển khoản
            Admin->>Analytics: Ghi nhận số tiền, mã ngân hàng và chứng từ
            Analytics->>AnalyticsDB: Khóa settlement, kiểm tra không có hold ACTIVE
            Analytics->>AnalyticsDB: Tạo settlement_payout thành công
            Analytics->>AnalyticsDB: Tính lại paid_amount
            alt paid_amount nhỏ hơn payout_amount
                Analytics->>AnalyticsDB: Settlement thành PARTIALLY_PAID
            else paid_amount bằng payout_amount
                Analytics->>AnalyticsDB: Settlement thành PAID
            end
        end
    else Không có tiền giải ngân và còn công nợ BTC
        Analytics->>AnalyticsDB: Giữ settlement APPROVED, không tạo payout, debt UNPAID
    else Không có tiền giải ngân và không có công nợ
        Analytics->>AnalyticsDB: Giữ settlement APPROVED và không tạo payout
    end
```

`ORDER_CANCELLED` và `ORGANIZER_REFUND_COMPLETED` chỉ ghi một financial fact bất biến cho mỗi `source_event_id`; giá trị này chính là `event_id` của envelope. Analytics không consume trực tiếp `REFUND_SUCCEEDED`, `REFUND_FAILED`, `REFUND_RETRY_SCHEDULED` hoặc `REFUND_STATUS_UNKNOWN` của Payment. Booking chốt kết quả cấp order bằng `ORDER_CANCELLED` hoặc `ORGANIZER_ORDER_REFUND_COMPLETED`; Analytics chỉ dùng các event này để ghi fact và dùng `REFUND_BATCH_ACTION_REQUIRED` hoặc `REFUND_BATCH_COMPLETED` để quản lý hold. Khi cùng `order_id` có cả `ORDER_CANCELLED` và `ORGANIZER_REFUND_COMPLETED`, fact organizer có độ ưu tiên cao hơn để thay thế phần tiền giữ lại bằng doanh thu BTC bằng 0; các fact cũ vẫn được giữ nguyên để audit. `REFUND_BATCH_COMPLETED` kích hoạt kiểm tra điều kiện lập settlement, không trực tiếp tạo debt. Khi sự kiện đủ điều kiện, Analytics bù trừ toàn bộ nghĩa vụ phí với số tiền BTC được nhận trong cùng settlement; chỉ phần số dư âm còn lại mới tạo `organizer_debts` ở trạng thái `UNPAID`.

Event lỗi schema, không hỗ trợ version hoặc liên tục làm consumer lỗi được chuyển qua retry topic rồi DLQ và phải giữ nguyên `event_id` khi replay. DLQ không thay thế trạng thái `ACTION_REQUIRED` của lỗi refund nghiệp vụ.

Settlement đã `PARTIALLY_PAID` hoặc `PAID` không được thu hồi approval hay chuyển sang `ON_HOLD`. Phiên bản hiện tại từ chối tạo yêu cầu hoàn tiền mới khi settlement đã có bất kỳ payout thành công nào.

Khi refund request bị từ chối hoặc refund batch đã hoàn tất và không còn lỗi, Analytics release đúng hold theo `reason_type` và `reference_id`. Settlement chỉ chuyển từ `ON_HOLD` về `CALCULATED` nếu không còn hold `ACTIVE`. Kể cả khi số tiền không thay đổi, approval đã bị thu hồi không tự động có hiệu lực trở lại; admin phải duyệt lại trước khi settlement có thể được giải ngân.

---

## 4. Luồng thanh toán công nợ

Hệ thống không tự động cấn trừ công nợ vào các settlement tương lai. BTC thanh toán từng khoản công nợ bằng chuyển khoản và kế toán xác nhận thủ công.

```mermaid
---
config:
  theme: neutral
  look: classic
---
sequenceDiagram
    autonumber
    actor Organizer as Ban tổ chức
    actor Accountant as Kế toán Tickeasy
    participant Web as Web App
    participant Gateway as API Gateway
    participant Analytics as Analytics Service
    participant AnalyticsDB as Analytics DB
    participant Blob as MinIO
    participant Kafka as Kafka

    Organizer->>Web: Xem công nợ và mã DEBT
    Organizer->>Organizer: Chuyển khoản ngoài hệ thống
    Organizer->>Web: Nhập số tiền, mã ngân hàng và tải chứng từ
    Web->>Gateway: POST debt payment submission
    Gateway->>Analytics: Gửi thông tin thanh toán
    Analytics->>Blob: Lưu chứng từ
    Analytics->>AnalyticsDB: Tạo payment PENDING_VERIFICATION
    Analytics-->>Web: Đã tiếp nhận, chưa xác nhận thanh toán

    Accountant->>Web: Mở khoản chờ xác minh
    Accountant->>Accountant: Đối chiếu sao kê ngân hàng
    Accountant->>Gateway: Xác nhận hoặc từ chối
    Gateway->>Analytics: Verify debt payment

    alt Tiền đã vào tài khoản và thông tin khớp
        Analytics->>AnalyticsDB: Payment thành VERIFIED
        Analytics->>AnalyticsDB: Debt thành PAID
        Analytics->>AnalyticsDB: Ghi verified_by và verified_at
        Analytics-->>Kafka: ORGANIZER_DEBT_PAID
    else Không tìm thấy hoặc thông tin không khớp
        Analytics->>AnalyticsDB: Payment thành REJECTED
        Analytics->>AnalyticsDB: Debt giữ UNPAID
        Analytics-->>Web: Trả lý do từ chối để BTC gửi lại
    end
```

---

## 5. Kiểm soát an toàn công nợ

- Chỉ tài khoản kế toán hoặc admin tài chính được xác nhận tiền đã nhận;
- Chứng từ do BTC tải lên không tự động làm giảm công nợ;
- `bank_trans_ref` phải duy nhất để tránh ghi nhận cùng một giao dịch hai lần;
- Số tiền xác nhận phải bằng số công nợ còn lại trong phạm vi hiện tại;
- Bản ghi `VERIFIED` không được sửa hoặc xóa;
- Bản ghi xác nhận sai không có flow sửa hoặc đảo ngược trong phiên bản hiện tại và phải được xử lý theo quy trình vận hành riêng;
- Mọi thao tác lưu `submitted_by`, `verified_by`, thời gian và audit log;
- Thanh toán công nợ của BTC trong phiên bản hiện tại chỉ hỗ trợ trả đủ từng khoản debt, chưa hỗ trợ trả công nợ một phần. Quy tắc này không áp dụng cho payout của settlement, vốn hỗ trợ trạng thái `PARTIALLY_PAID`.

---

## 6. Trạng thái tài chính

**6.1. Settlement**

```mermaid
stateDiagram-v2
    [*] --> CALCULATED: Tạo khi đủ dữ liệu và không còn refund đang xử lý
    CALCULATED --> ON_HOLD: Có ít nhất một hold ACTIVE
    APPROVED --> CALCULATED: Thu hồi approval do phát sinh thay đổi tài chính
    ON_HOLD --> CALCULATED: Không còn hold ACTIVE và đã tính lại
    CALCULATED --> APPROVED: Admin duyệt số liệu
    APPROVED --> PARTIALLY_PAID: Payout thành công nhưng chưa đủ
    APPROVED --> PAID: Một payout đã giải ngân đủ
    PARTIALLY_PAID --> PARTIALLY_PAID: Payout bổ sung nhưng chưa đủ
    PARTIALLY_PAID --> PAID: Tổng payout đã đủ
    PAID --> [*]
```

Settlement có `payout_amount` bằng 0 được giữ ở `APPROVED` và không tạo payout. `APPROVED` không phải trạng thái kết thúc bất biến: nếu `paid_amount` bằng 0 và phát sinh refund hoặc tranh chấp mới, approval vẫn có thể bị thu hồi theo chuỗi `APPROVED → CALCULATED → ON_HOLD`. `PARTIALLY_PAID` và `PAID` không được mở lại cho organizer refund trong phiên bản hiện tại.

**6.2. Công nợ BTC**

```mermaid
stateDiagram-v2
    [*] --> UNPAID: Hệ thống ghi nhận nghĩa vụ BTC
    UNPAID --> PAID: Kế toán xác nhận thanh toán đủ
    PAID --> [*]
```

**6.3. Thanh toán công nợ**

```mermaid
stateDiagram-v2
    [*] --> PENDING_VERIFICATION: BTC gửi thông tin chuyển khoản
    PENDING_VERIFICATION --> VERIFIED: Kế toán xác nhận tiền đã vào tài khoản
    PENDING_VERIFICATION --> REJECTED: Không tìm thấy hoặc thông tin không khớp
    VERIFIED --> [*]
    REJECTED --> [*]
```

---

## 7. Hợp đồng sự kiện tối thiểu

Mọi domain event dùng chung envelope gồm `event_id`, `event_type`, `event_version`, `occurred_at`, `producer`, `correlation_id`, `causation_id` có thể null và `payload`. `event_id` của envelope là ID message duy nhất; ID của sự kiện bán vé trong payload được đặt tên `catalog_event_id` để tránh nhập nhằng. Bảng dưới chỉ liệt kê payload nghiệp vụ.

| Event | Producer | Consumer chính | Payload nghiệp vụ tối thiểu |
|---|---|---|---|
| `ORDER_PAID` | Booking | Analytics | `catalog_event_id`, `org_id`, `session_id`, snapshot suất diễn, `order_id`, `voucher_id`, `payment_transaction_id`, các khoản doanh thu, giảm giá, trợ giá, phí và `fee_config_version` |
| `ORDER_CANCELLED` | Booking | Ticketing, Analytics, Notification | `catalog_event_id`, `order_cancellation_id`, `order_id`, `order_status`, `refund_status`, snapshot voucher/policy, `refund_id`, `refunded_amount`, `total_refunded_amount`, `retained_amount`, phí và nguyên nhân |
| `REFUND_SUCCEEDED` | Payment | Booking | `org_id`, `session_id`, `order_id`, `refund_id`, `refund_request_id`, `refund_batch_id`, `source_type`, tiền hoàn, phí snapshot, nguyên nhân và `fee_config_version` |
| `ORGANIZER_ORDER_REFUND_COMPLETED` | Booking | Analytics, Notification | `catalog_event_id`, `org_id`, `session_id`, `order_id`, `order_status`, `refund_status`, `order_cancellation_id` nếu có, `refund_ids`, `refund_request_id`, `refund_batch_id`, `reason_type`, `source_type`, `target_refund_amount`, `previous_refunded_amount`, `additional_refunded_amount`, `total_refunded_amount`, toàn bộ phí snapshot và `fee_config_version` |
| `SETTLEMENT_CALCULATED` | Analytics | Notification, read model | `settlement_id`, `catalog_event_id`, `org_id`, tổng tiền và hạn giải ngân |
| `SETTLEMENT_APPROVED` | Analytics | Notification, read model | `settlement_id`, `approved_by`, `approved_at` |
| `SETTLEMENT_PARTIALLY_PAID` | Analytics | Notification, read model | `settlement_id`, `payout_id`, `paid_amount`, `remaining_payout_amount`, `bank_trans_ref` |
| `SETTLEMENT_PAID` | Analytics | Notification, read model | `settlement_id`, `payout_id`, `paid_amount`, `bank_trans_ref` |
| `ORGANIZER_DEBT_CREATED` | Analytics | Notification, read model | `debt_id`, `settlement_id`, `org_id`, `catalog_event_id`, `amount`, `reason` |
| `ORGANIZER_DEBT_PAID` | Analytics | Notification, read model | `debt_id`, `payment_id`, `amount`, `verified_at` |

---

## 8. Tác động tới thiết kế dữ liệu

`organizer_debt_payments` cần có trạng thái xác minh, đường dẫn chứng từ, người gửi, người xác minh và thời điểm xác minh. Phiên bản hiện tại chỉ cần ba trạng thái `PENDING_VERIFICATION`, `VERIFIED`, `REJECTED`.

Analytics Service cần `settlement_financial_facts` để lưu `ORDER_PAID`, `ORDER_CANCELLED`, `ORGANIZER_REFUND_COMPLETED` và refund hệ thống trước khi settlement tồn tại. `source_event_id` lấy từ `event_id` của envelope và phải duy nhất; fact đã ghi không được sửa hoặc xóa. Khi lập settlement, Analytics tổng hợp facts theo `order_id`, áp dụng độ ưu tiên của kết quả organizer refund rồi mới cộng lên `catalog_event_id`, không gọi lại Booking Service hoặc Payment Service.

Analytics Service cần lưu lịch sử approval của settlement thay vì chỉ giữ giá trị approval hiện tại. Mỗi lần thu hồi phải lưu tối thiểu `approved_by`, `approved_at`, `revoked_at`, `revoke_reason` và `refund_request_id`; bản ghi approval đã thu hồi là dữ liệu audit bất biến và không được dùng làm căn cứ giải ngân.

`settlement_payouts` phải cho phép nhiều bản ghi trên một settlement, có `amount`, `bank_trans_ref`, chứng từ, người ghi nhận và thời điểm xác nhận. `bank_trans_ref` phải duy nhất; Analytics khóa settlement khi ghi payout và bảo đảm tổng payout thành công không vượt `payout_amount`.

`settlement_holds` lưu `settlement_id`, `reason_type`, `reference_id`, trạng thái `ACTIVE` hoặc `RELEASED`, `created_at` và `released_at`. Cặp `reason_type`, `reference_id` phải duy nhất; thao tác release chỉ tác động đúng hold được tham chiếu và chỉ đưa settlement về `CALCULATED` khi không còn hold `ACTIVE`.
