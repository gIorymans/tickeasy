# Luồng yêu cầu hoàn tiền từ ban tổ chức

> Tài liệu mô tả cách ban tổ chức yêu cầu hoàn tiền toàn bộ cho một suất diễn hoặc một sự kiện, quy trình admin phê duyệt và cách khởi tạo saga hoàn tiền giữa các service.

---

## 1. Phạm vi và nguyên tắc

**1.1. Đơn vị xử lý**

Suất diễn là đơn vị xử lý cơ bản. Yêu cầu áp dụng cho toàn bộ sự kiện được khai triển thành danh sách các suất thuộc sự kiện và dùng chung một `refund_request_id`.

Yêu cầu không phụ thuộc vào trạng thái check-in hoặc thời điểm tổ chức. Ban tổ chức có thể đề nghị hoàn tiền khi suất chưa diễn, đang diễn hoặc đã hoàn thành. Việc hoàn tiền không tự động thay đổi lịch sử tổ chức:

- Lý do `SESSION_CANCELLED`, `EVENT_CANCELLED` hoặc `EVENT_INTERRUPTED` có thể chuyển suất bị ảnh hưởng sang `CANCELLED` và vô hiệu hóa các vé chưa sử dụng;
- Lý do `ORGANIZER_COMPENSATION` giữ nguyên trạng thái tổ chức hiện tại, kể cả `COMPLETED`, và trạng thái check-in để bảo toàn lịch sử;
- Mọi trường hợp đều hoàn 100% số tiền người mua thực trả, không hỗ trợ tỷ lệ hoàn tùy chỉnh.

Booking phải tách `order_status` khỏi `refund_status`. Các lý do hủy suất hoặc sự kiện có thể chuyển `order_status` sang `CANCELLATION_PENDING` rồi `CANCELLED`; `ORGANIZER_COMPENSATION` chỉ chuyển `refund_status` sang `PENDING` rồi `FULLY_REFUNDED` và giữ nguyên `order_status`, vé cùng lịch sử check-in. Nếu order đã `CANCELLED` do buyer cancellation, refund bắt buộc không đổi lại `order_status` mà chỉ nâng `refund_status` từ `PARTIALLY_REFUNDED` lên `FULLY_REFUNDED` sau khi hoàn đủ.

Yêu cầu chỉ được tiếp nhận khi toàn bộ tiền bán vé thuộc phạm vi hoàn vẫn do nền tảng tạm giữ. Nếu settlement đã có bất kỳ payout thành công nào, kể cả chưa giải ngân đủ, sự kiện không còn áp dụng luồng hoàn tiền từ ban tổ chức trong phiên bản hiện tại.

**1.2. Điều kiện tiếp nhận**

Catalog Service tiếp nhận yêu cầu khi:

- Người gửi thuộc ban tổ chức sở hữu sự kiện và có quyền gửi yêu cầu;
- Phạm vi yêu cầu chứa ít nhất một suất diễn;
- Không tồn tại yêu cầu hoàn tiền chưa kết thúc có bất kỳ `session_id` giao với phạm vi yêu cầu mới;
- Analytics Service xác nhận settlement chưa có payout thành công, tức `paid_amount` bằng 0;
- Yêu cầu có lý do và nội dung thông báo cho người mua.

Catalog Service phải khai triển yêu cầu cấp sự kiện thành tập `session_ids` trước khi kiểm tra xung đột. Các request ở `PENDING_APPROVAL`, `APPROVED`, `PROCESSING` hoặc `ACTION_REQUIRED` được xem là chưa kết thúc; `REJECTED` và `COMPLETED` là trạng thái kết thúc. Catalog khóa các session theo thứ tự ổn định trong cùng transaction, kiểm tra giao của tập `session_ids`, rồi mới tạo request để hai yêu cầu đồng thời không thể chiếm cùng một suất.

Việc một vé đã check-in, một suất đã hoàn thành hoặc order đã được người mua hủy trước đó không phải điều kiện từ chối. Booking Service kiểm tra từng order khi chuẩn bị batch. Với order đã nhận một phần refund từ buyer cancellation, batch chỉ hoàn bổ sung phần còn thiếu để tổng refund thành công bằng `payable_amount`; với refund đang xử lý, item phải chờ kết quả hiện có trước khi tính phần bổ sung.

Khi yêu cầu được tiếp nhận, cách xử lý phụ thuộc vào tình trạng settlement:

