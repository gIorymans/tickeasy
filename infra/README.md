# Hạ tầng dev của Tickeasy

Hạ tầng dùng chung cho cả team: PostgreSQL, MongoDB, Redis, Kafka, Elasticsearch, Logstash, Kibana, MinIO, Prometheus, Grafana. Chạy bằng Docker Compose trên một máy chủ AWS, được dựng và xóa bằng OpenTofu. Máy chủ **không mở port nào ra internet**: mọi người truy cập qua Tailscale (VPN).

```mermaid
flowchart LR
    Dev["Máy dev<br/>(Tailscale)"] -- "WireGuard, mã hóa" --> Srv
    subgraph AWS["AWS ap-southeast-1 (không có inbound)"]
        Srv["tickeasy-dev<br/>t3.xlarge, Docker Compose"]
    end
    Owner["Người vận hành<br/>task up/stop/destroy"] -- "OpenTofu" --> AWS
```

## 1. Dành cho thành viên: kết nối vào hạ tầng

### Yêu cầu
- Một tài khoản Google/GitHub/Microsoft để đăng nhập Tailscale.
- Được người vận hành mời vào tailnet (gói miễn phí tối đa 6 người).

### Cài đặt
1. Nhận lời mời qua email hoặc link từ người vận hành, đăng nhập Tailscale và chấp nhận lời mời.
2. Cài ứng dụng Tailscale từ https://tailscale.com/download, đăng nhập cùng tài khoản và bật kết nối.
3. Kiểm tra: `tailscale status` phải thấy máy `tickeasy-dev`. Thử `ping tickeasy-dev`.
4. Xin mật khẩu từ người vận hành (qua trình quản lý mật khẩu, không gửi qua chat). Không có mật khẩu thì chỉ vào được Kafka và Prometheus, hai dịch vụ không xác thực.

Nếu `tickeasy-dev` không phản hồi, có thể máy chủ đang tắt để tiết kiệm chi phí. Nhờ người vận hành chạy `task start`.

### Địa chỉ các dịch vụ

| Dịch vụ | Địa chỉ | Tài khoản |
|---|---|---|
| PostgreSQL | `tickeasy-dev:5432` | user `tickeasy`; database: `identity`, `catalog`, `booking`, `payment`, `ticketing`, `analytics`, `notification` |
| MongoDB | `tickeasy-dev:27017` | user `tickeasy`, `authSource=admin` |
| Redis | `tickeasy-dev:6379` | chỉ cần mật khẩu |
| Kafka | `tickeasy-dev:9094` | không xác thực (đã nằm trong VPN) |
| Elasticsearch | `http://tickeasy-dev:9200` | user `elastic` |
| Logstash | `tickeasy-dev:5000` | TCP, JSON mỗi dòng một object, ghi vào index `tickeasy-logs-*` |
| MinIO | S3 API `http://tickeasy-dev:9000`, console `http://tickeasy-dev:9001` | user `tickeasy` |
| Kibana | `http://tickeasy-dev:5601` | user `elastic` |
| Grafana | `http://tickeasy-dev:3000` | user `admin` |
| Prometheus | `http://tickeasy-dev:9090` | không xác thực |

Ví dụ:
```
psql -h tickeasy-dev -U tickeasy -d identity
mongosh "mongodb://tickeasy@tickeasy-dev:27017/?authSource=admin"
redis-cli -h tickeasy-dev -a <mật khẩu>
```
Kafka: dùng `tickeasy-dev:9094` làm `bootstrap.servers`. Dùng đúng tên `tickeasy-dev` (không dùng IP), vì broker trả về địa chỉ này cho client.

