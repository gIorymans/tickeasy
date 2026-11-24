# Hạ tầng dev (ngữ cảnh cho agent)

Hạ tầng dev dùng chung của Tickeasy: PostgreSQL, MongoDB, Redis, Kafka (KRaft), Elasticsearch (chỉ để tìm kiếm), MinIO và SigNoz (traces, metrics, logs). Chạy bằng Docker Compose trên **một EC2 AWS** (`t3.large`, `ap-southeast-1`), dựng và xóa bằng OpenTofu. Máy chủ **không mở port dịch vụ nào ra internet**, chỉ mở UDP 41641 cho WireGuard của Tailscale: mọi truy cập đi qua Tailscale, host là `tickeasy-dev`.

Địa chỉ và tài khoản từng dịch vụ:

Địa chỉ dịch vụ dev (host `tickeasy-dev`, cần bật Tailscale; chạy local thì thay bằng `localhost`):

| Dịch vụ | Địa chỉ | Tài khoản |
|---|---|---|
| PostgreSQL | `tickeasy-dev:5432` | user `tickeasy`; database `identity`, `catalog`, `booking`, `payment`, `ticketing`, `analytics`, `notification` |
| MongoDB | `tickeasy-dev:27017` | user `tickeasy`, `authSource=admin` |
| Redis | `tickeasy-dev:6379` | chỉ mật khẩu |
| Kafka | `tickeasy-dev:9094` | không xác thực |
| Elasticsearch | `http://tickeasy-dev:9200` | user `elastic` |
| MinIO | S3 `http://tickeasy-dev:9000`, console `:9001` | user `tickeasy` |
| SigNoz | UI `http://tickeasy-dev:8080` | user `nguyen.tan.engr@gmail.com` |
| SigNoz OTLP | gRPC `tickeasy-dev:4317`, HTTP `tickeasy-dev:4318` | không xác thực; service gửi traces, metrics, logs vào đây |



## Cấu trúc

| Đường dẫn | Nội dung |
|---|---|
| `compose/` | Project `tickeasy-infra`: `compose.yaml` (6 dịch vụ lõi), `.env.example`, `kafka-topics.txt` và `minio-buckets.txt` (danh sách topic, bucket cần tạo), `postgres/init/` (script tạo các database của service) |
| `signoz/` | Project `signoz`: `casting.yaml` (Foundry), `pours/` (compose đã sinh, không sửa tay), `compose.override.yaml` (chỉnh tay, hiện đặt giới hạn RAM ClickHouse), `alerts/` (alert rule bật phòng chờ, áp dụng bằng `task signoz:alerts`) |
| `terraform/` | EC2, ổ data, security group chỉ inbound UDP 41641 (Tailscale), mật khẩu ngẫu nhiên, auth key Tailscale; `templates/` chứa cloud-init và `.env` của máy chủ |
| `scripts/` | `infra.ps1` điều phối các lệnh `task` (PowerShell 5.1); `signoz-alerts.ps1` tạo kênh webhook và alert rule qua API SigNoz; `init-data.sh` tạo topic Kafka và bucket MinIO từ hai file danh sách, `deploy` tự gọi |
| `Taskfile.yml` | Định nghĩa lệnh `task`, được include từ `Taskfile.yml` ở gốc repo |
| `guides/` | [GUIDE.md](guides/GUIDE.md) hướng dẫn kết nối cho team; [BUILDSTEP.md](guides/BUILDSTEP.md) kế hoạch dựng hạ tầng; [MIGSTEP.md](guides/MIGSTEP.md) các bước chuyển sang SigNoz kèm kết quả kiểm chứng (đã hoàn tất) |

## Cách hoạt động

- `task up`: OpenTofu tạo VM, cloud-init cài Docker (data-root trên ổ data `/data`) và join Tailscale, rồi `deploy` đẩy `compose/`, `signoz/`, `scripts/` lên `/opt/tickeasy` qua SSH và khởi động hai compose project: `tickeasy-infra` (lõi) và `signoz`.
- Máy chủ giữ `.env` riêng ở `/opt/tickeasy/compose/.env`; `deploy` không bao giờ ghi đè nó. SigNoz không dùng `.env`.
- `destroy` xóa VM, ổ đĩa và gọi Tailscale API xóa node (provider không có resource xóa thiết bị).
- Đổi `user_data` hoặc AMI không tự dựng lại VM (`ignore_changes`): cần `task destroy` rồi `task up`.