- Nếu settlement chưa tồn tại, Catalog Service tiếp nhận yêu cầu và trạng thái yêu cầu hoàn tiền trong Catalog là nguồn kiểm tra để chặn giải ngân về sau;
- Nếu settlement ở `CALCULATED`, Analytics Service tạo hold `REFUND_REQUEST` tham chiếu `refund_request_id` và chuyển trực tiếp settlement sang `ON_HOLD`;
- Nếu settlement ở `APPROVED` và `paid_amount` bằng 0, Analytics Service thu hồi approval, chuyển settlement về `CALCULATED`, tạo hold rồi chuyển sang `ON_HOLD`. Approval cũ phải được giữ lại để audit nhưng không còn hiệu lực và admin phải duyệt lại settlement sau khi refund kết thúc;
- Nếu settlement đã ở `ON_HOLD`, Analytics Service thêm hold cho `refund_request_id` mới và giữ nguyên trạng thái; việc có nhiều request không làm mất các hold đã tồn tại;
- Nếu settlement ở `PARTIALLY_PAID`, `PAID` hoặc đã có payout thành công, Catalog Service từ chối tạo yêu cầu và không khởi tạo saga hoàn tiền.

Chỉ `CALCULATED` được chuyển trực tiếp sang `ON_HOLD`. Chuỗi chuyển trạng thái đối với settlement đã được duyệt là `APPROVED → CALCULATED → ON_HOLD`; Analytics Service phải thực hiện chuỗi này trong cùng transaction khóa settlement để không tồn tại khoảng thời gian settlement có thể được giải ngân bằng approval cũ. `ON_HOLD` tồn tại khi có ít nhất một hold đang `ACTIVE`, không phải là cờ thuộc riêng một refund request.

Khi tạo settlement hoặc xác nhận đã giải ngân, Analytics Service phải kiểm tra Catalog Service xem sự kiện có yêu cầu hoàn tiền chưa kết thúc hay không. Nếu Catalog Service không phản hồi, thao tác giải ngân phải bị từ chối để tránh chuyển tiền khi trạng thái hoàn tiền chưa được xác định.

Việc giải ngân được admin thực hiện thủ công ngoài hệ thống nên `ON_HOLD` chỉ có hiệu lực nghiệp vụ trên Tickeasy: cảnh báo admin, không cho xác nhận đã giải ngân và không cho settlement chuyển sang `PAID`. Trạng thái này không thể ngăn một giao dịch chuyển khoản được thực hiện trực tiếp bên ngoài hệ thống.

**1.3. Tạm dừng bán**

Ngay khi yêu cầu được tạo, Catalog Service tạm dừng bán các suất còn khả năng bán vé. Trạng thái tổ chức và lịch sử của các suất đã hoàn thành không bị thay đổi.

Nếu admin từ chối, hệ thống không tự mở bán lại. Ban tổ chức phải chủ động mở bán bằng một thao tác riêng.

**1.4. Cạnh tranh với buyer cancellation**

Sau khi yêu cầu được duyệt, refund batch của BTC và buyer cancellation có thể cùng gặp một order. Hai flow phải dùng chung quy tắc phân xử sau:

- Booking Service khóa order khi buyer tạo cancellation và khi worker xử lý refund item. Flow lấy được khóa sau phải đọc lại trạng thái mới trước khi tiếp tục;
- Buyer refund đang `PENDING` thì refund item của BTC chuyển sang `WAITING_EXISTING_REFUND`;
- Buyer refund đã `SUCCESS` thì BTC chỉ hoàn phần còn thiếu; nếu order đã nhận đủ `payable_amount` thì item hoàn tất mà không tạo refund mới;
- Buyer refund `FAILED` chỉ được chuyển sang `SUPERSEDED` trong cùng transaction Payment tạo refund BTC, để refund cũ không thể được retry song song;
- Payment Service khóa payment transaction và kiểm tra lại tổng refund `PENDING` hoặc `SUCCESS`; không chỉ tin vào số tiền còn thiếu do Booking Service gửi sang;
- Booking Service và Ticketing Service không được giả định thứ tự consume `ORGANIZER_REFUND_APPROVED`. Nếu Ticketing đã `VOIDED` vé do BTC hủy suất trước khi Booking xử lý event, yêu cầu chuẩn bị buyer cancellation đến sau phải trả về rằng order đang thuộc refund bắt buộc và không tạo buyer refund.

