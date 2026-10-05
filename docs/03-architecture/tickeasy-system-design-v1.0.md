# Tickeasy — System Design V1.0

Ngày: 02/10/2026. Cơ sở: SRS V1.0.1 do người dùng cung cấp trong yêu cầu hiện tại.

Trạng thái: đề xuất kiến trúc và đặc tả thực nghiệm; chưa triển khai, chưa có kết quả benchmark. Các TTL, cấu hình triển khai và SLO bổ sung là giá trị khởi điểm cần kiểm chứng. Đây là thiết kế kỹ thuật, không phải xác nhận về điều kiện thương mại hoặc pháp lý của mô hình thu hộ/quyết toán.

## 1. Quyết định kiến trúc

Chọn microservice theo ranh giới nghiệp vụ, PostgreSQL bảo vệ tồn vé và tiền, Redis phục vụ admission control/cache, Kafka truyền sự kiện, Order Service điều phối Saga bền vững.

**Phương án mặc định để triển khai:** PostgreSQL conditional update/row locking cho Inventory, Virtual Waiting Room phía trước checkout, Transactional Outbox và Idempotent Consumer ở các dịch vụ thay đổi nghiệp vụ. Redis Distributed Lock và Redis Lua là hai phương án thực nghiệm bổ sung; chỉ thay baseline sau khi đạt cùng tiêu chí toàn vẹn và phục hồi.

Quy mô 50.000 người tham dự không tự động đồng nghĩa với 50.000 checkout/giây. Kiến trúc cần hấp thụ lượng người truy cập lớn, nhưng chủ động giới hạn tốc độ ghi tồn vé theo năng lực đã đo. Ưu tiên tính đúng của tồn vé, thu tiền và check-in; dữ liệu tìm kiếm, bộ đếm và báo cáo có thể cập nhật trễ.

Không dùng giao dịch phân tán 2PC xuyên PostgreSQL, Kafka, Redis và MoMo. Mỗi service commit giao dịch cục bộ; phối hợp liên dịch vụ bằng trạng thái bền vững, sự kiện và bù trừ nghiệp vụ.

## 2. Giả định và khoảng trống cần chốt

| Nội dung | Giả định thiết kế ban đầu | Tác động khi thay đổi |
|---|---|---|
| Đơn hàng | Một đơn thuộc một BTC và một suất diễn; có thể gồm nhiều hạng vé/ghế | Giỏ hàng nhiều BTC/suất diễn cần Saga và phân bổ hoàn tiền phức tạp hơn |
| Giữ chỗ | 5 phút, giá trị cấu hình | Thay đổi conversion, tỷ lệ tồn bị giữ và năng lực admission |
| Thanh toán đang xử lý | Có hạn xử lý riêng và một khoảng đối soát hữu hạn, ví dụ tối đa 2 phút bổ sung | Không gia hạn vô hạn vì callback bị mất |
| Số vé mỗi người | Có cấu hình theo suất diễn; phải thống nhất tính theo tài khoản hay danh tính | Chống bot/tích trữ vé và tải vào engine |
| Mua xong rồi hủy | Theo chính sách được snapshot lúc mua; yêu cầu hủy không mặc nhiên được hoàn | FR26 chưa đủ để xác định tỷ lệ và hạn hoàn |
| Hủy sự kiện/suất diễn | Hoàn đủ tiền vé của phạm vi bị hủy; người mua không chịu phí nền tảng | Phí PSP và phí nền tảng xử lý theo hợp đồng riêng |
| Phí nền tảng | Trừ từ quyền lợi BTC, không cộng vào giá người mua | Snapshot chính sách theo từng dòng vé |
| Quyết toán BTC | Sau sự kiện và sau cửa sổ xử lý hoàn tiền đã thỏa thuận | Không chuyển hết tiền trước khi có khả năng phát sinh hoàn lớn |
| Check-in | Một vé được vào một lần, không re-entry | Re-entry cần mô hình lượt vào/ra và chính sách riêng |
| Offline | Phân biệt mất WAN và mất mọi kết nối | Không thể vừa cho mọi máy offline tự do nhận mọi vé vừa đảm bảo chống trùng toàn cục |
| Sơ đồ ghế | Phiên bản đã mở bán không được thay đổi làm mất ghế đang giữ/đã bán | Đổi sơ đồ cần migration có kiểm soát |
| Tiền tệ | VND giai đoạn đầu | Mở đa tiền tệ cần tỷ giá, sổ cái và payout theo tiền tệ |

Đây là những quyết định nghiệp vụ cần phê duyệt trước khi chốt hợp đồng API, không phải lý do trì hoãn các phần kỹ thuật còn lại.

## 3. Các bất biến bắt buộc

1. Với mỗi pool vé: `available + held + sold + retired = capacity`; mọi thành phần không âm. `sold` là phân bổ bán còn hiệu lực, không phải doanh số lịch sử. Lịch sử bán/hoàn nằm trong sổ giao dịch bất biến.
2. Một ghế thuộc một suất diễn có tối đa một phân bổ hiện hành: FREE, HELD, SOLD hoặc BLOCKED.
3. Một reservation chỉ được gắn với tối đa một order. Một retry không tạo thêm giữ chỗ.
4. Chỉ phát vé khi đã xác nhận thu tiền và Inventory đã COMMITTED đúng reservation cho order đó.
5. Một đơn vị order item chỉ tạo một ticket; retry phát vé không tạo vé mới.
6. Một giao dịch thu/hoàn tiền của PSP chỉ được ghi nhận tác động tài chính một lần; tổng hoàn không vượt tổng tiền đã thu.
7. Không coi timeout là thanh toán thất bại. Không suy ra thành công từ trình duyệt redirect.
8. Refund và check-in phải phân xử trên cùng thẩm quyền sở hữu trạng thái vé. Vé đã bắt đầu thu hồi không được tiếp tục check-in.
9. Một service chỉ ghi database của chính nó. Không truy vấn/join liên database trong luồng nghiệp vụ.
10. Dashboard có thể chậm; quyền nhận tiền, quyền giữ ghế và quyền vào cổng không được quyết định từ dashboard/cache.

## 4. Kiến trúc tổng thể

Sơ đồ dưới đây biểu diễn luồng mua vé chính; các service quản trị và hỗ trợ được mô tả riêng ở bảng ranh giới dịch vụ.

```mermaid
flowchart TD
    Web["Web người mua"] --> Edge["CDN, WAF và API Gateway"]
    Edge --> Browse["Event Catalog"]
    Edge --> Queue["Virtual Waiting Room"]
    Queue -->|"Cấp quyền checkout"| Checkout["Order và Saga"]
    Checkout -->|"Giữ chỗ và commit"| Inventory["Inventory và Reservation"]
    Inventory --> InventoryDB[("Inventory PostgreSQL")]
    Checkout -->|"Yêu cầu thanh toán"| Payment["Payment và Finance"]
    Payment --> MoMo["MoMo"]
    MoMo -->|"IPN"| Payment
    Payment -->|"Outbox"| Kafka["Kafka"]
    Kafka -->|"Kết quả thanh toán"| Checkout
    Checkout -->|"Lệnh phát vé qua outbox"| Kafka
    Kafka --> Ticket["Ticket và Admission"]
    Ticket -->|"Outbox"| Kafka
    Kafka --> Notify["Notification và Reporting"]
```

Mọi service có database riêng và outbox/inbox khi tham gia sự kiện; sơ đồ chỉ vẽ Inventory DB để giữ dễ đọc. API Gateway xác thực sơ bộ, route và rate limit; từng service vẫn kiểm tra quyền và phạm vi tổ chức/suất diễn.

### 4.1 Ranh giới dịch vụ

| Service | Sở hữu | Dữ liệu chính | SRS |
|---|---|---|---|
| Identity & Organization | Hồ sơ, tổ chức, duyệt BTC, membership, phân quyền theo sự kiện | users, organizations, memberships, event_assignments, invitations, legal_documents | FR01–FR05, FR07, FR09 |
| Event Catalog | Sự kiện, suất diễn, danh mục, nội dung, version duyệt, sơ đồ ghế, cấu hình giá/chính sách | events, performances, event_revisions, ticket_products, seat_map_versions, categories | FR08, FR10, FR13–FR14, FR17–FR19 |
| Admission Control | Hàng chờ mua vé, cấp permit, giới hạn lưu lượng | Redis queue, session, permit, admission config; PostgreSQL audit/config nếu cần | NFR06, traffic spike |
| Inventory & Reservation | Tồn theo suất diễn, ghế, giữ chỗ, TTL, đóng/mở bán có hiệu lực | inventory_pools, performance_seats, reservations, reservation_items, sale_gates | FR20–FR21, NFR03 |
| Order | Đơn hàng, snapshot giá/phí/chính sách, Saga mua/hoàn, lịch sử khách hàng | orders, order_items, saga_instances, saga_steps, scheduled_actions | FR22, FR24, FR26 |
| Payment & Finance | MoMo, payment/refund, fee agreements, sổ cái, đối soát và quyết toán | payment_attempts, provider_events, refunds, fee_policy_versions, ledger_entries, settlement_batches | FR11–FR12, FR22, FR35, NFR05 |
| Ticket & Admission | Vé, ví vé, QR, thu hồi, check-in và phân công edge authority | tickets, admissions, ticket_status_history, offline_manifests, device_assignments | FR23, FR25, FR27–FR30 |
| Notification | Email/SMS, nhắc lịch, broadcast BTC, trạng thái gửi | templates, delivery_jobs, delivery_attempts, reminder_schedules | FR15, FR31–FR33 |
| Reporting | Read models dashboard, báo cáo vận hành, export đã che dữ liệu | event_sales_daily, organization_metrics, platform_metrics, export_jobs | FR06, FR16, FR34; bản xem FR35 |