### Chạy trên máy mình (không cần máy chủ)
Cần Docker Desktop (khuyến nghị cấp từ 8 GB RAM) và [go-task](https://taskfile.dev) (`winget install Task.Task`).
```
copy infra\compose\.env.example infra\compose\.env   # rồi đổi mọi giá trị CHANGE_ME
task local:up
task local:down
```
Ở local, các port bind vào `127.0.0.1` nên địa chỉ là `localhost` thay cho `tickeasy-dev`. Đặt `COMPOSE_PROFILES=` (trống) trong `.env` nếu chỉ cần lõi (không có Logstash, Kibana, Prometheus, Grafana).

## 2. Dành cho người vận hành

### Cài đặt lần đầu
Cần: OpenTofu, go-task, AWS CLI, Tailscale, Git (Windows, PowerShell).

1. **AWS:** tạo IAM user `terraform-tickeasy` chỉ có policy `ec2:*` giới hạn region `ap-southeast-1` (điều kiện `aws:RequestedRegion`), không bật đăng nhập console. Chạy `aws configure --profile tickeasy-terraform`.
2. **Tailscale:** trong Access controls, khai báo tag và bật SSH:
   ```json
   "tagOwners": { "tag:dev-server": ["autogroup:admin"] },
   "ssh": [
     { "action": "accept", "src": ["autogroup:member"], "dst": ["tag:dev-server"], "users": ["ubuntu"] }
   ]
   ```
3. **Tailscale OAuth client:** Settings, OAuth clients, quyền **Write** cho *Auth Keys* (tag `tag:dev-server`) và *Devices: Core*.
4. Copy `infra/terraform/secrets.auto.tfvars.example` thành `secrets.auto.tfvars` (đã gitignore) và điền Client ID/Secret.
5. Chạy `task up`.

### Lệnh (chạy từ thư mục gốc repo)

| Lệnh | Việc làm |
|---|---|
| `task up` | Tạo máy chủ nếu chưa có, đẩy compose lên và khởi động stack. Chạy lại được nhiều lần |
| `task deploy` | Đẩy thay đổi trong `infra/compose` lên máy chủ đang chạy |
| `task stop` | Dừng container và máy chủ. Ngừng tính tiền compute, dữ liệu vẫn giữ |
| `task start` | Bật lại máy chủ, container tự lên (khoảng 2 phút) |
| `task destroy` | Xóa máy chủ, ổ đĩa và node Tailscale. **Mất toàn bộ dữ liệu**, có hỏi xác nhận (`task destroy -- -Yes` để bỏ qua) |
| `task status` | Trạng thái máy chủ và container |
| `task ssh` | Mở shell trên máy chủ (qua Tailscale SSH, không cần key) |
| `task logs -- kafka` | Xem log của một dịch vụ |
| `task secrets` | In mật khẩu từng dịch vụ để chia sẻ cho team |
| `task local:up` / `task local:down` | Chạy stack trên Docker Desktop |

`task up` từ con số 0 mất khoảng 5 phút. Đừng để máy chủ chạy khi không dùng: `t3.xlarge` tính phí theo giờ, `task stop` chỉ còn tính tiền ổ đĩa.

### Cách hoạt động
- `infra/terraform/`: tạo EC2 Ubuntu 24.04 (không có inbound rule), ổ data 100 GB mã hóa gắn kèm máy chủ, mật khẩu ngẫu nhiên cho từng dịch vụ và auth key Tailscale dùng một lần. cloud-init cài Docker (đặt data-root trên ổ data) rồi đưa máy chủ vào tailnet.
- `infra/compose/`: một `compose.yaml` dùng chung cho local và máy chủ; khác biệt nằm trong `.env`. Trên máy chủ `.env` do Terraform sinh và không bao giờ bị ghi đè khi deploy.
- `infra/scripts/infra.ps1`: điều phối các lệnh `task`. `infra/scripts/init-data.sh` tạo topic Kafka và bucket MinIO theo `kafka-topics.txt`, `minio-buckets.txt`.
- Thay đổi script cloud-init hoặc AMI **không** tự dựng lại máy chủ (đã `ignore_changes`) để tránh mất dữ liệu. Muốn áp dụng thì `task destroy` rồi `task up`.
- Terraform state nằm ở `infra/terraform/terraform.tfstate` (đã gitignore, chứa mật khẩu). Không xóa file này khi máy chủ còn tồn tại, nếu không `task destroy` sẽ không xóa được gì.

### Quyết định đã chốt
- Truy cập chỉ qua Tailscale, không dùng Elastic IP, không dùng domain. Auth key không ephemeral để không tốn quỹ 1.000 phút ephemeral/tháng của gói miễn phí.
- Phiên bản các dịch vụ bám [system-architecture.md](../docs/03-architecture/system-architecture.md).
- MinIO: image chính thức đã bị gỡ khỏi Docker Hub (10/2025), dùng fork cộng đồng `pgsty/minio` (biến `MINIO_IMAGE`).
- Đã thêm Logstash theo tài liệu kiến trúc.

## 3. Xử lý sự cố

| Triệu chứng | Nguyên nhân và cách xử lý |
|---|---|
| Không thấy `tickeasy-dev` trong Tailscale | Máy chủ đang tắt (`task start`) hoặc bạn chưa chấp nhận lời mời |
| Kafka client kết nối được rồi báo không phân giải được host | Dùng `tickeasy-dev:9094`, không dùng IP; máy client phải bật Tailscale MagicDNS |
| MongoDB không khởi động, log có `SERVER-121912` | MongoDB 8.0 không chạy trên Linux kernel từ 6.19. Compose đã có workaround `GLIBC_TUNABLES=glibc.pthread.rseq=1`; gỡ khi kernel của máy chủ từ 7.0.14 trở lên |
| Script bash trên Windows báo `C:/Program Files/Git/opt/...` | Git Bash tự đổi đường dẫn. Đặt `MSYS_NO_PATHCONV=1` trước lệnh `docker exec` |
| Tên máy trong Tailscale thành `tickeasy-dev-1` | Node cũ chưa bị xóa. Xóa máy `tickeasy-dev` cũ trong admin console rồi `task up` lại |
| `task up` báo `tofu`/`aws` không tìm thấy | Mở terminal mới sau khi cài để PATH cập nhật |

Cần thêm người vào tailnet quá 6 người: nâng gói Tailscale trả phí hoặc chuyển sang Headscale.

## 4. Liên hệ
Người chịu trách nhiệm hạ tầng: nguyenpt. Gặp sự cố hạ tầng hoặc cần mật khẩu, nhắn trực tiếp.
