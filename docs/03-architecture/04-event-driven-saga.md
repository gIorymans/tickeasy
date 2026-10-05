# Kiến trúc hướng sự kiện và Saga giao dịch

> Tài liệu thiết kế Kafka, partitioning, consumer group, Transactional Outbox, Idempotent Consumer và Saga cho chuỗi Reservation → Order → Payment → Ticket.

---

## 1. Nguyên tắc sự kiện

Kafka được dùng cho tích hợp bất đồng bộ, fan-out và replay; không đặt Kafka vào đường đồng bộ duy nhất của thao tác reserve. Delivery là at-least-once. Hệ thống không tuyên bố exactly-once end-to-end vì database và MoMo nằm ngoài Kafka transaction; thay vào đó mọi consumer tạo hiệu ứng nghiệp vụ idempotent.

Command mang ý định và có một handler chịu trách nhiệm; event mô tả sự thật đã xảy ra và có thể có nhiều consumer. Event không chứa secret/PII không cần thiết. Schema được quản lý qua Schema Registry, compatibility `BACKWARD`, version event tăng khi thay đổi không tương thích.

---

## 2. Topic, partition và consumer group

| Topic | Partition key | Producer | Consumer chính |
|---|---|---|---|
| `inventory.events.v1` | `reservation_id` | Inventory | Saga, Order, analytics |
| `order.events.v1` | `order_id` | Order | Saga, Notification, Settlement |
| `payment.events.v1` | `order_id` | Payment | Saga, Settlement |
| `ticket.events.v1` | `order_id` | Ticket | Notification, Check-in projection |
| `checkin.events.v1` | `show_id` | Check-in | Realtime counter, Reporting |
| `refund.commands.v1` | `payment_id` | Saga/Settlement | Payment group |
| `notification.commands.v1` | `recipient_id` | Domain services | Email/SMS groups |
| `*.dlq.v1` | key gốc | Retry handler | Operator/replay tool |

Các event ảnh hưởng Saga dùng `order_id` để giữ thứ tự trong một order. Inventory event độc lập có thể dùng `reservation_id`; nếu cần strict ordering toàn suất diễn thì consumer kiểm tra aggregate version thay vì ép mọi traffic của show vào một partition. Check-in dùng `show_id` để counter tuần tự; show quá lớn có thể shard key và aggregate hai tầng.

Số partition khởi đầu được tính từ throughput đo được, headroom 2–3 lần và số consumer tối đa dự kiến. Tăng partition có thể thay đổi mapping key nên consumer không phụ thuộc thứ tự lịch sử giữa partition. Consumer group tách theo chức năng; instance trong cùng group không vượt số partition hữu dụng. Autoscale bằng KEDA theo lag và processing time, có max instance để không đánh sập database downstream.

---

## 3. Transactional Outbox

**3.1. Ghi local transaction**

Trong cùng transaction database, service cập nhật aggregate và insert `outbox_events` với event ID duy nhất. Publisher đọc row chưa gửi bằng `FOR UPDATE SKIP LOCKED`, publish Kafka với `acks=all`, rồi đánh dấu published. Nếu crash sau publish trước mark, message được gửi lại và consumer phải khử trùng.

Outbox publisher có thể dùng polling ở MVP; CDC/Debezium là lựa chọn khi throughput tăng. Dù dùng cách nào, event chỉ được coi là phát sinh sau local transaction commit. Outbox có index trên trạng thái/thời gian, partition và archive để tránh phình bảng.

```mermaid
---
config:
  layout: dagre
  theme: neutral
  look: classic
  flowchart:
    nodeSpacing: 100
    rankSpacing: 80
    curve: basis
    diagramPadding: 20
    wrappingWidth: 180
---
flowchart LR
    API("Domain command")
    TX("Local DB transaction")
    Aggregate[("Aggregate rows")]
    Outbox[("Outbox events")]
    Publisher("Outbox Publisher")
    Kafka[("Kafka")]
    Consumer("Idempotent Consumer")
    Inbox[("Processed messages")]
    Target[("Target aggregate")]

    API --> TX
    TX --> Aggregate
    TX --> Outbox
    Outbox --> Publisher --> Kafka --> Consumer
    Consumer --> Inbox
    Consumer --> Target

    classDef client fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px,color:#01579b;
    classDef service fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef data fill:#f3e5f5,stroke:#9c27b0,stroke-width:2px,color:#4a148c;
    class API client;
    class TX,Publisher,Consumer service;
    class Aggregate,Outbox,Kafka,Inbox,Target data;
```

**3.2. Idempotent consumer**