Payment và Finance triển khai chung một service lúc đầu nhưng chia module rõ ràng. Ticket và Admission ở cùng service để check-in/thu hồi có thể phân xử bằng giao dịch cục bộ. Không tách thành service cho mỗi màn hình CRUD.

OIDC provider như Keycloak xử lý credential/session; Identity & Organization giữ quyền nghiệp vụ. Không lưu song song hai bản mật khẩu. Nếu chọn Keycloak, cấu hình workflow OTP/email và branding theo yêu cầu sản phẩm.

### 4.2 Tech stack đề xuất

| Lớp | Lựa chọn | Lý do trong thiết kế này |
|---|---|---|
| Web | Next.js, React, TypeScript | Trang sự kiện cần SEO; dashboard và ví vé dùng chung hệ sinh thái |
| Scanner | Flutter, SQLite mã hóa, secure storage của thiết bị | Camera, phản hồi âm thanh/rung và dữ liệu offline |
| Backend | Java LTS, Spring Boot; Spring Security, Spring Kafka | Giữ một stack cho nghiệp vụ giao dịch, messaging và observability |
| Truy cập DB | SQL tường minh/JDBC hoặc jOOQ ở Inventory/Finance; JPA cho CRUD phù hợp | Kiểm soát câu SQL và khóa ở đường nóng |
| CSDL | PostgreSQL | Transaction, ràng buộc, row locking, dữ liệu tiền tệ và quan hệ |
| Redis | Queue, rate limit, cache; cụm riêng cho dữ liệu vận hành quan trọng | Tách eviction của cache khỏi permit/queue |
| Messaging | Apache Kafka, Debezium CDC, schema registry | Outbox, consumer group và replay có kiểm soát |
| Search | PostgreSQL full-text/trigram, chuẩn hóa dấu và index theo bộ lọc | Đủ khởi đầu; benchmark chất lượng tiếng Việt trước khi thêm OpenSearch |
| File | S3-compatible object storage, CDN | Ảnh, hồ sơ pháp lý, export; private bucket và signed URL cho dữ liệu nhạy cảm |
| Quan sát | OpenTelemetry, Prometheus, Grafana, Loki, Tempo | Metric, log và tracing liên dịch vụ |
| Triển khai | Docker Compose cho dev; Kubernetes/Helm cho môi trường HA; Terraform cho hạ tầng | Tái lập và đo scaling nhiều instance |
| Test | k6, Testcontainers, payment simulator, Toxiproxy | Load, tích hợp thật và fault injection có thể lặp lại |

Chốt phiên bản còn được hỗ trợ và tương thích khi triển khai; khóa bằng BOM/lockfile/image digest. Không cần polyglot chỉ vì team có thể dùng nhiều ngôn ngữ. Không đưa Elasticsearch, service mesh hoặc database sharding vào baseline khi chưa có số đo chứng minh nhu cầu.

## 5. Mục tiêu tải và SLO có thể kiểm chứng

### 5.1 Làm rõ NFR

- NFR01: p95 dưới 500 ms cần xác định endpoint và điểm đo. Đề xuất áp dụng cho API nội bộ người dùng đã được admission, gồm đọc sự kiện, reserve và tạo order, ở workload 1.000 user đồng thời được mô tả rõ. Báo cáo riêng latency phía client để thấy mạng/CDN.
- Thời gian chờ Virtual Waiting Room không tính vào latency xử lý API, nhưng phải có metric p50/p95 thời gian chờ và tỷ lệ bỏ hàng. Không được loại nó khỏi báo cáo trải nghiệm tổng thể.
- Khởi tạo MoMo, chờ khách xác nhận, và phát vé bất đồng bộ có SLI riêng. `202 Accepted` dưới 500 ms chỉ có nghĩa đã nhận lệnh, không có nghĩa đã thanh toán hoặc nhận vé.
- NFR03: 1.000 request cạnh tranh cùng một tồn giới hạn là một bài kiểm thử độc lập với 1.000 virtual user có think time.
- NFR04: đo từ khi nhận diện được mã QR đến phản hồi được commit, không tính thời gian khách tìm QR/mở camera. Đề xuất p95 dưới 1 giây, đồng thời báo cáo p99/max để chốt lại cách diễn đạt “mỗi vé”.

### 5.2 Mô hình tải ban đầu

| Workload | Kịch bản |
|---|---|
| Duyệt sự kiện | 1.000 user, mix đề xuất 80% đọc, 15% chọn/giữ vé, 5% hành động checkout; ghi rõ think time |
| Tranh vé | 1.000, 5.000, 10.000 yêu cầu đồng thời tranh 100 hoặc 1.000 vé; một ghế hot riêng |
| Spike mở bán | 10.000 rồi 50.000 phiên vào hàng chờ; thay đổi arrival rate độc lập với VU |
| Thanh toán | Callback trùng, chậm, đảo thứ tự; MoMo simulator riêng |
| Vào cổng | 50.000 người trong 60 phút ≈ 13,9 lượt/s trung bình; thử burst 5–10 lần và nhiều cổng |

Ví dụ dùng Little’s Law: nếu checkout engine chịu bền vững 200 yêu cầu/s với thời gian xử lý trung bình 200 ms, số request đang xử lý trung bình khoảng 40. Đây là phép minh họa, không phải kết quả đo hoặc cấu hình năng lực cam kết. Người đang điền form/chờ MoMo không giữ thread hay DB connection.

SLO bổ sung đề xuất để thử: phát vé p95 dưới 5 giây sau khi Payment đã commit kết quả thành công; TTL release p99 dưới 5 giây sau hạn trong điều kiện bình thường; recovery chức năng sau restart consumer dưới 60 giây ở backlog được định nghĩa. Phải đo và hiệu chỉnh trước nghiệm thu.

## 6. Cơ sở dữ liệu và quyền sở hữu

### 6.1 Quy tắc chung

- Database-per-service theo quyền sở hữu. Dev có thể đặt nhiều database riêng trong một PostgreSQL cluster; mỗi service có credential riêng. Không đọc chéo bảng kể cả cùng máy.
- Inventory và Payment/Finance nên tách tài nguyên DB khỏi Reporting khi triển khai tải thật. Read replica chỉ phục vụ truy vấn chịu được độ trễ; mọi quyết định giữ vé/tiền/check-in đọc writer có thẩm quyền.
- Foreign key bên trong một service; ID tham chiếu liên service không dùng FK xuyên DB. Đồng bộ bằng API xác nhận và sự kiện có version.
- UUID cho định danh; `timestamptz` và UTC cho thời điểm tuyệt đối, lưu timezone IANA cho sự kiện. VND dùng BIGINT, tỷ lệ phí dùng basis points hoặc NUMERIC; có currency rõ ràng. Không float/double cho tiền.
- Audit và sổ cái append-only; sửa sai bằng bản ghi điều chỉnh. Dữ liệu cá nhân mã hóa và giới hạn retention. Xóa tài khoản không xóa dây chuyền các chứng từ cần giữ; thực hiện ẩn danh theo chính sách được phê duyệt.

### 6.2 Schema logic của đường mua vé

| Bảng | Trường/ràng buộc quan trọng |
|---|---|
| inventory_pools | performance_id, ticket_type_id, bucket_id, capacity, available, held, sold, retired, version; UNIQUE bộ khóa pool; CHECK nonnegative và bảo toàn tổng |
| performance_seats | PK(performance_id, seat_id), status, reservation_id, allocation_id, version; một hàng là trạng thái phân bổ hiện hành |
| reservations | id, buyer_id, performance_id, status, expires_at, payment_deadline, resolution_deadline, bound_order_id, admission_nonce, version |
| reservation_items | reservation_id, pool_id/seat_id, quantity, sale_config_version, price snapshot; lịch sử không xóa khi hết hạn |
| reservation_commands | actor_id, operation, idempotency_key, payload_hash, reservation_id, result; UNIQUE(actor_id, operation, idempotency_key) |
| orders | id, buyer_id, organizer_id, performance_id, reservation_id UNIQUE, status, currency, total_amount, version |
| order_items | id, order_id, product/seat snapshot, quantity, unit_price, fee_policy_version, fee_amount, refund_policy_snapshot |
| saga_instances | saga_id, order_id UNIQUE, current_state, deadline, version, last_error |
| scheduled_actions | action_id, saga_id, due_at, status, lease_until; bền vững qua restart |
| payment_attempts | id, order_id, provider_request_id UNIQUE, provider_order_id UNIQUE, provider_transaction_id UNIQUE khi có, amount, status |
| refunds | id, payment_attempt_id, refund_request_id UNIQUE, amount, status, business_reason |
| tickets | id, owner_id, order_item_id, unit_index, performance_id, performance_start, seat_id, admission_status, token_version; UNIQUE(order_item_id, unit_index) |
| admissions | ticket_id UNIQUE cho one-entry, performance_id, operation_id UNIQUE, authority_epoch, gate_id, device_id, admitted_at |
| outbox_events | event_id PK, aggregate_id, aggregate_version, event_type, schema_version, payload, occurred_at, traceparent |
| inbox_messages | consumer_name, message_id, processed_at; PK(consumer_name, message_id) |

