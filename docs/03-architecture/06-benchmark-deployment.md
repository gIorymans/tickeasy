# Benchmark, kiểm thử và triển khai hệ thống

> Tài liệu quy định bộ benchmark có thể tái lập, kịch bản load/stress/spike/chaos, cách đánh giá trade-off, chiến lược horizontal scaling, container hóa và triển khai production.

---

## 1. Mục tiêu thực nghiệm

Benchmark phải trả lời bốn câu hỏi: hệ thống đạt SLO ở tải mục tiêu hay không; giới hạn bão hòa ở đâu; chiến lược concurrency nào giữ đúng dữ liệu với chi phí hợp lý; và tăng instance có tạo thêm throughput thực hay chỉ chuyển bottleneck sang database/Redis/Kafka.

Môi trường test phải gần production về version, topology và network; tách load generator khỏi cluster; khóa resource request/limit; ghi Git SHA, image digest, schema version, dataset seed và cấu hình. Mỗi run có warm-up, steady period, cool-down và ít nhất năm lần lặp. Không so sánh hai chiến lược với dataset/cache state khác nhau.

---

## 2. Dataset và workload

| Dataset | Quy mô |
|---|---|
| Catalog | 10.000 sự kiện, 30.000 suất diễn |
| Hot show GA | 100, 1.000 và 50.000 vé theo từng bài test |
| Hot show seated | 100 và 10.000 ghế |
| Accounts | 100.000 account, phân phối tenant hợp lý |
| Existing orders | Tối thiểu 1 triệu để index có hình dạng thực |
| Kafka | Có background traffic và backlog seed tùy case |

Workload duyệt sự kiện và mua vé phải tách profile. Profile hỗn hợp tham khảo: 70% catalog/search, 15% queue poll, 8% availability, 5% reserve/order, 2% payment status. Bài contention dùng riêng 100% reserve vào cùng show để đo giới hạn thực của engine.

---

## 3. Ma trận load test

| Test | Tải | Thời lượng | Mục tiêu |
|---|---|---|---|
| Smoke | 10 VU | 5 phút | Xác nhận script và assertion |
| Baseline | 100 VU | 15 phút | Mốc so sánh không contention |
| Load | 1.000 VU | 30 phút | Kiểm NFR P95 dưới 500 ms |
| Concurrency | 1.000/5.000/10.000 VU tranh 100 vé | 5 run/cấu hình | Oversell bằng 0; so sánh ba strategy |
| Stress | Tăng 500 VU mỗi 5 phút đến lỗi | Đến saturation | Tìm knee point và bottleneck |
| Spike | 0 → 10.000 VU trong 10 giây | 15 phút | Kiểm waiting room/backpressure |
| Soak | 1.000 VU | 8–24 giờ | Memory leak, pool, disk, lag |
| Recovery | 3.000 VU kèm fault | Theo kịch bản | Đo recovery time và hội tụ |
| Scale | 1, 2, 4, 8 instance | Cùng workload | Đo efficiency của horizontal scaling |

k6 là lựa chọn chính vì script-as-code và metric/tag tốt; JMeter chỉ dùng khi đội đã có bộ test hoặc cần plugin đặc thù. Load generator tạo idempotency key đúng; một suite riêng cố ý retry cùng key và một suite dùng key khác để mô phỏng cạnh tranh thật.

---

## 4. Chỉ số và tiêu chí đạt

**4.1. Chỉ số bắt buộc**

Thu thập throughput thành công theo business operation, P50/P95/P99, error và timeout rate, overselling rate, duplicate ticket/payment/refund, queue wait, admission rate, Kafka consumer lag/oldest age, recovery time, CPU, memory, GC, network, disk IOPS, database connection/lock wait và Redis utilization.

Overselling rate được tính bằng `max(0, sold + active_held - capacity) / capacity`; tiêu chí đạt là đúng 0 trong mọi run. HTTP 409 hết vé là kết quả nghiệp vụ, không gộp vào system error; báo cáo riêng success, sold-out, throttled và system failure.

