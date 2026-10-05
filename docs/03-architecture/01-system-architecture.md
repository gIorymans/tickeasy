# Kiến trúc tổng thể hệ thống Tickeasy

> Tài liệu xác định các thuộc tính chất lượng, ranh giới microservice, kiến trúc logic và cách hệ thống xử lý hai kiểu tải khác biệt: duyệt sự kiện thông thường và mở bán đột biến.

---

## 1. Mục tiêu và nguyên tắc

**1.1. Mục tiêu chất lượng**

| Thuộc tính | Mục tiêu thiết kế |
|---|---|
| Tính đúng | Overselling rate bằng 0; không phát vé hoặc hoàn tiền trùng |
| Hiệu năng | P95 API thông thường dưới 500 ms tại 1.000 concurrent users; admission và reserve được đo riêng |
| Sẵn sàng | Đường đọc sự kiện không phụ thuộc đường thanh toán; lỗi notification/report không chặn bán vé |
| Co giãn | Mở rộng độc lập gateway, waiting room, inventory, consumer và read model |
| Phục hồi | Không mất reservation/order đã xác nhận; sự kiện được replay; có reconciliation định kỳ |
| Bảo mật | Tenant isolation, least privilege, mã hóa PII, webhook có chữ ký và chống replay |

**1.2. Nguyên tắc thiết kế**

Mỗi service sở hữu dữ liệu của mình và không truy cập trực tiếp schema của service khác. Giao tiếp đồng bộ chỉ dùng khi caller cần quyết định ngay; tác vụ có thể trì hoãn dùng Kafka. Không coi Redis hay Kafka là nguồn sự thật tài chính. Mọi thay đổi quan trọng đều có idempotency key, version và audit trail. Backpressure được đặt trước tài nguyên khan hiếm thay vì để database tự sụp dưới tải.

Hệ thống chấp nhận eventual consistency cho tìm kiếm, dashboard, thông báo và trạng thái hiển thị không quyết định bán vé. Hệ thống yêu cầu strong consistency tại việc chiếm inventory, xác nhận payment, phát ticket và check-in online.

---

## 2. Phân rã miền và service

| Service | Trách nhiệm | Dữ liệu sở hữu | Đặc tính tải |
|---|---|---|---|
| Identity & Access | Tài khoản, phiên, OTP, RBAC/ABAC | User, credential, role, membership | Đều, nhạy cảm bảo mật |
| Organization | Hồ sơ pháp lý, nhân sự, phê duyệt BTC | Organization, membership projection | Thấp đến vừa |
| Event Catalog | Sự kiện, suất diễn, hạng vé, sơ đồ ghế, chính sách | Event, show, ticket type, seat map | Đọc cao, ghi thấp |
| Search | Tìm kiếm và lọc sự kiện | Search index/read model | Đọc rất cao, eventual |
| Waiting Room | Xếp hàng, admission token, bot/rate policy | Queue state ngắn hạn | Spike rất cao |
| Inventory | Availability, hold/release/commit | Inventory, seat state, reservation | Ghi tranh chấp rất cao |
| Order | Đơn và snapshot giá/thông tin mua | Order, order item | Giao dịch |
| Payment | Payment intent, webhook, refund, đối soát MoMo | Payment, refund, gateway event | I/O ngoài, retry |
| Ticket | Phát vé, khóa QR, vòng đời vé | Ticket, QR key metadata | Ghi theo payment; đọc cao |
| Check-in | Phiên soát vé, scan online/offline, đồng bộ | Check-in, device sync, conflict | Burst tại cổng |
| Notification | Email/SMS và template | Delivery, preference | Bất đồng bộ |
| Settlement | Ledger phí, hoàn tiền, báo cáo quyết toán | Immutable ledger, settlement | Batch và audit cao |
| Reporting | Dashboard và read model phân tích | Projection/warehouse | Eventual, truy vấn lớn |
| Saga Orchestrator | Điều phối workflow mua vé và compensation | Saga instance, step state | Bền vững, tuần tự theo order |

Các service Organization và Event Catalog có thể khởi đầu trong cùng một deployable nếu đội nhỏ, nhưng schema và module boundary phải độc lập để tách về sau. Inventory, Waiting Room, Payment và Check-in phải là deployable riêng vì mô hình tải và yêu cầu co giãn khác biệt.

---