Một order item có quantity N tạo N ticket bằng unit_index 1..N. Ràng buộc seat hiện hành nằm ở Inventory. Nếu vé đã thu hồi được bán lại, dùng allocation_id mới và vé cũ không còn quyền vào cổng; không đặt unique vĩnh viễn cản trở việc tái phát hành hợp lệ trên mọi ticket lịch sử.

Index quan trọng: reservation(status, expires_at), reservation(status, resolution_deadline), orders(buyer_id, created_at DESC), tickets(owner_id, performance_start), admissions(performance_id, admitted_at), scheduled_actions(status, due_at). Các bảng lớn append-only có thể partition theo thời gian sau khi đo nhu cầu; partition không tự tăng tốc tranh chấp một hàng tồn.

## 7. High-Concurrency Ticketing Engine

### 7.1 Baseline: PostgreSQL quyết định nhận giữ chỗ

Vé không đánh số ghế dùng conditional update trong giao dịch ngắn. Ví dụ minh họa cho một pool:

```sql
UPDATE inventory_pools
SET available = available - :quantity,
    held = held + :quantity,
    version = version + 1
WHERE id = :pool_id
  AND :quantity > 0
  AND available >= :quantity
RETURNING id, available, held, version;
```

Trong cùng transaction: kiểm tra quyền mua/sale gate và idempotency, kiểm tra giới hạn mua, update pool, insert reservation/items, lưu kết quả idempotency, insert outbox. Bất kỳ bước nào thất bại đều rollback. Chỉ trả “đã giữ chỗ” sau DB commit. Duplicate key phải dẫn đến đọc/trả lại kết quả cũ, không trừ kho rồi bỏ qua lỗi insert.

Giới hạn mua theo người dùng cần hàng quota `(buyer_id, performance_id)` được update/khóa trong cùng giao dịch; chỉ đếm các reservation bằng SELECT rồi so ngưỡng sẽ có race. Mọi thao tác tăng/giảm quota phải idempotent theo reservation transition. Các hàng quota/pool/seat được khóa theo một thứ tự thống nhất trên mọi đường xử lý.

PostgreSQL khóa hàng khi UPDATE; ở Read Committed, điều kiện UPDATE được kiểm tra lại khi hàng bị transaction khác cập nhật. Không dùng `SELECT available` không khóa rồi ghi số lượng đã tính ở ứng dụng. [S1, S2]

Vé có ghế: lock các hàng ghế theo thứ tự `seat_id` cố định, xác nhận tất cả còn FREE, update thành HELD và tạo reservation trong cùng transaction. Không đủ tất cả ghế thì rollback toàn bộ. Không dùng SKIP LOCKED để tự ý bỏ một ghế khách đã chọn; trả SEAT_UNAVAILABLE/RETRYABLE_BUSY có phân biệt.

Không gọi MoMo, Kafka hoặc service khác khi đang giữ row lock. Không giữ transaction trong 5 phút TTL. Giữ chỗ là dữ liệu có expires_at; DB transaction chỉ chạy trong thời gian xử lý request.

### 7.2 Đóng bán và cấu hình phải có hiệu lực rõ ràng

Inventory có sale_gates theo performance và phiên bản sale configuration. Reservation lấy shared row lock trên gate để xác nhận OPEN, rồi khóa inventory cần thiết. Lệnh đóng bán update gate với exclusive lock; thứ tự khóa thống nhất gate → reservation/pool/seat.

Khi close commit thành công, các transaction reserve tiếp theo bị từ chối; transaction đã thắng trước mốc đó là in-flight và được xử lý theo cancellation Saga. Event Catalog hiển thị CANCEL_REQUESTED/PAUSE_REQUESTED cho đến khi Inventory xác nhận; không tuyên bố đóng bán hoàn tất chỉ vì đã publish Kafka event.

Inventory chỉ bán theo phiên bản cấu hình đã activation thành công. Giá hiển thị có thể cache, nhưng backend trả quote/price snapshot có version và hạn; không nhận số tiền do frontend gửi làm giá chuẩn.

Hủy suất diễn là workflow có barrier: đóng sale gate tại Inventory, đóng admission gate tại Ticket/Admission và nhận ACK từ authority edge đang sở hữu quyền nếu có. Lệnh IssueTickets đến muộn phải kiểm tra cancellation version/admission gate trong cùng transaction phát vé; không tạo vé ACTIVE sau khi gate đã đóng. Nếu chưa liên lạc được edge, hệ thống vẫn ghi nhận nghĩa vụ hủy/hoàn nhưng hiển thị trạng thái chặn vào cổng chưa hoàn tất và yêu cầu vận hành tại địa điểm thực thi. Không tuyên bố đã thu hồi quyền vào cổng toàn hệ thống chỉ từ việc cập nhật Event DB.

### 7.3 Giảm hot row khi có bằng chứng cần thiết

- Tách pool theo suất diễn và hạng vé trước.
- Ghế đánh số tự nhiên phân tán theo hàng ghế; một ghế hot vẫn chỉ có một người thắng.
- Với GA hot, có thể chia thành bucket quota, ví dụ 8 hoặc 16 bucket; tổng quota bằng capacity. Chọn bucket theo routing ổn định và bounded fallback.
- Đơn nhiều vé phải đủ trong một bucket hoặc dùng transaction nhiều bucket theo thứ tự khóa cố định. Không báo hết vé chỉ vì bucket được chọn hết trong khi bucket khác còn.
- Chuyển quota giữa bucket bằng giao dịch nguyên tử trong cùng Inventory DB; không copy tồn giữa shard theo eventual consistency. Chỉ tăng độ phức tạp sharding khi một DB đã là nút thắt đo được.
- Dùng bounded connection pool, lock timeout và retry có jitter. Tăng pod không được tăng vô hạn tổng connection vào DB.

### 7.4 Ba chiến lược bắt buộc và một biến thể tối ưu

| Chiến lược | Triển khai thực nghiệm | Rủi ro cần chủ động thử | Vai trò đề xuất |
|---|---|---|---|
| A. Database Locking | SELECT FOR UPDATE + validate/update + reservation/outbox trong PostgreSQL | Lock wait, deadlock, hot row, connection exhaustion | Baseline dễ chứng minh tính đúng |
| B. Distributed Lock | Redis SET NX PX theo pool/ghế; owner token, compare-delete/renew; ghi PostgreSQL vẫn có conditional update/ràng buộc | Process pause quá lease, Redis failover, client cũ tiếp tục ghi, lock convoy | So sánh chi phí/hiệu quả điều phối ngoài DB |
| C. Redis Atomic/Lua | Lua check/deduct provisional inventory + reservation token trong Redis; PostgreSQL validate/commit trước khi trả thành công bền vững | Redis mất write, script blocking, cross-slot, lệch Redis/DB, retry khi commit outcome chưa rõ | Thử Redis làm tầng lọc cạnh tranh phía trước DB |
| A2. Conditional UPDATE | Bỏ round-trip SELECT nếu điều kiện đủ biểu đạt trong UPDATE; vẫn là database locking | Cùng hot row với A, nhưng giao dịch/round-trip có thể ngắn hơn | Candidate triển khai mặc định |

Đây là giả thuyết thực nghiệm, không phải kết luận rằng C luôn nhanh hơn A. Redis Lua thực thi nguyên tử trên Redis nhưng không tạo transaction xuyên Redis–PostgreSQL. Redis replication bất đồng bộ cũng ảnh hưởng độ bền và tính an toàn của lock khi failover. [S3, S4]

Với B, watchdog không đủ để bảo vệ stale writer; ràng buộc/CAS trong DB là hàng rào cuối. Nếu thử fencing token, bộ cấp token phải đơn điệu bền vững và tài nguyên đích phải kiểm tra token; INCR trên Redis có thể rollback sau failover không được mặc nhiên xem là fencing an toàn. Khóa phải áp dụng cùng quy ước cho reserve/commit/release, nhưng correctness vẫn do DB transaction bảo vệ.

Với C, cùng pool/seat transaction cần keys ở cùng Redis Cluster hash slot. Lua phải ngắn, giới hạn số item. Nếu PostgreSQL từ chối thì undo Redis theo operation_id; nếu chưa biết DB commit hay chưa thì query trạng thái trước khi undo. Recovery đóng admission cho phạm vi bị ảnh hưởng, tái tạo cache từ DB theo epoch mới, rồi mở lại. Thời gian recovery và oversell sau failover phải được đo.

Có thể thêm C-fast: trả provisional accept ngay sau Lua, persist bất đồng bộ. Kết quả phải ghi riêng là provisional latency, có thể mất/reject sau đó; không so ngang với durable reservation latency của A/B/C-safe. Redis-only không được chọn làm nguồn tồn cuối chỉ vì con số throughput cao hơn.

## 8. Reservation + TTL