Với lý do làm suất hoặc sự kiện bị hủy, Ticketing Service phải xử lý idempotent cả vé `VALID` và vé `CANCELLATION_PENDING` chưa check-in thành `VOIDED`. Quy tắc này tránh để vé bị kẹt ở `CANCELLATION_PENDING` khi buyer refund thất bại và refund của BTC tiếp quản. Lý do `ORGANIZER_COMPENSATION` không áp dụng chuyển đổi này.

---

## 2. Trách nhiệm của các thành phần

| Thành phần | Trách nhiệm |
|---|---|
| Web App | Cho phép BTC gửi yêu cầu, admin duyệt và hai bên theo dõi trạng thái |
| API Gateway | Xác thực, truyền danh tính và định tuyến request |
| Catalog Service | Sở hữu yêu cầu hoàn tiền, tập session thuộc phạm vi, kiểm soát phạm vi giao nhau, trạng thái phê duyệt và trạng thái tạm dừng bán |
| Booking Service | Điều phối saga, xác định các order hợp lệ và tạo refund batch |
| Analytics Service | Xác nhận settlement chưa có payout, quản lý từng hold, thu hồi approval nếu cần và kiểm tra Catalog trước khi tạo hoặc chi trả settlement |
| Ticketing Service | Vô hiệu hóa vé chưa sử dụng khi lý do yêu cầu làm suất bị hủy |
| Notification Service | Gửi thông báo đã được phê duyệt và kết quả hoàn tiền cho người mua |
| Kafka | Phân phối sự kiện bất đồng bộ giữa các service |

---

## 3. Luồng gửi và phê duyệt yêu cầu

```mermaid
flowchart TD
    Organizer("Ban tổ chức")
    Admin("Admin nền tảng")
    Web("Web App")
    Gateway("API Gateway")
    Catalog("Catalog Service")
    CatalogDB[("Catalog DB")]
    Analytics("Analytics Service")
    Kafka("Kafka")
    Booking("Booking Service")
    Ticketing("Ticketing Service")

    Organizer -->|Chọn sự kiện hoặc các suất cần hoàn tiền| Web
    Web -->|Gửi yêu cầu hoàn tiền| Gateway
    Gateway -->|Chuyển yêu cầu và danh tính BTC| Catalog
    Catalog -->|Khai triển sự kiện thành tập session_ids| CatalogDB
    Catalog -->|Khóa session và từ chối nếu phạm vi giao request đang hoạt động| CatalogDB
    Catalog -->|Sinh refund_request_id và kiểm tra paid_amount| Analytics
    Analytics -->|Tạo hold, thu hồi approval nếu cần hoặc từ chối nếu đã payout| Catalog
    Catalog -->|Tạo PENDING_APPROVAL và tạm dừng bán| CatalogDB
    Catalog -->|Ghi outbox REFUND_REQUEST_SUBMITTED| CatalogDB
    Catalog -->|Trả refund_request_id| Gateway
    Gateway -->|Hiển thị trạng thái chờ duyệt| Web

    Admin -->|Xem và phê duyệt yêu cầu| Web
    Web -->|Gửi quyết định phê duyệt| Gateway
    Gateway -->|Chuyển quyết định| Catalog
    Catalog -->|Khóa request và kiểm tra PENDING_APPROVAL| CatalogDB
    Catalog -->|Cập nhật APPROVED và ghi outbox| CatalogDB
    Catalog -->|Phát ORGANIZER_REFUND_APPROVED| Kafka

    Kafka -->|Khởi tạo saga hoàn tiền| Booking
    Booking -->|Chuẩn bị refund batch và các item| Booking
    Kafka -->|Duy trì khóa quyết toán| Analytics
    Kafka -->|Cập nhật hiệu lực vé| Ticketing
    Ticketing -->|VOID vé VALID hoặc CANCELLATION_PENDING nếu suất bị hủy| Ticketing

    classDef actor fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px,color:#01579b;
    classDef gateway fill:#fff3e0,stroke:#ff9800,stroke-width:2px,color:#e65100;
    classDef service fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef data fill:#f3e5f5,stroke:#9c27b0,stroke-width:2px,color:#4a148c;
    classDef event fill:#eceff1,stroke:#607d8b,stroke-width:2px,color:#263238;

    class Organizer,Admin,Web actor;
    class Gateway gateway;
    class Catalog,Analytics,Booking,Ticketing service;
    class CatalogDB data;
    class Kafka event;
```