**4.2. Quality gate**

- Không vi phạm bất biến hoặc duplicate financial side effect.
- Ở 1.000 concurrent users, P95 endpoint trong scope dưới 500 ms và system error dưới 1%.
- Sau spike, hệ thống không cascade failure; queue tăng có kiểm soát và drain được.
- Consumer critical không vượt lag-age SLO; sau fault hội tụ đầy đủ.
- Scale-out có hiệu suất được báo cáo; không tuyên bố scalable nếu 2× pod chỉ tăng throughput không đáng kể.

Ngưỡng error, lag và recovery chính thức cần product/SRE phê duyệt sau baseline đầu tiên. Báo cáo không che kết quả bằng average; luôn trình bày percentile và tail.

---

## 5. So sánh concurrency có kiểm soát

Ba build hoặc feature flag `DB_LOCK`, `DISTRIBUTED_LOCK`, `REDIS_LUA` phải dùng cùng API, business rule và durability level đã công bố. Chạy trên cùng resource quota, dataset snapshot, arrival-rate model và random seed. Tách test vé GA và seat cụ thể.

| Kết quả cần báo cáo | Cách diễn giải |
|---|---|
| Max safe throughput | Throughput cao nhất vẫn đạt correctness và latency gate |
| Tail latency | P99 thể hiện queue/lock contention tốt hơn average |
| Saturation point | Tải khi latency tăng phi tuyến hoặc error vượt gate |
| Resource/request | CPU, DB time, Redis ops và network trên reservation thành công |
| Recovery | State hội tụ sau crash/failover trong bao lâu |
| Operational risk | Failure mode, độ khó debug và phụ thuộc hạ tầng |

Khuyến nghị dự kiến là Redis Lua cho flash sale, DB locking cho tải thường/fallback và không chọn distributed lock trừ khi kết quả cho thấy lợi ích rõ sau khi tính fencing/complexity. Đây chỉ là giả thuyết; quyết định cuối phải ghi ADR kèm số liệu.

---

## 6. Fault injection

Fault được đưa vào sau khi baseline ổn định: kill pod Inventory/Saga/consumer; delay/drop Redis/PostgreSQL/Kafka/MoMo; Redis failover; database promote; duplicate và reorder Kafka message; dừng consumer tạo backlog; làm chậm MoMo callback qua TTL; clock skew ở client; disk pressure và CPU throttling.

Mỗi case có steady-state hypothesis, blast radius, abort condition và rollback. Ví dụ payment timeout: mọi giao dịch cuối cùng ở một trong `SUCCEEDED`, `FAILED`, `REFUNDED` hoặc `MANUAL_REVIEW`; không order `CONFIRMED` thiếu ticket; giao dịch success trễ không còn inventory phải có đúng một refund.

Fault injection không chạy production nếu chưa chứng minh ở staging và chưa có runbook/on-call. Production game day bắt đầu với một show test hoặc traffic nhỏ, có kill switch.

---

## 7. Horizontal scaling

Gateway, Waiting Room API, Catalog/Search, Order API và stateless consumer scale ngang. Inventory API scale được nhưng hot key vẫn tuần tự tại Redis shard/DB row; vì vậy admission shaping và data partitioning quan trọng hơn tăng pod mù quáng. Kafka consumer tối đa hữu dụng bằng partition count. Database ưu tiên scale-up cho primary, read replica cho đọc và partition/shard chỉ khi số liệu chứng minh.

HPA dùng CPU kết hợp request concurrency/latency; KEDA dùng Kafka lag-age và queue depth. Scale-out chủ động trước giờ mở bán theo lịch vì reactive autoscaling luôn có độ trễ. PodDisruptionBudget, topology spread và anti-affinity tránh mất toàn bộ replica trong một zone. Startup probe ngăn traffic trước khi cache/client sẵn sàng.

Scalability efficiency ở `n` instance được tính `throughput(n) / (n × throughput(1))`. Báo cáo 1/2/4/8 instance kèm P99 và cost trên 1.000 reservation, vì throughput tăng nhưng latency/cost xấu vẫn là trade-off không tốt.