```mermaid
stateDiagram-v2
    [*] --> HELD
    HELD --> PAYMENT_PENDING: Cho phép bắt đầu thanh toán
    HELD --> EXPIRED: Hết hạn giữ chỗ
    HELD --> RELEASED: Người mua hủy
    PAYMENT_PENDING --> COMMITTED: Thu tiền xác nhận và thắng commit
    PAYMENT_PENDING --> UNCERTAIN: Quá hạn chưa rõ kết quả
    PAYMENT_PENDING --> RELEASED: Thất bại chắc chắn
    UNCERTAIN --> COMMITTED: Xác nhận trước hạn giải quyết
    UNCERTAIN --> EXPIRED: Hết hạn giải quyết
```

`expires_at`, `payment_deadline`, `resolution_deadline` là dữ liệu bền vững trong DB. Giá trị mẫu 5 phút giữ chỗ và tối đa 2 phút giải quyết bổ sung cần thống nhất với trải nghiệm MoMo; có thể điều chỉnh. Bắt đầu thanh toán chỉ được gia hạn theo chính sách hữu hạn một lần, không kéo dài bằng refresh/retry.

Worker quét reservation đến hạn bằng index, batch nhỏ và SELECT FOR UPDATE SKIP LOCKED để nhiều worker chia việc. Worker deadline cũng xử lý PAYMENT_PENDING/UNCERTAIN đúng cột deadline, không chỉ HELD.

Mỗi nhánh commit/release/expire khóa cùng reservation, kiểm tra state/version và hạn bằng thời gian DB sau khi có lock; cập nhật reservation, pool/seat và outbox trong cùng transaction. Một nhánh thắng thì nhánh khác no-op hoặc chuyển sang bù trừ. Chỉ nhánh chuyển trạng thái thành công mới cộng trả kho. Cách này tránh release hai lần khi worker chạy lại.

Expired chưa được worker dọn vẫn không được bắt đầu thanh toán hoặc commit trái chính sách; việc trả kho có thể trễ vài giây và ảnh hưởng availability chứ không phá safety. Theo dõi expiry lag và lượng held quá hạn.

Redis TTL/ZSET có thể đánh thức worker sớm nhưng không phải cơ chế duy nhất. Redis không bảo đảm expired notification xuất hiện đúng thời điểm TTL về 0. [S5]

## 9. Virtual Waiting Room + Rate Limiting

Hàng chờ mua vé độc lập với Kafka. Nó điều tiết người được quyền tạo hold; Kafka điều phối sự kiện sau khi nghiệp vụ đã được ghi bền vững.

1. Browse và trang chi tiết đi qua CDN/cache, không phải xếp hàng toàn website.
2. Người mua join queue theo performance. Một user/session có một queue entry; refresh dùng lại entry cũ.
3. Sau mở bán dùng FIFO theo sequence do server cấp. Với pre-queue có thể random hóa thứ tự một lần lúc mở bán, công bố rõ để giảm lợi thế bot; đây là chính sách tùy chọn.
4. Admission controller cấp permit ký số có performance_id, buyer/session binding, nonce, expiry, queue_epoch và scope checkout. Permit không phải reservation và không hứa còn vé.
5. Gateway và Order/Inventory kiểm tra permit. Unique nonce/idempotency trong DB ngăn một permit tạo nhiều hold song song trái giới hạn; retry cùng tác vụ trả hold cũ.
6. Rate limit theo tài khoản, session, performance và IP có cân nhắc mạng NAT; không chỉ theo IP. Bật CAPTCHA theo điểm rủi ro.
7. Dùng token bucket toàn cụm và giới hạn in-flight riêng; không cấp mỗi pod một quota đầy đủ khiến tổng vượt hạn.
8. Cấp permit dưới ngưỡng throughput bền vững đã benchmark, chừa headroom, ví dụ khởi điểm 60–70%. Điều chỉnh từ p95 reserve, DB lock wait, pool saturation và tuổi Saga/Kafka lag; có hysteresis và giới hạn tốc độ thay đổi để tránh dao động.
9. Poll có backoff/jitter hoặc SSE, giới hạn tần suất cập nhật vị trí. Không để hàng chờ tạo thêm một cơn bão request vào core.

Checkout/hold có lease riêng; người đã có hold không phải xếp hàng lại để thanh toán hoặc tra cứu. Payment IPN, refund, TTL worker và check-in có đường xử lý/connection budget riêng; không bị waiting room của người mua chặn.

Redis admission dùng noeviction và tách khỏi cache có eviction. Khi Redis admission lỗi, fail closed cho cấp permit/hold mới hoặc hạ về chế độ admission bảo thủ đã xác thực; vẫn xử lý thanh toán đang dang dở và check-in. Khôi phục queue có thể mất vị trí nếu replication mất write: cần thông báo và chính sách fairness rõ, không được hứa giữ tuyệt đối thứ tự qua mọi failover. Nếu fairness bền vững là bắt buộc, lưu sequence/join checkpoint bền vững và tính chi phí đó trong benchmark.

## 10. Saga Reservation → Order → Payment → Ticket

Order Service giữ saga_instances và deadline trong PostgreSQL, dùng optimistic version hoặc row lock để nhiều replica không chạy trùng chuyển trạng thái. Không giữ Saga trong bộ nhớ và không dùng timer in-process làm nguồn lịch duy nhất.

### 10.1 Luồng thành công

1. Inventory tạo reservation bền vững và trả reservation_id/expires_at. Order có thể làm facade gọi Inventory để đơn giản API client.
2. Người mua xác nhận: Order lưu order intent + Saga; lệnh BindReservation gắn reservation với order bằng CAS tại Inventory. Ràng buộc chỉ một order thắng. Bind thất bại thì hủy intent. Crash giữa các bước được retry từ Saga; reservation mồ côi tự hết hạn.
3. Order chốt item/giá/phí/chính sách từ quote hợp lệ. Trước khi cho gọi PSP, Inventory atomically chuyển HELD → PAYMENT_PENDING, kiểm tra chưa hết hạn, order binding và sale policy. Ghi mốc thời gian hữu hạn.
4. Payment tạo payment_attempt và lệnh gọi PSP bền vững, rồi worker gọi MoMo ngoài DB transaction với requestId ổn định. Nếu crash sau PSP nhận nhưng trước ghi response, query/retry cùng operation thay vì tạo giao dịch mới.
5. MoMo IPN được xác minh và ghi Payment DB; Payment phát PaymentSucceeded qua outbox. Trang redirect chỉ mở trạng thái đơn; không phát vé dựa trên query string.
6. Order nhận PaymentSucceeded, lưu trạng thái PAID_AWAITING_INVENTORY; gửi CommitReservation với payment reference. Inventory atomically chuyển PAYMENT_PENDING/UNCERTAIN còn hợp lệ → COMMITTED và held → sold. Không commit từ HELD chưa được cấp quyền bắt đầu thanh toán. Nếu đã quá hạn giải quyết theo DB clock dù expiry worker chưa chạy, xử lý late payment theo chính sách hoàn tiền.
7. InventoryCommitted về Order. Saga gửi IssueTickets chứa order item snapshot và tham chiếu payment/allocation đã xác nhận; Ticket không đọc trực tiếp Payment DB.
8. Ticket tạo N vé idempotent, phát TicketsIssued. Order chuyển CONFIRMED; Notification gửi email, Reporting cập nhật projection.

Saga có thể chạy command/reply qua Kafka; reserve ban đầu và truy vấn trạng thái dùng HTTP đồng bộ. Critical command được ghi outbox trước khi gửi. UI hiển thị rõ “đang xử lý”, “đã thanh toán, đang phát vé”, “đã xác nhận”, “đang hoàn tiền”.

### 10.2 Bù trừ và phục hồi

| Tình huống | Xử lý |
|---|---|
| Reserve thành công, tạo order lỗi | Retry theo idempotency; nếu người dùng không tiếp tục thì TTL trả kho |
| Payment create timeout | Payment UNKNOWN; query PSP bằng mã cũ, không kết luận thất bại |
| Payment thất bại chắc chắn | Saga release reservation idempotent, hủy order |
| Hết resolution deadline chưa rõ tiền | Inventory expire/release có kiểm soát; Payment tiếp tục đối soát; late success vào refund workflow |
| PaymentSucceeded đến khi hold còn hợp lệ | Commit reservation rồi phát vé |
| PaymentSucceeded đến sau EXPIRED/RELEASED | Không phục sinh reservation, không lấy lại ghế đã cấp người khác; hoàn tiền toàn bộ qua API riêng |
| Inventory đã COMMITTED nhưng Kafka chậm | Retry saga từ outbox/inbox; kho đã sold không được TTL worker trả |
| Ticket Service tạm lỗi | Giữ PAID_AWAITING_TICKET và retry; không release kho vì một lần timeout |
| Không thể phát vé sau thời hạn hỗ trợ | Điều phối refund; xác nhận thu hồi mọi vé đã tạo một phần, rồi release allocation đúng chính sách |
| Hủy suất diễn khi có order đang xử lý | Đóng sale gate, xác lập cancellation version; không phát vé sử dụng được cho suất đã hủy; mọi khoản thu đến muộn được đưa vào refund |
| Có hai payment attempt cùng thành công | Chỉ một khoản được áp dụng cho order; ghi nhận cả hai khoản tiền thật, hoàn khoản dư, không phát thêm vé |

