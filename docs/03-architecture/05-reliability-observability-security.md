# Độ tin cậy, quan sát và bảo mật hệ thống

> Tài liệu định nghĩa SLO, cơ chế phục hồi, mô phỏng lỗi, metrics, logging, distributed tracing, cảnh báo và các kiểm soát bảo mật cho Tickeasy.

---

## 1. SLO và error budget

| User journey | SLI | SLO khởi đầu |
|---|---|---|
| Xem/tìm sự kiện | Tỷ lệ request thành công và latency | 99,9%; P95 dưới 300 ms từ origin |
| Join/poll waiting room | Tỷ lệ thành công | 99,95%; P95 dưới 200 ms |
| Reserve sau admission | Correct response và latency | 99,9%; P95 dưới 500 ms, P99 dưới 1 giây |
| Xác nhận payment webhook | Thời gian ghi nhận bền vững | 99,99%; P95 dưới 1 giây |
| Phát vé sau payment | Payment-to-ticket latency | 99,9% dưới 30 giây |
| Check-in online | Scan-to-result | 99,9% dưới 1 giây |
| Tính đúng tồn kho | Overselling rate | 0 tuyệt đối |

Các số ngoài yêu cầu đã có là mục tiêu đề xuất và cần phê duyệt. Availability không được che lấp correctness: một reserve trả thành công nhưng mất dữ liệu là lỗi nặng hơn response 5xx. Error budget dùng để quyết định tốc độ phát hành; oversell hoặc duplicate charge/ticket kích hoạt freeze release bất kể budget còn lại.

---

## 2. Failure mode và cách phục hồi

| Failure | Hành vi mong đợi | Kiểm chứng |
|---|---|---|
| Inventory pod crash giữa request | Client dùng operation ID truy trạng thái; pod khác takeover | Kill pod tại từng failpoint |
| Redis primary failover | Tạm giảm/dừng admission; không bán khi state mơ hồ; rebuild từ ledger | Failover lúc 5.000 VU |
| PostgreSQL failover | Circuit mở, request pending/fail closed, retry idempotent | Promote replica và đo RTO |
| Outbox publisher crash | Row còn lại hoặc event bị publish lặp; consumer khử trùng | Crash trước/sau publish ack |
| Consumer crash | Partition rebalance; message xử lý lại không lặp side effect | Kill trước offset commit |
| Duplicate/out-of-order event | Inbox bỏ duplicate; aggregate version bỏ/hoãn event cũ | Inject có chủ đích |
| MoMo timeout | Trạng thái UNKNOWN, query/reconcile; không tạo payment mới mù | Timeout và callback trễ |
| Kafka backlog | Scale consumer, hạ admission, bảo toàn critical flow | Throttle consumer 30 phút |
| Network partition | Timeout ngắn, circuit breaker, fencing/CAS | Toxiproxy latency/drop |
| Hết TTL cùng lúc payment | Chỉ commit hoặc expire thắng; nếu đã tái cấp thì refund | Đồng bộ clock quanh boundary |

Recovery time được đo từ lúc fault bắt đầu đến khi error rate, lag và latency trở lại SLO, đồng thời reconciliation không còn sai lệch. Không coi service “up” chỉ vì health endpoint trả 200.

---

## 3. Health, timeout và graceful degradation

Liveness chỉ phản ánh process có treo; readiness kiểm tra khả năng nhận traffic nhưng không buộc mọi dependency phụ phải sống. Pod ngừng readiness trước khi drain; consumer dừng fetch, hoàn tất hoặc rollback transaction rồi commit offset. Timeout giảm dần theo call chain để caller còn thời gian xử lý; retry không vượt deadline tổng.

Khi Search lỗi, hệ thống có thể phục vụ danh sách cache. Khi Notification/Reporting lỗi, bán vé tiếp tục và backlog được giữ. Khi Payment lỗi, reservation giữ đến TTL nhưng không được giả thành công. Khi Inventory hoặc nguồn sự thật không xác định, reserve fail closed. Check-in chuyển offline theo dữ liệu đã mã hóa trên thiết bị và đồng bộ sau.

---