Consumer mở transaction, insert `(consumer_name, event_id)` vào inbox, áp dụng domain change và commit; duplicate vi phạm unique key thì acknowledge mà không chạy lại side effect. Offset chỉ commit sau database commit. Với external side effect như MoMo/email, tạo local command/outbox và worker dùng provider idempotency key; không giữ database transaction trong lúc gọi mạng.

Poison message retry theo exponential backoff có jitter và giới hạn lần; sau đó vào DLQ kèm lỗi, schema version và trace. Replay DLQ là thao tác audit được, vẫn đi qua inbox/idempotency.

---

## 4. Orchestrated Saga mua vé

**4.1. Luồng thành công**

```mermaid
---
config:
  layout: dagre
  theme: neutral
  look: classic
  sequence:
    actorMargin: 50
---
sequenceDiagram
    actor Buyer as Người mua
    participant I as Inventory
    participant S as Saga Orchestrator
    participant O as Order
    participant P as Payment
    participant M as MoMo
    participant T as Ticket

    Buyer->>I: Reserve(idempotency key, admission token)
    I-->>Buyer: Reservation HELD, expires_at
    I-->>S: ReservationHeld
    S->>O: CreateOrder(reservation snapshot)
    O-->>S: OrderCreated
    Buyer->>P: CreatePayment(order, remaining TTL)
    P->>M: Create payment intent
    M-->>P: Signed callback SUCCESS
    P-->>S: PaymentSucceeded
    S->>I: CommitReservation
    I-->>S: InventoryCommitted
    S->>T: IssueTickets
    T-->>S: TicketsIssued
    S->>O: ConfirmOrder
    O-->>Buyer: Order CONFIRMED
```

Saga state được lưu bền vững và mỗi command có `saga_id`, `step_id`, `attempt`. Orchestrator không dựa vào memory timer; deadline lưu DB và scheduler có thể takeover. Mọi step chấp nhận lặp. Order chỉ `CONFIRMED` sau khi inventory commit và ticket issue hoàn tất.

**4.2. Trạng thái Saga**

`RESERVED → ORDER_CREATED → PAYMENT_PENDING → PAYMENT_SUCCEEDED → INVENTORY_COMMITTED → TICKETS_ISSUED → COMPLETED`. Nhánh lỗi đi qua `COMPENSATING → COMPENSATED` hoặc `MANUAL_REVIEW`. Version optimistic ngăn hai worker tiến cùng Saga.

---

## 5. Compensation và trạng thái mơ hồ

| Điểm lỗi | Compensation/Recovery |
|---|---|
| Tạo order thất bại | Release reservation idempotent |
| Payment thất bại trước TTL | Giữ reservation đến TTL; cho retry tối đa theo nghiệp vụ |
| Reservation hết hạn chưa trả tiền | Expire order, release inventory |
| Payment thành công, commit inventory thất bại tạm thời | Retry có deadline; không phát ticket |
| Payment thành công nhưng inventory đã cấp lại | Tạo refund 100%, không đổi ghế; đánh dấu late payment |
| Inventory committed, issue ticket thất bại | Retry Ticket; nếu không khôi phục trong SLA thì manual review, không release đã bán tùy tiện |
| Ticket issued, confirm order timeout | Query theo idempotency; event replay xác nhận order |
| Callback payment trùng | Webhook inbox và unique gateway transaction trả kết quả cũ |

Compensation không phải rollback ACID và có thể thất bại. Mỗi compensation vì vậy có retry, deadline, alert và hàng đợi manual review. Với tiền đã thu, trạng thái không xác định phải được ưu tiên reconcile với MoMo; tuyệt đối không suy luận “timeout là thất bại”.

---

## 6. Timeout, retry và backlog

Retry chỉ áp dụng lỗi tạm thời và có exponential backoff, jitter, max attempts, retry budget. Validation/business conflict không retry. Consumer pause khi downstream circuit mở; không đọc rồi giữ message vô hạn trong memory. Kafka retention phải dài hơn thời gian outage mục tiêu cộng thời gian replay.

Backlog được phân cấp: payment/inventory/ticket là critical; notification/report là non-critical và dùng topic/group riêng. Alert dựa trên lag theo thời gian xử lý, không chỉ số message. Khi backlog critical tăng, KEDA scale consumer đến giới hạn an toàn; admission controller giảm đầu vào; nếu database saturation vẫn cao, hệ thống dừng nhận reservation mới cho show bị ảnh hưởng.

---

## 7. Kiểm chứng event-driven flow

Contract test xác nhận schema compatibility. Integration test chạy Kafka thật bằng container. Chaos test kill producer sau Kafka ack trước outbox mark để tạo duplicate; kill consumer trước offset commit; inject message đảo thứ tự, phiên bản cũ, poison payload và backlog lớn. Tiêu chí đạt là không duplicate side effect, state cuối hội tụ đúng, DLQ quan sát được và replay có audit.
