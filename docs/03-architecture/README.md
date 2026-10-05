# Bộ tài liệu kiến trúc hệ thống Tickeasy

> Bộ tài liệu mô tả kiến trúc mục tiêu cho nền tảng bán vé đa ban tổ chức, tập trung vào chống bán vượt, chịu tải đột biến, xử lý giao dịch phân tán và khả năng kiểm chứng bằng thực nghiệm.

---

## 1. Phạm vi tài liệu

Bộ thiết kế này bao phủ toàn bộ yêu cầu từ phân rã microservice, quyền sở hữu dữ liệu, High-Concurrency Ticketing Engine, Virtual Waiting Room, Reservation TTL, Kafka, Transactional Outbox, Saga, observability, kiểm thử hiệu năng đến triển khai và mở rộng ngang.

Thiết kế lấy các bất biến nghiệp vụ làm trung tâm: không bán vượt tồn kho; mỗi ghế chỉ thuộc tối đa một reservation còn hiệu lực hoặc một vé đã bán; callback thanh toán lặp lại không phát vé hai lần; và người mua chỉ có một đơn đang mở trên mỗi suất diễn.

---

## 2. Danh mục tài liệu

| Tài liệu | Nội dung chính |
|---|---|
| [01-system-architecture.md](01-system-architecture.md) | Bối cảnh, yêu cầu chất lượng, phân rã service, kiến trúc logic và luồng mạng |
| [02-data-architecture.md](02-data-architecture.md) | Database per service, mô hình dữ liệu, bất biến, phân vùng, sao lưu và quản trị dữ liệu |
| [03-ticketing-engine.md](03-ticketing-engine.md) | Waiting Room, rate limit, reservation TTL, chống overselling và ba chiến lược concurrency |
| [04-event-driven-saga.md](04-event-driven-saga.md) | Kafka, Outbox, idempotent consumer và Saga Reservation–Order–Payment–Ticket |
| [05-reliability-observability-security.md](05-reliability-observability-security.md) | Failure handling, SLO, metrics, log, trace, bảo mật và runbook |
| [06-benchmark-deployment.md](06-benchmark-deployment.md) | Benchmark, fault injection, tiêu chí đánh giá, horizontal scaling và triển khai |

---

## 3. Quyết định kiến trúc tóm tắt

| Chủ đề | Quyết định |
|---|---|
| Nguồn sự thật tồn kho | PostgreSQL của Inventory Service |
| Đường giữ chỗ mặc định | Redis Cluster dùng Lua atomic, sau đó ghi durable reservation qua luồng đồng bộ có kiểm chứng |
| Cơ chế an toàn cuối | Ràng buộc database, state machine đơn điệu, idempotency key và reconciliation |
| Điều tiết tải | Waiting Room theo từng suất diễn, admission token ký số, rate limit nhiều tầng |
| Giao tiếp | REST/gRPC cho quyết định tức thời; Kafka cho sự kiện và tác vụ không đồng bộ |
| Giao dịch phân tán | Orchestrated Saga, local transaction kết hợp Transactional Outbox |
| Delivery semantic | At-least-once; hiệu ứng nghiệp vụ exactly-once bằng idempotent consumer |
| Quan sát | OpenTelemetry, Prometheus, Grafana, log tập trung và trace liên service |
| Triển khai | Kubernetes đa availability zone, HPA/KEDA, managed PostgreSQL/Redis/Kafka ưu tiên |

---

## 4. Giả định và điểm cần xác nhận

Thiết kế dùng thời hạn giữ chỗ 10 phút theo tài liệu nghiệp vụ, một tài khoản chỉ có một đơn mở cho mỗi suất diễn, và MoMo là cổng thanh toán ban đầu. Mục tiêu tối thiểu là P95 dưới 500 ms với 1.000 người dùng đồng thời; riêng thao tác check-in online có mục tiêu dưới 1 giây.

Số tải cao hơn trong tài liệu benchmark là mục tiêu kiểm chứng năng lực và tìm giới hạn, không phải cam kết kinh doanh chưa được phê duyệt. Các con số instance, partition và connection pool là cấu hình khởi đầu; chỉ được chốt sau benchmark trên hạ tầng gần production.