## 4. Observability architecture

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
    Services("Services và consumers<br/>OpenTelemetry SDK")
    Collector("OpenTelemetry Collector<br/>batch, enrich, sample")
    Prom[("Prometheus<br/>metrics")]
    Logs[("Loki/OpenSearch<br/>structured logs")]
    Traces[("Tempo/Jaeger<br/>distributed traces")]
    Grafana("Grafana<br/>dashboard và alert")
    Pager("On-call<br/>Pager/Chat")

    Services --> Collector
    Collector --> Prom
    Collector --> Logs
    Collector --> Traces
    Prom --> Grafana
    Logs --> Grafana
    Traces --> Grafana
    Grafana --> Pager

    classDef gateway fill:#fff3e0,stroke:#ff9800,stroke-width:2px,color:#e65100;
    classDef service fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef data fill:#f3e5f5,stroke:#9c27b0,stroke-width:2px,color:#4a148c;
    classDef external fill:#eceff1,stroke:#607d8b,stroke-width:2px,color:#263238;
    class Services service;
    class Collector gateway;
    class Prom,Logs,Traces data;
    class Grafana,Pager external;
```

**4.1. Metrics**

Áp dụng RED cho service và USE cho tài nguyên. Metrics cốt lõi gồm request rate/error/duration; admission rate, queue depth/wait age; reserve outcome; inventory available/held/sold; oversell invariant violation; reservation expiry delay; payment unknown/late/refund; Kafka consumer lag và oldest message age; outbox unpublished age; DLQ count; Saga age/state; ticket issuance delay; check-in conflict; DB pool saturation/lock wait/deadlock; Redis latency, evictions và Lua duration.

Không đưa `user_id`, `order_id`, `reservation_id` vào metric label vì cardinality cao; các ID này nằm trong log/trace. Histogram bucket phải bám SLO, không dùng bucket mặc định mù quáng.

**4.2. Logging**

Log JSON tối thiểu có UTC timestamp, level, service, environment, version, trace ID, span ID, request/event ID, message và error code. Log domain transition ở mức INFO; retry/circuit ở WARN; invariant hoặc mất dữ liệu ở ERROR/FATAL. PII, access token, payment payload nhạy cảm và QR secret bị redact tại source. Audit log append-only tách khỏi application log.

**4.3. Distributed tracing**

W3C Trace Context truyền qua HTTP/gRPC và Kafka headers. Producer span liên kết consumer span bằng event/correlation ID; Saga có trace hoặc span link qua các bước dài. Head sampling thấp cho traffic bình thường, tail sampling giữ 100% error, latency cao, payment và invariant violation.

---

## 5. Dashboard và cảnh báo

Grafana có dashboard Executive SLO, Ticket Sale Live, Inventory Correctness, Payment/Saga, Kafka, Database/Redis và Check-in. Màn hình mở bán phải hiển thị queue depth/age, admission rate, reserve success, sold/held/available, P95/P99, saturation, consumer lag và lỗi MoMo theo thời gian thực.

Alert ưu tiên symptom: oversell/invariant violation lập tức severity 1; payment succeeded nhưng chưa có ticket quá SLA severity 1; burn-rate SLO nhanh, oldest critical message, database/Redis saturation và reconciliation mismatch severity 2; backlog notification/report severity 3. Mỗi alert có owner, impact, dashboard, runbook và điều kiện kết thúc; tránh alert chỉ vì CPU cao nếu hành trình người dùng vẫn khỏe.

---

## 6. Bảo mật và phân tách tenant

WAF chống DDoS cơ bản; OAuth/OIDC, MFA cho admin/BTC nhạy cảm; access token ngắn hạn và refresh rotation. Authorization kiểm tại service bằng role cộng resource scope `organization_id/event_id`; không tin tenant ID do client tự khai. Service identity dùng mTLS và workload identity; secret nằm trong secret manager, không trong image/env file commit.

MoMo webhook kiểm chữ ký trên raw payload, timestamp, merchant, amount, order mapping và replay ID trước khi ghi inbox. Egress allowlist cho payment. Dữ liệu mã hóa TLS in transit và KMS at rest. Admin action, thay đổi inventory, refund, settlement, role và manual override đều có immutable audit event.

Supply chain dùng image tối giản, non-root, read-only filesystem, SBOM, scan dependency/image, ký image và policy admission. NetworkPolicy mặc định deny; database credential riêng cho từng service và chỉ quyền trên schema sở hữu.

---

## 7. Runbook tối thiểu

Runbook phải có: dừng/mở admission theo show; chuyển Inventory sang DB fallback; rebuild Redis state; xử lý payment UNKNOWN; replay DLQ an toàn; reconcile outbox/inbox; scale consumer; xử lý database failover; thu hồi admission/QR signing key; và cô lập show có invariant mismatch.

Mọi thao tác sửa dữ liệu production dùng công cụ có dry-run, approval, idempotency và audit; không sửa row thủ công. Sau incident severity 1/2 phải có postmortem không đổ lỗi, timeline từ trace/log, tác động định lượng, nguyên nhân hệ thống và action có owner/deadline.