Payment fact đã thu không bị ghi đè thành FAILED vì timeout hay vì Order đã hết hạn. Ghi riêng trạng thái thanh toán và trạng thái fulfillment. Bù trừ là giao dịch nghiệp vụ mới có thể thất bại/retry, không phải rollback thời gian ngược lại.

## 11. MoMo, hoàn tiền, phí và quyết toán

### 11.1 Xử lý kết quả thanh toán

- Xác minh chữ ký, merchant, provider order/request ID, số tiền, tiền tệ khi có và liên kết payment attempt; không tin payload chỉ vì gọi đúng URL.
- Chỉ mã trạng thái thành công cuối cùng của flow đã chọn mới ghi SUCCEEDED; authorization/processing chưa phải tiền đã capture. Chọn flow MoMo cụ thể và mapping từ tài liệu hiện hành.
- Persist callback hợp lệ + cập nhật attempt/outbox trong transaction rồi trả HTTP 204 theo yêu cầu IPN MoMo. Tài liệu hiện tại yêu cầu phản hồi trong 15 giây; đặt mục tiêu nội bộ nhanh hơn nhiều. Không đợi Kafka/Ticket/email trước khi ACK. [S8]
- Dedupe theo khóa nghiệp vụ giao dịch và phiên bản trạng thái hợp lệ, không chỉ raw payload hash. Callback thất bại đến sau thành công không được đảo ngược sự thật đã thu.
- Worker reconciliation query các attempt UNKNOWN/PENDING quá hạn, đối soát với báo cáo PSP; có backoff và rate limit riêng. API query/refund có hướng dẫn timeout riêng, không áp dụng máy móc 500 ms của API frontend. [S9, S10]
- MoMo dùng requestId cho idempotency API; giữ cùng requestId khi retry cùng giao dịch. Idempotency bên mình phải tồn tại theo retention nghiệp vụ, không phụ thuộc vô hạn vào retention của PSP. [S11]

### 11.2 Refund

RefundRequest ≠ RefundSucceeded. Quy trình cho hủy tự nguyện: kiểm tra policy snapshot → Ticket/Admission đặt REFUND_PENDING bằng CAS với ACTIVE và chưa check-in → Payment tạo refund intent bền vững → gọi PSP → query/retry khi UNKNOWN → chỉ đánh dấu REFUNDED khi PSP xác nhận.

Refund và check-in cùng tranh trạng thái tại Ticket/Admission. Nếu check-in thắng, yêu cầu hủy tự nguyện bị từ chối theo policy. Nếu thu hồi thắng, scanner online từ chối. Với vé đã chuyển quyền sang edge/offline authority, phải nhận xác nhận revoke/handover hoặc giữ refund pending đến khi đối soát; không hứa revoke tức thời trên máy mất kết nối.

Nếu refund thất bại chắc chắn, chỉ mở lại vé khi policy cho phép và chưa có cancellation khác; UNKNOWN thì tiếp tục khóa vé và xử lý hỗ trợ. Sau khi đã refund, chỉ đưa allocation về bán lại nếu sự kiện còn bán và revocation được bảo đảm. Hủy sự kiện thì retired/blocked, không đưa về available.

Hủy một suất diễn chỉ hoàn order item của suất đó. Batch refund dùng key duy nhất cancellation_id + ticket/unit và phân trang; có progress/số tiền còn phải hoàn. Không dựa vào HTTP lỗi trả IPN để yêu cầu MoMo hoàn tiền: refund phải là operation riêng. [S8, S10]

### 11.3 Fee policy và sổ cái

Fee policy bất biến theo version, có scope global/organizer/event, mức ưu tiên và effective_at. Một hold có quote phiên bản hữu hạn; checkout lưu snapshot tỷ lệ, số tiền phí, quy tắc làm tròn và hợp đồng áp dụng. Thay phí chỉ tác động quote/đơn mới theo ngày hiệu lực; không tính lại đơn đã bán hoặc báo cáo lịch sử.

Người mua trả tổng giá vé. Phí nền tảng trừ vào khoản BTC được hưởng. Quy tắc làm tròn xác định trên từng đơn vị vé hoặc dòng vé và lưu kết quả; không làm tròn lúc báo cáo theo cách khác với lúc đặt.

Sổ cái kép dùng các tài khoản clearing PSP, phải trả BTC, phí nền tảng, hoàn tiền phải trả, payout và phí PSP. Mỗi journal cân bằng debit/credit theo currency, unique business reference, không UPDATE lịch sử. Đây là mô hình kiểm soát kỹ thuật; thời điểm ghi nhận doanh thu cụ thể cần thống nhất chính sách kế toán.

Settlement tính từ các bút toán đã đối soát, trừ refund/điều chỉnh/reserve chưa giải quyết theo hợp đồng; không lấy dashboard sales làm nguồn quyết toán. Trạng thái DRAFT → READY → APPROVED → PAYOUT_PENDING → PAID; timeout payout là UNKNOWN và phải đối soát trước retry. Lưu snapshot tài khoản nhận tiền, version báo cáo và phê duyệt; đổi tài khoản nhận tiền cần audit và bước xác thực tăng cường.

MoMo thanh toán/hoàn tiền không tự chứng minh merchant có quyền split payment hoặc payout marketplace. Thiết kế adapter payout tách rời, ban đầu có thể hỗ trợ chuyển khoản do vận hành thực hiện với chứng từ và đối soát; chốt năng lực thương mại với đối tác trước khi tự động hóa.

## 12. Kafka, Outbox và Idempotent Consumer

### 12.1 Luồng dữ liệu bền vững

1. Transaction DB ghi thay đổi nghiệp vụ + outbox_events.
2. Debezium đọc WAL và Outbox Event Router publish Kafka; aggregate_id được dùng làm key theo cấu hình. [S6]
3. Consumer mở DB transaction, insert inbox(consumer_name, event_id), xử lý nghiệp vụ, ghi outbox mới rồi commit.
4. Consumer chỉ commit Kafka offset sau DB commit; crash trước offset commit sẽ nhận lại và inbox khiến tác động không lặp.

Nếu insert inbox bị conflict thì trả kết quả đã xử lý và commit offset. Nếu business transaction rollback, inbox cũng rollback. Với tác động ngoài DB như MoMo/email, consumer ghi job bền vững; worker gọi bên ngoài bằng idempotency key/query. Không giả định inbox tạo atomicity giữa DB và API ngoài.

Kafka producer dùng idempotence và acks=all; môi trường HA đề xuất replication factor 3, min.insync.replicas 2 và tránh unclean leader election cho dữ liệu trọng yếu. Kafka exactly-once không tự mở rộng sang database và MoMo; thiết kế vẫn xử lý at-least-once delivery ở ranh giới service. [S7]

Không có distributed transaction giữa DB và Kafka; Outbox loại bỏ dual-write tại nơi phát sự kiện, Idempotent Consumer loại bỏ tác động trùng tại nơi nhận. CDC dừng lâu có thể giữ WAL làm đầy đĩa: monitor replication slot lag, WAL retention, outbox age và có runbook recovery trước khi chạm disk limit.

### 12.2 Topic và partition

| Topic ví dụ | Key | Consumer groups |
|---|---|---|
| inventory.reservation-events.v1 | reservation_id | order-saga, reporting |
| order.inventory-commands.v1 | reservation_id | inventory-command |
| payment.events.v1 | order_id | order-saga, finance-projection, reporting |
| order.ticket-commands.v1 | order_id | ticket-issuance |
| ticket.lifecycle-events.v1 | ticket_id | order-saga, notification, reporting |
| admission.events.v1 | ticket_id | reporting, realtime-count |
| event.lifecycle-events.v1 | event_id/performance_id phù hợp aggregate | inventory-config, ticket-policy, notification, reporting |

Ordering chỉ có trong một partition, không có tổng thứ tự xuyên topic hoặc xuyên aggregate. Nhiều message cùng order đến từ Payment/Inventory/Ticket vẫn cần Saga state/version guard. Key toàn bộ giao dịch bằng event_id sẽ tạo hot partition ở concert lớn; dùng order/reservation/ticket cho luồng đó, chỉ metadata lifecycle theo event.

Consumer trong cùng group chia partition; các group khác nhận bản sự kiện riêng. Tăng consumer vượt số partition không tạo thêm song song cho group đó. Khởi đầu thử 12 partition cho topic giao dịch và thay bằng kết quả đo; không coi đó là cấu hình production mặc định.

Mỗi event có event_id, aggregate_id, aggregate_version, event_type, schema_version, occurred_at, correlation_id/causation_id và traceparent. Version counter chỉ được diễn giải liên tục trong cùng stream aggregate đầy đủ. Snapshot projection có thể bỏ qua version cũ; delta event không được bỏ qua gap nếu sẽ mất tác động. Cần replay/resync hoặc apply mỗi event đúng một lần theo event_id.

### 12.3 Retry, lỗi và replay

- Lỗi tạm thời retry hữu hạn với exponential backoff/jitter.
- Retry topic/DLQ có thể làm đảo thứ tự. Với workflow cần thứ tự, giữ key ở trạng thái blocked/pending và theo dõi deadline; không xử lý event sau như thể event trước đã xong.
- Poison message vào DLQ có alert, chủ sở hữu, payload đã che dữ liệu nhạy cảm và công cụ replay. “Đã vào DLQ” không phải “đã xử lý xong nghiệp vụ”.
- Inbox retention phải bao phủ cửa sổ replay; payment/ticket còn có unique business reference bền vững. Không xóa dedupe rồi replay lịch sử vào side-effect consumer một cách mù quáng.
- Rebuild Reporting dùng consumer group/bảng projection mới, không trigger email, thanh toán hay refund lần nữa.
- Schema thay đổi theo backward-compatible policy và consumer contract test. Tăng partition có thể đổi routing key; cần kế hoạch drain/version topic khi thứ tự đang sống là điều kiện đúng.