## Quy tắc cho agent

- Không chạy `task up`, `start`, `deploy`, `destroy` khi chưa được yêu cầu: chúng tốn tiền hoặc xóa dữ liệu. Chỉ `task status` và đọc file là an toàn.
- Sửa `compose/` hoặc `signoz/` xong cần `task deploy` mới có hiệu lực trên máy chủ. Phiên bản dịch vụ bám [system-architecture.md](../docs/03-architecture/system-architecture.md).
- Đổi phiên bản SigNoz: sửa `image:` trong `signoz/casting.yaml`, chạy lại `foundryctl forge -f casting.yaml -p pours`, xem diff `pours/` rồi deploy. Không sửa tay trong `pours/`.
- Comment trong file cấu hình viết bằng tiếng Anh.

## Bẫy đã gặp

- Catalog dùng transaction nhiều document cho suất diễn và bản sao sơ đồ ghế, cần MongoDB replica set. Compose cấu hình `rs0` một nút, key nội bộ được tạo và giữ trong volume `mongodb-config`; `init-data.sh` khởi tạo replica set nếu chưa có và chờ PRIMARY. Khi áp dụng cấu hình này cho dev hiện có, sao lưu MongoDB trước, rồi chạy `task deploy` theo quy trình vận hành; không xóa volume `mongodb-data`. MongoDB sẽ gián đoạn ngắn khi container được tạo lại. Không tự deploy nếu chưa được yêu cầu.
- Client ngoài Docker kết nối MongoDB qua `tickeasy-dev:27017` (local dùng `localhost`) với `replicaSet=rs0&directConnection=true` vì member dùng hostname nội bộ `mongodb:27017`. Client trong cùng mạng Compose có thể dùng `mongodb:27017`. Sau khi dựng Compose thủ công, chạy `bash ../scripts/init-data.sh` từ `infra/compose` để hoàn tất khởi tạo; kiểm tra ping đơn thuần chưa bảo đảm node đã PRIMARY. Replica set một nút chỉ dành cho dev, không cung cấp dự phòng.

- MongoDB 8.0 không khởi động trên Linux kernel từ 6.19 (SERVER-121912). `compose.yaml` đặt `GLIBC_TUNABLES=glibc.pthread.rseq=1` cho mongodb; giá trị `=0` **không** hoạt động.
- MinIO đã gỡ image chính thức khỏi Docker Hub. Dùng fork `pgsty/minio` qua biến `MINIO_IMAGE`.
- Kafka phải truy cập bằng tên `tickeasy-dev:9094`, không dùng IP, vì broker trả địa chỉ advertised cho client.
- Git Bash trên Windows đổi `/opt/...` thành đường dẫn Windows: đặt `MSYS_NO_PATHCONV=1` khi gọi `docker exec`.
- PowerShell 5.1 coi mọi dòng stderr của lệnh native là lỗi: `infra.ps1` kiểm tra exit code thủ công, đừng bật `$ErrorActionPreference = 'Stop'`.
- Security group không có inbound thì client sau NAT khó (4G, nhiều router nhà) không kết nối trực tiếp được, mọi lưu lượng đi qua relay DERP (`tailscale ping` báo `via DERP`). Đường relay chập chờn vài giây làm OTLP `Connect timed out`, Redis timeout, Hikari báo connection closed cùng lúc ở mọi service. Vì vậy security group mở UDP 41641.
- IP Tailscale của `tickeasy-dev` đổi mỗi lần dựng lại VM; tên thì không. Luôn dùng tên.
- Foundry mặc định dùng image `:latest`; `casting.yaml` đã ghim bằng `image:` (ghi `version:` không có tác dụng).
- Cổng OTLP 4317/4318 của SigNoz chỉ mở sau khi tạo tài khoản admin đầu tiên trên giao diện (ingester lấy cấu hình qua OpAMP, cần organization).
- OTel Java agent 2.x mặc định gửi `http/protobuf`: trỏ vào cổng 4317 (gRPC) mà không đặt `OTEL_EXPORTER_OTLP_PROTOCOL=grpc` sẽ bị `Connection reset`. Dùng `http://tickeasy-dev:4318` hoặc đặt giao thức `grpc`.