---

## 8. Container và Kubernetes

Image multi-stage, pin dependency, chạy non-root, read-only root filesystem, drop Linux capabilities và có health endpoint riêng. Image được scan, tạo SBOM, ký và promote cùng digest qua dev–staging–production; không rebuild giữa môi trường.

Kubernetes chia namespace theo môi trường, NetworkPolicy default deny, ServiceAccount/workload identity riêng, secret lấy từ secret manager. Deployment dùng rolling/canary; migration theo expand–migrate–contract và chạy job riêng trước app version cần schema mới. Consumer thay đổi event schema phải backward compatible trong cửa sổ rollout.

PostgreSQL, Kafka và Redis ưu tiên managed service đa availability zone; nếu tự quản lý phải có operator, backup, failover test và đội trực phù hợp. Local development dùng Docker Compose; staging dùng topology thu nhỏ nhưng cùng phiên bản/component.

---

## 9. Pipeline kiểm thử và phát hành

Pipeline lần lượt chạy lint/unit, contract/schema compatibility, integration với PostgreSQL/Redis/Kafka thật, migration test, security/SBOM scan, build/sign image, deploy ephemeral, smoke và performance gate nhỏ. Full load/soak/chaos chạy theo lịch hoặc trước release lớn, không nhất thiết mỗi commit.

Canary quan sát error, P95/P99, invariant, Saga age và consumer lag trước tăng traffic. Rollback application không rollback migration phá hủy; dùng feature flag và schema tương thích. Feature flag concurrency strategy chỉ dành cho benchmark/canary có cô lập, không chia ngẫu nhiên hai strategy cùng sửa một inventory bucket.

---

## 10. Cấu trúc artifact đề xuất

| Đường dẫn | Nội dung |
|---|---|
| `tests/performance/k6/` | Scenario, workload profile và custom metrics |
| `tests/chaos/` | Fault manifest và steady-state assertion |
| `deploy/compose/` | Môi trường local tích hợp |
| `deploy/helm/` | Helm chart/service values |
| `deploy/observability/` | Dashboard, alert rule, collector config |
| `reports/performance/` | Raw result, cấu hình, biểu đồ và kết luận |
| `docs/adr/` | Quyết định concurrency, Kafka key, TTL và data store |

Mỗi báo cáo benchmark phải ghi commit, thời gian, topology, dataset, lệnh chạy, raw output, dashboard snapshot, sai số, kết luận và giới hạn. Chỉ raw result có thể tái lập mới được dùng để khẳng định capacity.

---

## 11. Phân tích trade-off

| Lựa chọn | Consistency | Latency/Throughput | Scalability | Chi phí đánh đổi |
|---|---|---|---|---|
| DB lock | Mạnh, dễ audit | Tail latency cao khi hot row | Bị giới hạn primary | Đơn giản vận hành |
| Distributed lock + DB | Mạnh nếu fencing đúng | Thêm network/lease | Scale vừa | Complexity và failure mode cao |
| Redis Lua + DB ledger | Atomic hot path, hội tụ bền vững | Tốt nhất dự kiến | Scale theo shard, hot key còn giới hạn | Reconciliation và failover phức tạp |
| Sync chain toàn bộ | Trạng thái tức thời hơn | Latency/coupling cao | Khó cô lập | Debug trực quan hơn |
| Kafka + Saga | Eventual giữa service | Absorb spike tốt | Consumer scale độc lập | Duplicate, ordering, compensation |

Thiết kế chọn consistency mạnh tại inventory/payment/ticket, eventual consistency tại read model và reporting. Waiting Room chủ động tăng thời gian chờ bên ngoài critical section để giảm latency và lỗi bên trong. Đây là đánh đổi có lợi: người dùng thấy hàng đợi minh bạch thay vì timeout ngẫu nhiên, trong khi hệ thống bảo toàn dữ liệu và throughput hữu ích.
