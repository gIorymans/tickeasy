# Tickeasy - Hướng dẫn cho coding agent

> Chỉ dẫn làm việc trong repo Tickeasy cho mọi coding agent (Claude Code, Codex).

---

## 1. Hiện trạng

- Tài liệu standard, requirement, business và kiến trúc tổng thể đã chốt, là nguồn sự thật. Không tự sửa các tài liệu này khi chưa được yêu cầu;
- Bản đồ tài liệu: [docs/README.md](docs/README.md). Đọc tài liệu liên quan trước khi làm, không suy diễn nghiệp vụ.
- Cây thư mục chính:
  - `apps/web`: Web App (Next.js).
  - `apps/mobile`: Scanner App (Flutter).
  - `services/api-gateway`: API Gateway.
  - `services/{identity,catalog,booking,payment,ticketing,analytics,notification}`: các Spring Boot service nghiệp vụ.
  - `libs/tickeasy-common`: thư viện Java dùng chung (`common-core`, `common-web`, `common-jpa`, `common-kafka`, `common-grpc`, `common-redis`, `common-observability`).
  - `libs/tickeasy-contracts`: chỗ đặt contract dùng chung sau này (`api-contracts`, `event-contracts`).
  - `infra`: hạ tầng dev/deploy.
  - `docs`: tài liệu chuẩn, requirement, business, kiến trúc, ADR.

---

## 2. Lệnh thực tế

Backend (Maven multi-module từ thư mục gốc, Java 21; `mvn` mặc định trên máy có thể là Java 8, phải trỏ JDK 21):

- `mvn clean package -DskipTests`: build tất cả; `mvn -pl services/<tên> -am clean package`: build một service kèm module phụ thuộc.
- `.\run.ps1 [service...]`: chạy service (cổng 8081-8087 theo thứ tự identity → notification; `fe` là Web App cổng 3000, chỉ chạy khi nêu tên); `-Install` build trước khi chạy, `-List` liệt kê, `-d` chạy ngầm (log ở `.tools/run-logs`, dừng bằng `-Stop`), `-t` mở mỗi service một tab Windows Terminal.

Hạ tầng dev (chi tiết: [infra/README.md](infra/README.md)). Chạy từ thư mục gốc, cần PowerShell trên Windows:

- `task up`, `task stop`, `task start`, `task destroy`: dựng, dừng, bật, xóa máy chủ dev trên AWS. `task deploy` đẩy `infra/compose` và `infra/signoz` lên máy chủ rồi áp dụng. `task status` xem trạng thái, `task logs -- <service>` xem log.
- Không tự chạy `task up`, `task start` hay `task destroy` khi chưa được yêu cầu: chúng tốn tiền hoặc xóa dữ liệu.

Địa chỉ dịch vụ dev (host `tickeasy-dev`, cần bật Tailscale):

| Dịch vụ | Địa chỉ | Tài khoản |
|---|---|---|
| PostgreSQL | `tickeasy-dev:5432` | user `tickeasy`; database `identity`, `catalog`, `booking`, `payment`, `ticketing`, `analytics`, `notification` |
| MongoDB | `tickeasy-dev:27017` | user `tickeasy`, `authSource=admin` |
| Redis | `tickeasy-dev:6379` | chỉ mật khẩu |
| Kafka | `tickeasy-dev:9094` | không xác thực |
| Elasticsearch | `http://tickeasy-dev:9200` | user `elastic` |
| MinIO | S3 `http://tickeasy-dev:9000`, console `:9001` | user `tickeasy` |
| SigNoz | UI `http://tickeasy-dev:8080` | tài khoản admin tạo lần đầu trên giao diện |
| SigNoz OTLP | gRPC `tickeasy-dev:4317`, HTTP `tickeasy-dev:4318` | không xác thực; service gửi traces, metrics, logs vào đây |

## 3. Kiến trúc mức cao

- **Client:** Web App (Next.js) và Scanner App (Flutter).
- **Lớp biên:** API Gateway là điểm vào duy nhất.
- **Service nghiệp vụ (Spring Boot, Java 21):** Identity, Catalog, Booking, Payment, Ticketing, Analytics, Notification.
- **Giao tiếp:** client gọi Gateway bằng REST; service gọi đồng bộ nhau bằng gRPC; bất đồng bộ và saga qua Kafka.
- **Dữ liệu:** PostgreSQL, MongoDB, Elasticsearch, Redis, MinIO, SQLite.
- **Bên ngoài và giám sát:** MoMo, Mail/SMS; SigNoz (OTLP) cho traces, metrics và logs. Elasticsearch chỉ để tìm kiếm sự kiện.

---

## 4. Quy ước gốc bắt buộc

Nguồn đầy đủ: [software-development-standard.md](docs/00-standard/software-development-standard.md).

---


## 5. Quy tắc cập nhật file này

- Chỉ cập nhật khi thực sự cần: lệnh thay đổi hoặc lần đầu có lệnh thật, kiến trúc mức cao thay đổi, phát hiện một bẫy đã khiến agent hoặc người làm sai.
- Không ghi: nhật ký công việc, trạng thái task, mô tả từng file, nội dung đã có trong `docs/` (chỉ dẫn link), điều có thể suy ra ngay từ code.
- Sửa hoặc xóa dòng đã lỗi thời thay vì viết thêm dòng mới bên cạnh. Giữ file ngắn.

---