## 3. Kiến trúc logic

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
flowchart TD
    Web("Web khách hàng và BTC")
    App("Ứng dụng check-in")
    CDN("CDN và WAF<br/>cache, bot protection")
    Gateway("API Gateway/BFF<br/>auth, quota, routing")
    Waiting("Virtual Waiting Room<br/>admission theo suất diễn")

    Identity("Identity & Access")
    Catalog("Event Catalog")
    Search("Search Service")
    Inventory("Inventory Service<br/>ticketing hot path")
    Order("Order Service")
    Payment("Payment Service")
    Ticket("Ticket Service")
    Checkin("Check-in Service")
    Saga("Saga Orchestrator")
    Notify("Notification Service")
    Settlement("Settlement Service")
    Report("Reporting Service")

    Redis[("Redis Cluster<br/>queue, rate, inventory hot state")]
    PG[("PostgreSQL clusters<br/>database per service")]
    Kafka[("Kafka<br/>domain events")]
    SearchDB[("OpenSearch<br/>catalog projection")]
    Object[("Object Storage<br/>media, export, backup")]
    MoMo("MoMo")

    Web --> CDN --> Gateway
    App --> Gateway
    Gateway --> Waiting
    Gateway --> Identity
    Gateway --> Catalog
    Gateway --> Search
    Waiting --> Inventory
    Gateway --> Order
    Gateway --> Ticket
    Gateway --> Checkin

    Waiting <--> Redis
    Inventory <--> Redis
    Inventory --> PG
    Identity --> PG
    Catalog --> PG
    Order --> PG
    Payment --> PG
    Ticket --> PG
    Checkin --> PG
    Settlement --> PG
    Saga --> PG

    Order <--> Saga
    Saga --> Inventory
    Saga --> Payment
    Saga --> Ticket
    Payment <--> MoMo

    Inventory <--> Kafka
    Order <--> Kafka
    Payment <--> Kafka
    Ticket <--> Kafka
    Checkin <--> Kafka
    Kafka --> Notify
    Kafka --> Settlement
    Kafka --> Report
    Kafka --> Search
    Search --> SearchDB
    Catalog --> Object

    classDef client fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px,color:#01579b;
    classDef gateway fill:#fff3e0,stroke:#ff9800,stroke-width:2px,color:#e65100;
    classDef service fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef data fill:#f3e5f5,stroke:#9c27b0,stroke-width:2px,color:#4a148c;
    classDef external fill:#eceff1,stroke:#607d8b,stroke-width:2px,color:#263238;

    class Web,App client;
    class CDN,Gateway,Waiting gateway;
    class Identity,Catalog,Search,Inventory,Order,Payment,Ticket,Checkin,Saga,Notify,Settlement,Report service;
    class Redis,PG,Kafka,SearchDB,Object data;
    class MoMo external;
```

---

## 4. Luồng yêu cầu và vùng cô lập lỗi

**4.1. Đường đọc**

Ảnh và tài nguyên tĩnh đi qua CDN. Danh sách/tìm kiếm dùng OpenSearch projection; chi tiết sự kiện cache tại CDN/Redis với TTL ngắn và invalidation bằng event. Vì vậy lượng người xem lớn không tạo tải lên database inventory. Availability hiển thị là gần đúng; quyết định cuối chỉ xảy ra khi reserve.

**4.2. Đường ghi bán vé**

Người dùng đã đăng nhập nhận queue token, chờ admission, sau đó nhận admission token ký số gắn với `user_id`, `show_id`, thời hạn và nonce. Inventory xác thực token, idempotency key và hạn mức trước khi atomic hold. Order và Saga tiếp tục workflow; Payment giao tiếp MoMo; Ticket chỉ phát sau khi payment được xác nhận và inventory commit thành công.

**4.3. Bulkhead**

Mỗi service có connection pool, timeout, retry budget và circuit breaker riêng. Consumer notification/report dùng consumer group và quota tách biệt, không được dùng chung worker với Saga. Một suất diễn nóng được cô lập bằng key/partition theo `show_id`; admission rate giảm tự động khi latency hoặc pool saturation của Inventory vượt ngưỡng.

---

## 5. Giao tiếp và hợp đồng

REST/JSON được dùng cho client public và OpenAPI versioned. gRPC có deadline dùng cho lời gọi nội bộ latency-sensitive nếu tech stack hỗ trợ. Kafka event dùng envelope thống nhất gồm `event_id`, `event_type`, `event_version`, `aggregate_type`, `aggregate_id`, `occurred_at`, `producer`, `trace_id`, `correlation_id`, `causation_id` và `payload`.

Không retry mù lệnh không idempotent. Mọi lệnh tạo reservation, order, payment intent, refund và check-in nhận `Idempotency-Key`. Timeout không đồng nghĩa thất bại: caller truy vấn trạng thái bằng cùng key trước khi thử lại.

---

## 6. Mô hình triển khai theo giai đoạn

**6.1. Giai đoạn MVP có kiểm soát**

Triển khai Identity, Catalog/Organization, Inventory, Commerce gồm Order/Payment/Saga, Ticket/Check-in và Notification/Reporting thành các deployable đủ lớn để vận hành được. Vẫn duy trì ownership schema và outbox riêng. Redis, Kafka và PostgreSQL có high availability ngay từ đầu vì là nền tảng của tính đúng.

**6.2. Giai đoạn mở rộng**

Tách Order, Payment, Ticket, Check-in, Settlement khi tải hoặc nhịp phát hành yêu cầu. Không tách service chỉ để tăng số lượng; trigger tách là khác SLO, khác ownership dữ liệu, cần scale độc lập hoặc failure domain cần cô lập.

---

## 7. Rủi ro kiến trúc chính

| Rủi ro | Kiểm soát |
|---|---|
| Redis mất state khi đang mở bán | AOF, replica đa vùng, database ledger, rebuild và reconciliation; fail closed nếu không chứng minh được tồn kho |
| Hot partition theo show | Admission shaping, shard theo `show_id + bucket` cho vé GA, giữ `show_id` cho Saga ordering |
| Kafka backlog | Autoscale theo lag, priority topic, retention đủ dài, replay có idempotency |
| MoMo timeout/callback trễ | Query trạng thái, webhook inbox, idempotency, late-payment refund saga |
| Microservice tăng độ phức tạp | Platform template, contract test, ownership rõ, triển khai giai đoạn |
| Offline check-in trùng | Server authoritative, device ledger, first-scan-wins khi đồng bộ, báo cáo conflict |