## 13. Vé, QR động và check-in offline

### 13.1 QR động

QR chứa opaque ticket_id, performance_id, token_version, nbf/exp, nonce và chữ ký bất đối xứng; không chứa tên/email/số điện thoại. Có thể dùng signed compact token với thuật toán được thư viện hỗ trợ và allowlist; scanner chỉ giữ public key/JWKS được preload, private key ở phía phát hành/KMS.

Khởi điểm quay QR mỗi 20–30 giây, cho phép clock skew hữu hạn đã đo. Server vẫn kiểm tra ticket status và unique ticket admission; nonce thay đổi không làm vé được vào nhiều lần. QR động giảm khả năng dùng ảnh chụp cũ nhưng không ngăn tuyệt đối chia sẻ ảnh trực tiếp trong cửa sổ còn hiệu lực.

Vì người mua dùng web, offline QR cần được thiết kế riêng: PWA/cache một tập token ký sẵn có hạn ngắn, ví dụ vài phút, hoặc đường xử lý ngoại lệ được kiểm soát. Không phát private key cho trình duyệt để tự ký vô hạn. Khách chưa mở ví trước khi mất mạng vẫn có thể cần lookup thủ công. Email dẫn đến ví vé, không đính kèm QR tĩnh lâu dài làm vô hiệu mục tiêu QR động.

### 13.2 Online

App gửi operation_id, token, device_id và gate_id. Ticket/Admission xác minh token, đúng suất diễn, quyền scanner, authority hiện hành và trạng thái ACTIVE; atomically chuyển ACTIVE → CHECKED_IN và insert admissions/outbox trong cùng transaction. Unique ticket_id là bảo vệ cuối cho một lượt vào. Retry cùng operation_id trả cùng kết quả; operation mới với cùng vé trả ALREADY_USED.

Đường quyết định không chờ Kafka, Notification hoặc Reporting. Counter realtime cập nhật theo event/SSE, có watermark; việc tăng counter không quyết định vé hợp lệ. Lookup thủ công cũng đi qua cùng hàm admission và ghi audit, không tạo lối đi bỏ qua chống trùng.

### 13.3 Mất Internet nhưng còn mạng nội bộ tại địa điểm

Đây là phương án đề xuất cho concert lớn: scanner kết nối edge server qua Wi-Fi/LAN; edge có database bền vững, ticket manifest, key set và các trạng thái đã đồng bộ. Vẫn có một thẩm quyền chung phân xử check-in trong phạm vi được giao khi WAN mất.

Trước khi mở cổng, chuyển quyền admission cho một performance hoặc shard vé sang edge bằng handshake: cloud đóng quyền ghi admission cho shard, phát manifest có authority_epoch/cutoff, edge xác nhận receipt và activation. Cloud route/reject check-in thuộc shard đó; không tự nhận lại quyền chỉ vì edge mất heartbeat.

Thu hồi quyền bằng quiesce edge + sync admission journal + acknowledgment rồi tăng epoch và kích hoạt cloud/new edge. Nếu edge mất hoàn toàn, không tự động mở một authority độc lập với snapshot cũ; phải chặn hoặc thực hiện quy trình phục hồi có kiểm soát. HA edge cần cơ chế leader/quorum và fencing thật sự nếu muốn failover tự động.

Refund/revoke trong giai đoạn edge giữ quyền cần edge ACK; khi WAN hỏng, yêu cầu treo pending. Khi cả sự kiện bị hủy tại cổng, cần vận hành dừng vào cổng và phát lệnh chặn cục bộ, không chỉ thay trạng thái trên cloud rồi giả định mọi thiết bị đã biết.

### 13.4 Máy quét mất toàn bộ kết nối

Hai scanner tách rời cùng có bản vé ACTIVE không thể biết máy kia vừa cho người đó vào. Chữ ký số xác minh tính thật, không cung cấp thông tin sử dụng mới nhất.

Nếu cần chống trùng tuyệt đối trong mô hình lỗi này, phải phân vùng tĩnh: mỗi ticket shard chỉ do một thiết bị/authority offline được phép nhận, manifest chứa device ownership/epoch; khách phải đến đúng lane. Hai thiết bị độc lập không cùng được quyền nhận một shard. Thiết bị hỏng thì chờ handover/đối soát hoặc fail closed, không chuyển quyền đơn giản bằng nút bấm.

Nếu sản phẩm cho phép mọi scanner offline nhận mọi vé, kết quả là provisional admission và chấp nhận rủi ro duplicate; sync sau chỉ phát hiện xung đột, không thể đưa người đã vào ra ngoài bằng thuật toán. Không thể gọi phương án này là chống trùng tuyệt đối.

Manifest offline cũng không biết refund/revoke vừa xảy ra. Phải có cửa sổ khóa/treo hoàn tiền, hoặc chấp nhận stale revocation rõ ràng. Counter lúc offline chỉ chính xác cục bộ; tổng toàn hệ thống hiển thị “đồng bộ lần cuối”, không ghi “realtime chính xác”.

### 13.5 Dữ liệu scanner

SQLite mã hóa, khóa thiết bị, manifest có hạn sử dụng, quản lý thiết bị và quyền theo suất diễn; local admission journal append-only có operation_id và authority_epoch. Sync idempotent theo journal entry ID. Offline mất thiết bị trước sync là một rủi ro durability phải đo/mô tả riêng.

Lookup theo số điện thoại dùng normalized exact match và HMAC index khi thích hợp; tìm tên dùng index tối thiểu trong dữ liệu được mã hóa. API và export che PII ở server, không chỉ bằng CSS. Ghi audit lookup, rate limit và không log QR/raw phone/email. Xóa dữ liệu offline sau cửa sổ vận hành/đối soát.

## 14. Bảo mật, đa tổ chức và quản trị

Event Catalog tách bản đang công bố và bản chỉnh sửa chờ duyệt bằng active_revision_id; thay đổi quan trọng không ghi đè nội dung đang bán trước khi được duyệt. Sau duyệt, kích hoạt sale config mới có version và phối hợp Inventory; không sửa sức chứa thấp hơn số đang held/sold. Lịch nhắc 24 giờ có schedule version, được hủy/tạo lại khi đổi giờ; worker kiểm tra version và trạng thái sự kiện ngay trước khi gửi. Notification dedupe theo business notification ID + recipient + channel. Email/SMS provider có thể gây gửi lặp nếu không có idempotency/query sau timeout; cần ghi nhận đây là giới hạn, không hứa exactly-once delivery.

- RBAC kết hợp scope organizer_id, event_id, performance_id. Platform admin không mặc nhiên là nhân viên BTC và scanner chỉ được thao tác sự kiện đã phân công.
- Derive organizer scope từ session và membership; không tin organizer_id của client. Kiểm tra object-level authorization ở từng service; RLS có thể là lớp bổ sung nếu team vận hành được.
- JWT ngắn hạn, refresh rotation, khóa tài khoản/thu hồi membership có cơ chế invalidation. Offline permission revocation có độ trễ và phải thể hiện trong chính sách manifest.
- MFA/step-up cho quản trị, đổi tài khoản nhận tiền và duyệt payout. Tách người lập/duyệt nếu yêu cầu vận hành. Audit mọi thay đổi phí, tài khoản, trạng thái sự kiện và quyết toán.
- Profile BTC và legal documents nằm private storage, URL có hạn; image upload kiểm tra loại/kích thước và xử lý an toàn.
- Service identity và TLS nội bộ, secret manager, Kafka ACL theo topic và DB role tối thiểu. Không mở DB/Kafka ra Internet.
- i18n vi/en ở frontend và template notification. Mã lỗi ổn định độc lập ngôn ngữ; thời gian hiển thị theo timezone của sự kiện/người dùng rõ ràng.
- CAPTCHA chỉ bật theo tín hiệu bot; quota theo tài khoản và giới hạn giữ chỗ ngăn một người giữ cả kho bằng nhiều request.

## 15. API tiêu biểu và hợp đồng lỗi

| API | Ý nghĩa |
|---|---|
| POST /performances/{id}/queue-entries | Join/reuse queue entry |
| GET /queue-entries/{id} | Vị trí tương đối, trạng thái, thời điểm poll tiếp |
| POST /reservations | Giữ chỗ; bắt buộc admission permit khi mở queue và Idempotency-Key |
| GET /reservations/{id} | Trạng thái và hạn theo server |
| POST /orders | Tạo order intent từ reservation; không nhận giá client làm chuẩn |
| POST /orders/{id}/payment-attempts | Nhận lệnh khởi tạo MoMo; trả trạng thái hoặc 202 + status URL |
| GET /orders/{id} | Trạng thái fulfillment và payment riêng biệt |
| POST /payments/momo/ipn | Ingress PSP riêng, signature verification |
| POST /tickets/{id}/refund-requests | Tạo yêu cầu theo snapshot policy |
| GET /tickets/{id}/admission-token | QR token động cho chủ vé |
| POST /admissions | Scan hoặc manual admission theo quyền, idempotent operation |
| POST /admission-sync-batches | Sync local journal từ authority được cấp quyền |

