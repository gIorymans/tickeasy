# Hạ tầng dev (ngữ cảnh cho agent)

Hạ tầng dev dùng chung của Tickeasy: PostgreSQL, MongoDB, Redis, Kafka (KRaft), Elasticsearch, Logstash, Kibana, MinIO, Prometheus, Grafana. Chạy bằng Docker Compose trên **một EC2 AWS** (`t3.xlarge`, `ap-southeast-1`), dựng và xóa bằng OpenTofu. Máy chủ **không có port public nào**: mọi truy cập đi qua Tailscale, host là `tickeasy-dev`. Cùng `compose.yaml` chạy được ở local (Docker Desktop, host `localhost`).

Địa chỉ và tài khoản từng dịch vụ: bảng trong [AGENTS.md](../AGENTS.md#2-lệnh-thực-tế).

## Cấu trúc

| Đường dẫn | Nội dung |
|---|---|
| `compose/compose.yaml` | 10 dịch vụ. Lõi chạy mặc định; `COMPOSE_PROFILES=observability` bật thêm Logstash, Kibana, Prometheus, Grafana |
| `compose/.env.example` | Biến cấu hình. `.env` ở local do bạn tạo; trên máy chủ do Terraform sinh |
| `compose/kafka-topics.txt`, `minio-buckets.txt` | Danh sách topic và bucket, `scripts/init-data.sh` tạo từ đây |
| `terraform/` | EC2, ổ data, security group không inbound, mật khẩu ngẫu nhiên, auth key Tailscale. Templates cloud-init nằm trong `templates/` |
| `scripts/infra.ps1` | Điều phối các lệnh `task` (PowerShell 5.1) |
| `Taskfile.yml` | Định nghĩa lệnh `task` (được include từ `Taskfile.yml` ở gốc repo) |
| [GUIDE.md](GUIDE.md) | Hướng dẫn kết nối cho thành viên team |
| [BUILDSTEP.md](BUILDSTEP.md) | Kế hoạch và quyết định đã chốt khi dựng hạ tầng |

## Cách hoạt động

- `task up`: OpenTofu tạo VM, cloud-init cài Docker (data-root trên ổ data `/data`) và join Tailscale, rồi `deploy` đẩy `compose/` và `scripts/` lên `/opt/tickeasy` qua SSH và chạy `docker compose up -d --wait`.
- Máy chủ giữ `.env` riêng ở `/opt/tickeasy/compose/.env`; `deploy` không bao giờ ghi đè nó.
- `destroy` xóa VM, ổ đĩa và gọi Tailscale API xóa node (provider không có resource xóa thiết bị).
- Đổi `user_data` hoặc AMI không tự dựng lại VM (`ignore_changes`): cần `task destroy` rồi `task up`.

## Quy tắc cho agent

- Không chạy `task up`, `start`, `deploy`, `destroy` khi chưa được yêu cầu: chúng tốn tiền hoặc xóa dữ liệu. Chỉ `task status`, `task local:*` và đọc file là an toàn.
- Không đọc, in hay commit: `terraform/secrets.auto.tfvars`, `terraform/terraform.tfstate*`, mọi file `.env`. Mật khẩu dịch vụ do người vận hành cấp, không tự đoán.
- Sửa `compose/` xong cần `task deploy` mới có hiệu lực trên máy chủ. Phiên bản dịch vụ bám [system-architecture.md](../docs/03-architecture/system-architecture.md).
- Comment trong file cấu hình viết bằng tiếng Anh.

## Bẫy đã gặp

- MongoDB 8.0 không khởi động trên Linux kernel từ 6.19 (SERVER-121912). `compose.yaml` đặt `GLIBC_TUNABLES=glibc.pthread.rseq=1` cho mongodb; giá trị `=0` **không** hoạt động.
- MinIO đã gỡ image chính thức khỏi Docker Hub. Dùng fork `pgsty/minio` qua biến `MINIO_IMAGE`.
- Kafka phải truy cập bằng tên `tickeasy-dev:9094`, không dùng IP, vì broker trả địa chỉ advertised cho client.
- Git Bash trên Windows đổi `/opt/...` thành đường dẫn Windows: đặt `MSYS_NO_PATHCONV=1` khi gọi `docker exec`.
- PowerShell 5.1 coi mọi dòng stderr của lệnh native là lỗi: `infra.ps1` kiểm tra exit code thủ công, đừng bật `$ErrorActionPreference = 'Stop'`.
- IP Tailscale của `tickeasy-dev` đổi mỗi lần dựng lại VM; tên thì không. Luôn dùng tên.