Các thay đổi trạng thái và outbox của Catalog Service phải nằm trong cùng transaction. Consumer xử lý event theo `event_id` để chống xử lý trùng. Catalog sinh `refund_request_id` trước khi gọi Analytics để hold được liên kết đúng request. Lời gọi kiểm tra tới Analytics Service phải trả về thành công trước khi Catalog Service tạo yêu cầu; nếu Analytics xác nhận `paid_amount` lớn hơn 0, hệ thống trả lỗi không đủ điều kiện hoàn tiền. Khi settlement ở `APPROVED`, Analytics phải khóa settlement, ghi nhận việc thu hồi approval rồi thực hiện `APPROVED → CALCULATED → ON_HOLD` trong cùng transaction. Nếu Catalog không thể lưu request sau khi Analytics đã tạo hold, Catalog phải gọi compensation idempotent để release đúng hold theo `refund_request_id`. Khi settlement chưa tồn tại, hệ thống không tạo sớm settlement và không lưu thêm hold trong Analytics Service.

Event lỗi schema, không hỗ trợ version hoặc liên tục làm consumer lỗi được chuyển qua retry topic rồi DLQ và phải giữ nguyên `event_id` khi replay. DLQ chỉ xử lý lỗi truyền nhận hoặc consumer; refund thất bại về nghiệp vụ phải được phản ánh bằng trạng thái item, batch và request.

Sau khi toàn bộ refund item hoàn tất thành công, Analytics Service release đúng hold theo `refund_request_id`. Analytics chỉ tính lại quyết toán và đưa settlement từ `ON_HOLD` về `CALCULATED` khi không còn hold `ACTIVE` nào khác. Nếu batch ở `ACTION_REQUIRED`, hold của request tiếp tục `ACTIVE` cho đến khi các item cần can thiệp được xử lý xong. Mọi settlement từng bị thu hồi approval phải được admin duyệt lại trước khi giải ngân.

---

## 4. Luồng từ chối và mở bán lại

```mermaid
---
config:
  theme: neutral
  look: classic
---
sequenceDiagram
    autonumber
    actor Organizer as Ban tổ chức
    actor Admin as Admin nền tảng
    participant Web as Web App
    participant Gateway as API Gateway
    participant Catalog as Catalog Service
    participant CatalogDB as Catalog DB
    participant Kafka as Kafka
    participant Analytics as Analytics Service

    Admin->>Web: Nhập lý do từ chối
    Web->>Gateway: POST reject refund request
    Gateway->>Catalog: Reject request
    Catalog->>CatalogDB: PENDING_APPROVAL thành REJECTED
    Catalog->>CatalogDB: Giữ nguyên trạng thái tạm dừng bán
    Catalog->>CatalogDB: Ghi outbox REFUND_REQUEST_REJECTED
    Catalog-->>Kafka: ORGANIZER_REFUND_REJECTED
    Kafka-->>Analytics: Yêu cầu đã bị từ chối
    Analytics->>Analytics: Release hold theo refund_request_id
    alt Không còn hold ACTIVE
        Analytics->>Analytics: ON_HOLD thành CALCULATED
    else Vẫn còn hold ACTIVE khác
        Analytics->>Analytics: Giữ settlement ON_HOLD
    end

    Organizer->>Web: Chọn mở bán lại
    Web->>Gateway: POST resume sales
    Gateway->>Catalog: Resume sessions
    Catalog->>CatalogDB: Kiểm tra quyền và trạng thái suất
    Catalog->>CatalogDB: Bỏ tạm dừng bán cho suất hợp lệ
    Catalog-->>Web: Mở bán lại thành công
```

---

## 5. Trạng thái yêu cầu

| Trạng thái | Ý nghĩa |
|---|---|
| `PENDING_APPROVAL` | BTC đã gửi, phạm vi session đã được giữ; settlement `CALCULATED` được hold trực tiếp, settlement `APPROVED` chưa payout bị thu hồi approval rồi mới được hold |
| `APPROVED` | Admin đã duyệt và saga hoàn tiền được khởi tạo |
| `REJECTED` | Admin từ chối; BTC phải tự mở bán lại nếu cần |
| `PROCESSING` | Refund batch đang được xử lý |
| `ACTION_REQUIRED` | Không còn item có thể tự động tiến triển nhưng vẫn còn item cần admin đối soát hoặc cho phép xử lý tiếp; settlement hold tiếp tục `ACTIVE` |
| `COMPLETED` | Tất cả item đã hoàn thành thành công |