Idempotency-Key scoped theo actor + operation và payload hash; cùng key khác payload trả conflict. Lưu kết quả đủ lâu để retry/recovery. Client timeout gọi status endpoint với ID cũ trước khi phát operation mới.

Lỗi chuẩn gồm code, message, trace_id và retryable; ví dụ SOLD_OUT, SEAT_UNAVAILABLE, RESERVATION_EXPIRED, QUEUE_REQUIRED, RATE_LIMITED, PAYMENT_PROCESSING, TICKET_REVOKED, ALREADY_USED. 409/410/429 là kết quả cần phân loại trong benchmark, không gộp thành outage nhưng cũng không được giấu khỏi tỷ lệ thất bại hành trình.

## 16. Observability và cảnh báo

OpenTelemetry trace xuyên HTTP và Kafka bằng trace context. JSON log chứa service, environment, trace_id, request_id, order/reservation reference phù hợp và outcome; không chứa dữ liệu thanh toán nhạy cảm, OTP, QR raw hoặc PII đầy đủ.

| Nhóm | Metric và cảnh báo |
|---|---|
| HTTP | offered/admitted/completed RPS, p50/p95/p99 theo endpoint và outcome; technical error vs business rejection |
| Queue | queue depth, wait time, permit issue/consume/expire rate, abandonment |
| Inventory | hold success, conflict, available/held/sold, expiry lag, invariant violations |
| DB | lock wait, deadlock, query latency, pool saturation, connection count, CPU/I/O/WAL |
| Kafka/CDC | consumer lag theo partition, age of oldest event, outbox/WAL slot lag, DLQ, rebalance |
| Saga | số lượng và tuổi theo state, compensation retries, PAID_AWAITING_TICKET quá hạn |
| Payment | UNKNOWN age, callback lag, amount mismatch, duplicate success, refund pending age |
| Check-in | decision latency, duplicate/revoked rejection, last sync, authority mismatch |
| Finance | ledger imbalance, unreconciled payments, payout unknown, pending refunds |

Overselling hoặc ledger imbalance > 0 là alert nghiêm trọng ngay. Không dùng order_id/ticket_id/user_id làm Prometheus label vì cardinality; dùng log/trace để drill-down. Invariant checker chạy trên writer/snapshot nhất quán theo từng domain, không kết luận oversell từ hai projection khác độ trễ. Cross-service auditor so tại watermark thống nhất hoặc sau khi drain backlog.

Counter realtime không update một hàng tổng duy nhất trên mỗi lần check-in. Lưu admissions bền vững, tổng hợp theo shard/gate trong projection rồi cộng; chỉ tính vé unique đã chấp nhận.

## 17. Benchmark công bằng và fault injection

### 17.1 Thiết kế thí nghiệm

Dùng cùng Reservation API, dataset, quantity mix, payload, idempotency policy, DB schema, durability target và resource budget cho A/B/C-safe/A2. Reset dữ liệu giữa lượt, warm-up trước đo, chạy tối thiểu 3–5 lượt và báo median/độ phân tán. Ghi phiên bản, seed, tài nguyên load generator, CPU/memory limit và toàn bộ cấu hình.

Tách hai bộ:

- **Engine benchmark:** tạo cạnh tranh trực tiếp qua đường test được bảo vệ, không qua queue, nhằm thấy giới hạn và correctness của engine.
- **End-to-end benchmark:** queue bật và không cho bypass, mô phỏng spike bên ngoài, admission, payment callback, phát vé và trải nghiệm chờ.

Không làm đẹp latency bằng cách từ chối gần hết request. Báo cả offered load, admission rate, successful durable holds, rejection reasons và hoàn thành đơn. Bài tranh kho hữu hạn hết rất nhanh nên phải có thêm bài steady-state cấp kho đủ hoặc release theo lịch kiểm soát; báo throughput trước và sau sold-out riêng.

Closed-model VU test kiểm tra NFR01; open-model constant/ramping arrival rate kiểm tra saturation. k6 arrival-rate chạy độc lập thời gian đáp ứng; theo dõi dropped_iterations để phát hiện load generator không cấp đủ tải. [S12]

### 17.2 Ma trận tải

| Bài | Dataset/tải | Điều cần chứng minh |
|---|---|---|
| Smoke | 1–10 user, đủ happy/error paths | Luồng đúng trước khi load |
| NFR01 | 1.000 user đồng thời, mix và think time cố định | p95 endpoint theo phạm vi đã chốt |
| Hot GA | 100 vé, 1.000/5.000/10.000 request cùng lúc | Không quá 100 phân bổ hiện hành; không âm kho |
| Hot seat | Một ghế, 1.000 request | Đúng một hold thành công |
| Multi-seat | Nhóm ghế chồng lấn, thứ tự chọn đảo ngược | All-or-none, bounded deadlock retry |
| Idempotency | Một operation gửi đồng thời 100 lần | Một reservation/order/payment effect/ticket unit |
| Distributed traffic | Nhiều performance/hạng vé, lệch tải 80/20 | Hot key vs tải phân tán |
| Steady load | Ví dụ 100, 250, 500, 1.000 RPS rồi tăng đến saturation | Throughput bền vững và đường cong latency |
| Spike | 10.000–50.000 queue sessions trong đợt ngắn | Core không sập, fairness/admission ổn định |
| Soak | 1–4 giờ với TTL/retry/refund đều đặn | Leak memory/connection, orphan hold, consumer backlog |
| Check-in | Burst nhiều cổng, cùng vé quét nhiều máy | Latency, duplicate guard, offline authority |
| Scaling | 1, 2, 4, 8 instance với tổng DB connection budget rõ | Mức tăng thật và nút thắt mới |

Mức RPS này là trục thử nghiệm, không phải dự báo sức chịu tải. Sandbox MoMo dùng cho contract/integration test có giới hạn; load hàng nghìn RPS chạy simulator do mình kiểm soát, không bắn tải lớn vào PSP.

### 17.3 Ma trận lỗi

| Điểm chèn lỗi | Kết quả mong đợi |
|---|---|
| Crash sau DB commit trước HTTP response | Retry trả operation cũ, không giữ thêm vé |
| Crash sau business + outbox commit trước CDC publish | Restart CDC publish đủ; không mất event |
| Crash consumer sau DB commit trước offset commit | Redelivery nhưng tác động đúng một lần |
| Callback payment trùng/đảo thứ tự | Không phát vé/ghi sổ trùng, state không lùi |
| PSP đã thu nhưng response mất | UNKNOWN → query xác nhận; không tự thu lần nữa |
| Payment success đua với expiry worker | Một nhánh inventory thắng; nhánh late payment hoàn tiền |
| Worker TTL bị dừng | Không oversell; held quá hạn được dọn sau recovery, đo release lag |
| Consumer dừng tạo backlog | Theo dõi age/lag, hạn chế admission nếu cần, drain có SLA rõ |
| Redis lock hết lease khi process bị pause | Stale writer không phá DB invariant |
| Redis primary failover sau Lua/lock | DB vẫn bảo vệ tồn, freeze/rebuild có epoch khi cần |
| PostgreSQL failover | Không hai writer; retry idempotent; kiểm tra acknowledged commit theo durability mode |
| Kafka broker/CDC ngừng | Outbox tích lũy, callback vẫn được lưu; không làm đầy WAL/disk |
| Ticket service dừng sau payment | Kho vẫn committed, sau restart phát đủ đúng một lần |
| Refund timeout/crash | Không hoàn trùng; giữ pending đến query xác nhận |
| Refund và check-in đồng thời | Chỉ một chuyển trạng thái hợp lệ, không vừa hoàn tự nguyện vừa vào |
| Mất WAN tại cổng | Edge tiếp tục trong quyền đã giao; cloud không viết trùng |
| Hai scanner offline nhận cùng QR | Từ chối sai shard hoặc ghi nhận rõ rủi ro provisional; không che giấu conflict |

### 17.4 Định nghĩa metric

- Throughput: số durable business operation hoàn tất/giây; báo riêng HTTP response throughput.
- Latency: p50/p95/p99 theo endpoint/strategy/outcome; thêm reservation-to-ticket và payment-confirmed-to-ticket.
- Technical error rate: lỗi hạ tầng/unhandled/timeout chia request đã thử; báo business rejection và rate limiting riêng.
- Reservation violations: số lượng vượt capacity hoặc ghế có nhiều owner tại mọi snapshot/transaction kiểm tra, không chỉ trạng thái cuối.
- Oversold units: tổng max(0, held + sold + retired − capacity) theo pool tại thời điểm kiểm tra; sold-only over-allocation báo riêng. Với ghế đếm số live allocation vượt một trên mỗi seat.
- Overselling rate: oversold units chia max(1, capacity kiểm tra), kèm số tuyệt đối. Tiêu chí đạt là **0 violations**, không dùng tỷ lệ rất nhỏ để bỏ qua lỗi.
- Ticket duplication: số đơn vị order item có nhiều ticket hợp lệ; tiêu chí 0.
- Consumer lag: offset lag và tuổi event chưa xử lý; offset đơn thuần không phản ánh thời gian chờ khi tải thay đổi.
- Recovery time: từ lúc loại bỏ lỗi đến lúc API đạt SLO và backlog/held quá hạn quay về ngưỡng công bố; báo service recovery và data catch-up riêng.
- Resource utilization: CPU, memory, GC, network, DB I/O/locks/connections, Redis command latency, Kafka disk/network.
- Scalability: speedup(n) = throughput(n)/throughput(1); efficiency(n) = speedup(n)/n; so ở cùng latency/error/durability target.

