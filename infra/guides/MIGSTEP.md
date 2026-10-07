# Các bước chuyển hạ tầng dev sang SigNoz

> Danh sách việc cần làm để thay Logstash, Kibana, Prometheus, Grafana bằng SigNoz (Docker Compose, cài bằng Foundry) trên hạ tầng dev.

---

## 1. Chuẩn bị file SigNoz

**1.1. Sinh cấu hình bằng Foundry**

- [x] 1. Cài `foundryctl` v0.3.0 (có bản Windows, Linux, macOS): tải `foundry_<os>_<arch>.tar.gz` từ [GitHub Releases](https://github.com/SigNoz/foundry/releases/tag/v0.3.0), kiểm tra SHA-256 với file checksums, giải nén. Hoặc `curl -fsSL https://signoz.io/foundry.sh | bash` trên Linux, macOS, WSL 2. Thêm `--no-ledger --no-updater` để tắt gửi thống kê và kiểm tra cập nhật.
- [x] 2. Tạo `infra/signoz/casting.yaml` có ghim phiên bản (mặc định Foundry dùng tag `latest`, không ghim thì mỗi lần deploy có thể lên bản khác):
  ```yaml
  apiVersion: v1alpha1
  metadata:
    name: signoz
  spec:
    deployment:
      mode: docker
      flavor: compose
    signoz:
      spec:
        image: signoz/signoz:v0.145.0
    ingester:
      spec:
        image: signoz/signoz-otel-collector:v0.144.12
  ```
  Chạy `foundryctl forge -f casting.yaml -p pours`. Chỉ ghi `version:` không có tác dụng, phải ghi `image:` đầy đủ. Hai tag trên là bản mới nhất trên Docker Hub ngày 2026-10-07, kiểm tra lại trước khi chốt.
- [x] 3. Đọc `pours/deployment/compose.yaml` vừa sinh và đối chiếu mục 5 (kết quả kiểm chứng).
- [x] 4. Tạo `infra/signoz/compose.override.yaml` đặt `mem_limit` cho `signoz-telemetrystore-clickhouse-0-0` (khoảng 3 đến 4 GB), vì Foundry không có tùy chọn giới hạn RAM. Commit `casting.yaml`, `compose.override.yaml` và thư mục `pours/` vào `infra/signoz/`.

---

## 2. Gỡ bộ cũ khỏi repo

**2.1. Compose, biến môi trường, thư mục cấu hình**

- [x] 5. Trong `compose/compose.yaml`: xóa service `elasticsearch-setup`, `logstash`, `kibana`, `prometheus`, `grafana`, volume `prometheus-data`, `grafana-data` và comment "Observability group".
- [x] 6. Trong `compose/.env.example` và `terraform/templates/env.tftpl`: xóa `COMPOSE_PROFILES`, `KIBANA_SYSTEM_PASSWORD`, `GRAFANA_*`, `LOGSTASH_*`, `KIBANA_MEM_LIMIT`, `PROMETHEUS_MEM_LIMIT`, `GRAFANA_MEM_LIMIT`. Xóa tiếp phần sinh các mật khẩu này trong `terraform/main.tf` và `terraform/outputs.tf`.
- [x] 7. Xóa thư mục `compose/logstash`, `compose/prometheus`, `compose/grafana`.

**2.2. Script điều phối**

- [x] 8. Sửa `scripts/infra.ps1`: `Publish-Compose`, `stop`, `start`, `status`, `logs` chạy `docker compose` cho cả `compose/` và `signoz/` (với `signoz/`: `docker compose -f pours/deployment/compose.yaml -f compose.override.yaml`). Project SigNoz có tên riêng `signoz` và mạng riêng `signoz-network`, không đụng project `tickeasy-infra`. `Show-Endpoints` thay Grafana, Kibana, Logstash bằng SigNoz (cổng 8080) và OTLP (cổng 4317, 4318).

---

## 3. Triển khai lên máy chủ dev

**3.1. Đẩy lên và dọn dữ liệu cũ**

Lưu ý: bước 9 làm thay đổi máy chủ đang chạy, kiểm tra `df -h /data` còn dư dung lượng cho ClickHouse trước khi chạy.

- [x] 9. Chạy `task start` nếu máy chủ đang tắt, rồi `task deploy`. `--remove-orphans` gỡ container cũ, SigNoz lên cùng lúc.
- [x] 10. Dọn dữ liệu cũ qua `task ssh`: `docker volume rm` hai volume `prometheus-data` và `grafana-data`; xóa index `tickeasy-logs-*` trong Elasticsearch.

**3.2. Thiết lập và kiểm tra**

- [x] 11. Mở `http://tickeasy-dev:8080`, tạo tài khoản admin lần đầu và gửi cho team qua trình quản lý mật khẩu.
- [x] 12. Kiểm tra: `docker stats` xem RAM, `df -h /data` xem ổ đĩa, rồi `task stop` và `task start` để chắc chắn SigNoz tự lên lại.

---

## 4. Kết nối service và hoàn tất

**4.1. Gửi telemetry từ service**

- [x] 13. Chạy thử một ứng dụng Java với `-javaagent:opentelemetry-javaagent.jar` và các biến `OTEL_EXPORTER_OTLP_ENDPOINT=http://tickeasy-dev:4317`, `OTEL_EXPORTER_OTLP_PROTOCOL=grpc`, `OTEL_METRICS_EXPORTER=otlp`, `OTEL_LOGS_EXPORTER=otlp`, `OTEL_RESOURCE_ATTRIBUTES=service.name=<tên>`. Xác nhận thấy đủ traces, metrics, logs. Đã kiểm chứng với agent 2.32.0 (app thử, không phải Spring Boot vì máy dev chỉ có Java 8).

Lưu ý quan trọng: agent 2.x mặc định dùng `http/protobuf`. Gửi vào cổng 4317 (gRPC) mà không đặt `OTEL_EXPORTER_OTLP_PROTOCOL=grpc` sẽ bị `Connection reset`. Hoặc giữ mặc định và trỏ vào cổng 4318 (`http://tickeasy-dev:4318`).

**4.2. Chốt quyết định**

- [x] 14. Đổi trạng thái [ADR-0001](../../docs/06-adr/0001-signoz-observability.md) và bảng trong [docs/06-adr/README.md](../../docs/06-adr/README.md) từ Proposed sang Accepted.

---