Request giữ `APPROVED` trong lúc Booking chuẩn bị batch và chờ Analytics xác nhận nguồn tiền. Catalog chuyển request sang `PROCESSING` khi consume `REFUND_BATCH_PROCESSING_STARTED`, sang `ACTION_REQUIRED` khi consume `REFUND_BATCH_ACTION_REQUIRED`, trở lại `PROCESSING` khi consume `REFUND_BATCH_RETRY_STARTED`, và chỉ chuyển `COMPLETED` khi consume `REFUND_BATCH_COMPLETED`. `ACTION_REQUIRED` không phải trạng thái kết thúc và vẫn chặn request mới có phạm vi session giao nhau.

---

## 6. Hợp đồng sự kiện tối thiểu

Mọi domain event dùng chung envelope gồm `event_id`, `event_type`, `event_version`, `occurred_at`, `producer`, `correlation_id`, `causation_id` có thể null và `payload`. Bảng dưới chỉ liệt kê payload nghiệp vụ; consumer chống xử lý trùng theo `event_id` của envelope.

| Event | Producer | Consumer chính | Payload nghiệp vụ tối thiểu |
|---|---|---|---|
| `ORGANIZER_REFUND_APPROVED` | Catalog | Booking, Analytics, Ticketing | `refund_request_id`, `org_id`, `session_ids`, `reason_type`, `approved_at`, `fee_config_version` |
| `ORGANIZER_REFUND_REJECTED` | Catalog | Analytics, Notification hoặc read model | `refund_request_id`, `org_id`, `rejected_by`, `reason` |
| `REFUND_BATCH_PREPARED` | Booking | Analytics | `batch_id`, `refund_request_id`, số order, tổng refund mục tiêu và tổng phần tiền cần hoàn bổ sung tại thời điểm chuẩn bị |
| `REFUND_BATCH_PROCESSING_STARTED` | Booking | Catalog, read model | `batch_id`, `refund_request_id`, `started_at` |
| `REFUND_BATCH_ACTION_REQUIRED` | Booking | Catalog, Analytics, Notification hoặc read model | `batch_id`, `refund_request_id`, số item cần can thiệp và nhóm nguyên nhân |
| `REFUND_BATCH_RETRY_STARTED` | Booking | Catalog, read model | `batch_id`, `refund_request_id`, `manual_retry_count`, `started_at` |
| `REFUND_BATCH_COMPLETED` | Booking | Catalog, Analytics, Notification hoặc read model | `batch_id`, `refund_request_id`, tổng số item, tổng tiền hoàn và `completed_at` |

Event refund cấp lệnh do Payment phát chỉ được Booking consume. Catalog và Analytics chỉ nhận event cấp batch hoặc kết quả cấp order do Booking phát; Analytics không dùng `REFUND_FAILED` cấp lệnh để thay đổi hold.

---

## 7. Tác động tới thiết kế dữ liệu

Flow yêu cầu Catalog Service có nơi lưu yêu cầu hoàn tiền, danh sách suất thuộc phạm vi, lý do, quyết định của admin và audit fields. Bảng liên kết `refund_request_sessions` cần hỗ trợ khóa và kiểm tra một session không thuộc hai request chưa kết thúc; trạng thái tạm dừng bán cũng cần áp dụng được theo từng suất thay vì chỉ toàn bộ sự kiện.

`reason_type` phải được snapshot và truyền xuyên suốt sang batch và item để Booking, Ticketing, read model và Analytics áp dụng đúng quy tắc. Không consumer nào được suy ra việc order bị hủy chỉ từ `refund_status=FULLY_REFUNDED`.

Catalog Service tiếp tục là nguồn sự thật của yêu cầu hoàn tiền. Analytics Service cần `settlement_holds` để lưu từng nguyên nhân giữ settlement với `reason_type`, `reference_id`, trạng thái `ACTIVE` hoặc `RELEASED`, thời điểm tạo và thời điểm release. Cặp `reason_type` và `reference_id` phải duy nhất để thao tác hold/release idempotent. Quy trình tạo settlement và ghi nhận payout phải kiểm tra Catalog và không được thực hiện khi còn hold `ACTIVE`. Analytics Service phải lưu lịch sử approval bị thu hồi, tối thiểu gồm người duyệt trước đó, thời điểm duyệt, thời điểm thu hồi, lý do và `refund_request_id` kích hoạt việc thu hồi; không được xóa hoặc ghi đè dấu vết approval cũ.

Cấu hình phí cần tách tỷ lệ phí thanh toán và tỷ lệ phí refund, có version hoặc thời điểm hiệu lực để Payment Service snapshot đúng cấu hình được áp dụng.