Safety test không chỉ kiểm tra counters cuối vì các lỗi có thể bù nhau. Lưu operation history, đối chiếu reservation/seat/allocation/ticket/payment, kiểm tra constraints liên tục và sau recovery. Tiền nhận thật không có vé phải được phân loại refund pending, không bị mất khỏi audit.

### 17.5 Mẫu kết quả chưa điền

| Strategy | Instances | Offered RPS | Durable holds/s | p95 / p99 | Rejection / technical error | Violations | Recovery | CPU / DB waits |
|---|---:|---:|---:|---|---|---:|---|---|
| A: DB row lock | Chưa đo | Chưa đo | Chưa đo | Chưa đo | Chưa đo | Chưa đo | Chưa đo | Chưa đo |
| B: Redis lock + DB | Chưa đo | Chưa đo | Chưa đo | Chưa đo | Chưa đo | Chưa đo | Chưa đo | Chưa đo |
| C: Lua + durable DB | Chưa đo | Chưa đo | Chưa đo | Chưa đo | Chưa đo | Chưa đo | Chưa đo | Chưa đo |
| A2: Conditional update | Chưa đo | Chưa đo | Chưa đo | Chưa đo | Chưa đo | Chưa đo | Chưa đo | Chưa đo |

Phân tích kết quả cần phân biệt safety và liveness. Database row lock có thể đúng nhưng chậm trên hot row. Distributed lock có thể tăng round-trip và vẫn cần DB. Lua có thể giảm cạnh tranh vào DB nhưng có thêm recovery/cross-store reconciliation. Chấp nhận từ chối/đợi khi không biết writer có thẩm quyền là lựa chọn consistency; catalog/cache có thể stale để giữ availability. Không gán đơn giản “CP/AP” cho toàn bộ sản phẩm.

## 18. Triển khai, HA và horizontal scaling

### 18.1 Dev và thực nghiệm

Monorepo hoặc nhiều repo đều được, nhưng mỗi service build/deploy riêng. Docker Compose chạy PostgreSQL, Redis, Kafka, Debezium, OIDC provider, observability và MoMo simulator. One-node broker/dev DB không được dùng làm bằng chứng HA production.

Kubernetes staging/test cần resource requests/limits và cấu hình tái lập. Benchmark load generator nằm ngoài cụm service hoặc có tài nguyên tách biệt để không tranh CPU tạo kết quả giả. Artifact test lưu script, config, seed, raw metric, biểu đồ và fault timeline.

### 18.2 Production có HA

- Một region, nhiều availability zone khi hạ tầng cho phép; chưa dùng active-active inventory đa vùng. Mỗi inventory shard có một writer được fencing.
- PostgreSQL HA với chính sách synchronous replication cho dữ liệu quan trọng nếu muốn không mất acknowledged commit trong lỗi thuộc phạm vi bảo vệ; fencing primary cũ bắt buộc. Async replica đơn thuần không cho phép hứa RPO=0.
- Nếu failover/restore có thể mất acknowledged write, tạm ngừng bán, đối soát allocation/PSP rồi mở lại; không blind reopen theo tồn khôi phục cũ. Backup/PITR là khả năng phục hồi, không thay thế zero-loss failover.
- Kafka đề xuất ba broker phân tán failure domain, RF3/minISR2; Redis primary/replica theo chế độ được chọn. Cluster không tự xóa các rủi ro mất write của Redis.
- Core service có ít nhất hai replica nếu cần chịu mất pod. Autoscale HTTP theo in-flight/latency/CPU và consumer theo lag + processing rate, có giới hạn do partition.
- Pre-scale trước giờ mở bán; HPA phản ứng sau spike thường không đủ nhanh. Đặt min replica riêng cho payment callback/TTL/check-in.
- Pod disruption budget, readiness, graceful shutdown/drain, consumer rebalance handling và migration backward compatible. Startup/liveness không được restart loop chỉ vì dependency tạm lỗi.
- Không scale Order/Inventory pods mà quên tổng DB pool. Khi DB hot row bão hòa, admission/bucket design quan trọng hơn thêm pod.

### 18.3 DR và vận hành

Encrypted backup, PITR và restore drill; xác định RPO/RTO theo lớp dữ liệu và ngân sách trước go-live. Backup local edge journal theo khả năng kết nối. Runbook cho late payment, stuck refund, Kafka backlog, lost Redis state, cancellation hàng loạt và scanner authority loss.

CI/CD gồm lint/format, unit test nghiệp vụ state machine, integration test DB/Kafka thật bằng Testcontainers, contract test MoMo, migration test, container/dependency scan và smoke test. Chaos/load suite chạy môi trường cô lập; không tự ý chèn lỗi production.

## 19. Lộ trình triển khai theo bằng chứng

| Giai đoạn | Nội dung | Điều kiện hoàn thành |
|---|---|---|
| 1. Chốt domain | Policy hoàn, phí, TTL, authority offline, ADR, schema/API/events | Ranh giới và bất biến được review |
| 2. Vertical slice | Reserve → Order → MoMo simulator → Ticket; PostgreSQL baseline | Happy path + duplicate/timeout/late payment đúng |
| 3. Độ bền | Outbox, CDC, inbox, durable Saga timer, reconciliation | Crash ở các commit boundary không mất/trùng tác động |
| 4. Traffic control | Waiting room, permit, rate limit, expiry worker | Spike không làm sập core; kiểm tra bypass/hold abuse |
| 5. Thực nghiệm | A/B/C-safe/A2, k6, dashboards, fault scenarios | Có raw results tái lập; zero safety violations |
| 6. Vận hành sự kiện | Ticket wallet, QR, scanner online/edge/offline policy | Check-in/revoke/refund và authority handover được kiểm chứng |
| 7. Marketplace đầy đủ | Duyệt BTC/sự kiện, reporting, fee version, ledger/settlement, notification | Traceability FR01–FR35 và UAT |
| 8. HA và nghiệm thu | Horizontal scaling, backup restore, runbooks, tài liệu | SLO đã đo, giới hạn tải công bố, các gap được đóng |

Không nên hoàn thiện toàn bộ CRUD trước rồi mới kiểm tra cơ chế chống oversell. Làm vertical slice chứng minh tồn vé–tiền–vé trước, vì đây là nơi có thể buộc đổi thiết kế dữ liệu.

## 20. Tài liệu bàn giao cần có

- system-design.md và ADR cho inventory authority, waiting room, Saga, fee snapshot, offline admission authority.
- data-model.md, migration theo service, index/constraint và ownership matrix.
- openapi.yaml, asyncapi.yaml, event schema, idempotency/error contracts.
- state-machines.md cho reservation/order/payment/refund/ticket/settlement.
- test-plan.md và benchmark-report.md với raw data, môi trường, seed, cách chạy, biểu đồ và giới hạn phép đo.
- deployment-guide.md, disaster-recovery.md, runbooks và dashboard/alert definitions.
- requirements-traceability.md ánh xạ FR/NFR → service → API → test case → bằng chứng.

Các deliverable này là đầu ra dự kiến khi triển khai. Bản hiện tại là tài liệu thiết kế, chưa tạo mã nguồn hệ thống, chưa chạy benchmark và chưa chứng minh đạt NFR bằng số đo.

## 21. Nguồn kỹ thuật chính thức

Các đề xuất domain, service boundary, TTL, resource và SLO trong tài liệu là phán đoán kiến trúc cho Tickeasy. Các nguồn dưới đây xác minh hành vi nền tảng, không phải bằng chứng hiệu năng của hệ thống chưa xây dựng. Truy cập ngày 02/10/2026.

- [S1 — PostgreSQL Explicit Locking](https://www.postgresql.org/docs/current/explicit-locking.html)
- [S2 — PostgreSQL Transaction Isolation](https://www.postgresql.org/docs/current/transaction-iso.html)
- [S3 — Redis Lua scripting](https://redis.io/docs/latest/develop/programmability/eval-intro/)
- [S4 — Redis Distributed Locks](https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/)
- [S5 — Redis keyspace notification timing](https://redis.io/docs/latest/develop/pubsub/keyspace-notifications/)
- [S6 — Debezium Outbox Event Router](https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html)
- [S7 — Apache Kafka Design](https://kafka.apache.org/41/design/design/)
- [S8 — MoMo Payment Notification](https://developers.momo.vn/v3/vi/docs/payment/api/result-handling/notification/)
- [S9 — MoMo Query Transaction](https://developers.momo.vn/v3/docs/payment/api/payment-api/query/)
- [S10 — MoMo Reverse & Refund](https://developers.momo.vn/v3/docs/payment/api/payment-api/refund/)
- [S11 — MoMo API Idempotency](https://developers.momo.vn/v3/docs/payment/api/result-handling/idempotency/)
- [S12 — k6 Constant Arrival Rate](https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/constant-arrival-rate/)
