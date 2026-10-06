# Tickeasy - Hướng dẫn cho coding agent

> Chỉ dẫn làm việc trong repo Tickeasy cho mọi coding agent (Claude Code, Codex).

---

## 1. Hiện trạng

- Tài liệu standard, requirement, business và kiến trúc tổng thể đã chốt, là nguồn sự thật. Không tự sửa các tài liệu này khi chưa được yêu cầu;
- Bản đồ tài liệu: [docs/README.md](docs/README.md). Đọc tài liệu liên quan trước khi làm, không suy diễn nghiệp vụ.
- Cây thư mục: <BỔ SUNG SAU>

---

## 2. Lệnh thực tế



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
