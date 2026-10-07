# Tickeasy - Hướng dẫn cho coding agent

> Chỉ dẫn làm việc trong repo Tickeasy cho mọi coding agent (Claude Code, Codex).

---

## 1. Hiện trạng

- Tài liệu standard, requirement, business và kiến trúc tổng thể đã chốt, là nguồn sự thật. Không tự sửa các tài liệu này khi chưa được yêu cầu;
- Bản đồ tài liệu: [docs/README.md](docs/README.md). Đọc tài liệu liên quan trước khi làm, không suy diễn nghiệp vụ.
- Cây thư mục: <BỔ SUNG SAU>

---

## 2. Lệnh thực tế

Hạ tầng dev (chi tiết: [infra/README.md](infra/README.md)). Chạy từ thư mục gốc, cần PowerShell trên Windows:

- `task up`, `task stop`, `task start`, `task destroy`: dựng, dừng, bật, xóa máy chủ dev trên AWS. `task deploy` đẩy thay đổi trong `infra/compose` lên máy chủ. `task local:up` và `task local:down` chạy stack trên Docker Desktop.
- Không tự chạy `task up`, `task start` hay `task destroy` khi chưa được yêu cầu: chúng tốn tiền hoặc xóa dữ liệu.
- Bẫy: Git Bash tự đổi `/opt/...` thành đường dẫn Windows, đặt `MSYS_NO_PATHCONV=1` khi gọi `docker exec`. MongoDB 8.0 không chạy trên Linux kernel từ 6.19 nên compose có `GLIBC_TUNABLES` (xem comment trong `compose.yaml`).

Địa chỉ dịch vụ dev (host `tickeasy-dev`, cần bật Tailscale; chạy local thì thay bằng `localhost`):

| Dịch vụ | Địa chỉ | Tài khoản |
|---|---|---|
| PostgreSQL | `tickeasy-dev:5432` | user `tickeasy`; database `identity`, `catalog`, `booking`, `payment`, `ticketing`, `analytics`, `notification` |
| MongoDB | `tickeasy-dev:27017` | user `tickeasy`, `authSource=admin` |
| Redis | `tickeasy-dev:6379` | chỉ mật khẩu |
| Kafka | `tickeasy-dev:9094` | không xác thực |
| Elasticsearch | `http://tickeasy-dev:9200` | user `elastic` |
| Logstash | `tickeasy-dev:5000` | TCP, mỗi dòng một JSON object, vào index `tickeasy-logs-*` |
| MinIO | S3 `http://tickeasy-dev:9000`, console `:9001` | user `tickeasy` |
| Kibana | `http://tickeasy-dev:5601` | user `elastic` |
| Grafana | `http://tickeasy-dev:3000` | user `admin` |
| Prometheus | `http://tickeasy-dev:9090` | không xác thực |

Mật khẩu do người vận hành cấp



## 3. Kiến trúc mức cao

- **Client:** Web App (Next.js) và Scanner App (Flutter).
- **Lớp biên:** API Gateway là điểm vào duy nhất.
- **Service nghiệp vụ (Spring Boot, Java 21):** Identity, Catalog, Booking, Payment, Ticketing, Analytics, Notification.
- **Giao tiếp:** client gọi Gateway bằng REST; service gọi đồng bộ nhau bằng gRPC; bất đồng bộ và saga qua Kafka.
- **Dữ liệu:** PostgreSQL, MongoDB, Elasticsearch, Redis, MinIO, SQLite.
- **Bên ngoài và giám sát:** MoMo, Mail/SMS; Prometheus + Grafana cho metrics, Logstash + Elasticsearch + Kibana cho log.

---

## 4. Quy ước gốc bắt buộc

Nguồn đầy đủ và bắt buộc: [software-development-standard.md](docs/00-standard/software-development-standard.md).

---


## 5. Quy tắc cập nhật file này

- Chỉ cập nhật khi thực sự cần: lệnh thay đổi hoặc lần đầu có lệnh thật, kiến trúc mức cao thay đổi, phát hiện một bẫy đã khiến agent hoặc người làm sai.
- Không ghi: nhật ký công việc, trạng thái task, mô tả từng file, nội dung đã có trong `docs/` (chỉ dẫn link), điều có thể suy ra ngay từ code.
- Sửa hoặc xóa dòng đã lỗi thời thay vì viết thêm dòng mới bên cạnh. Giữ file ngắn.

---
