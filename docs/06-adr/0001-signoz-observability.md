# ADR-0001: Dùng SigNoz thay ELK và Prometheus/Grafana

- **Trạng thái**: Accepted
- **Ngày**: 2026-10-07
- **Người quyết định**: Team Tickeasy

---

## Bối cảnh

Kiến trúc ban đầu dùng hai bộ công cụ tách biệt: Logstash, Elasticsearch, Kibana cho log và Prometheus, Grafana cho metrics. Hệ thống chưa có distributed tracing, trong khi các service gọi nhau qua gRPC và Kafka nên khó lần theo một request xuyên service. Ba bộ công cụ riêng làm tăng việc vận hành và tốn khoảng 2,75 GB RAM giới hạn trên máy chủ dev.

## Quyết định

Thay toàn bộ Logstash, Kibana, Prometheus, Grafana bằng SigNoz self-host, cài bằng Foundry (Docker Compose). Service gửi traces, metrics, logs qua OTLP bằng OpenTelemetry Java agent. Elasticsearch giữ lại, chỉ phục vụ tìm kiếm sự kiện của Catalog Service.

Kế hoạch thực hiện: [infra/SIGNOZ-MIGRATION.md](../../infra/SIGNOZ-MIGRATION.md).

## Phương án đã cân nhắc

**Phương án A: Giữ ELK và Prometheus/Grafana, thêm Tempo hoặc Jaeger cho traces**

- **Ưu**: Hạ tầng đã chạy, không phải chuyển đổi.
- **Nhược**: Thêm một thành phần nữa; log, metrics, traces nằm ở ba nơi, khó liên kết với nhau.

**Phương án B: SigNoz (đã chọn)**

- **Ưu**: Một giao diện cho cả ba tín hiệu, liên kết log với trace qua `trace_id`; nhận OTLP chuẩn mở nên không bị khóa nhà cung cấp; ít thành phần phải tự vận hành hơn.
- **Nhược**: ClickHouse tốn RAM và ổ đĩa; Foundry còn mới (`v1alpha1`); mất đường dùng Grafana/Kibana quen thuộc.

## Hệ quả

- Metrics chuyển từ mô hình pull (Prometheus scrape) sang push (OTLP); service bỏ endpoint `/actuator/prometheus`.
- Chuẩn log JSON có `trace_id` trong [software-development-standard.md](../00-standard/software-development-standard.md) vẫn đúng, không cần sửa.
- Metrics hạ tầng (PostgreSQL, Redis, Kafka, MongoDB) chưa có; bổ sung sau bằng receiver của OTel Collector.