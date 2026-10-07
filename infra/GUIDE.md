# Hướng dẫn kết nối hạ tầng dev

Hạ tầng dev (PostgreSQL, MongoDB, Redis, Kafka, Elasticsearch, MinIO, Kibana, Grafana...) chạy trên một máy chủ chung. Máy chủ không mở port ra internet, bạn kết nối qua Tailscale (VPN miễn phí).

## 1. Cài đặt (một lần, khoảng 5 phút)

1. Mở email hoặc link mời Tailscale từ người vận hành, đăng nhập bằng tài khoản Google/GitHub/Microsoft của bạn và chấp nhận lời mời.
2. Tải và cài Tailscale tại https://tailscale.com/download, đăng nhập cùng tài khoản đó và bật kết nối.
3. Nhờ người vận hành gửi mật khẩu qua trình quản lý mật khẩu. Không gửi qua chat.

## 2. Kiểm tra kết nối trên Window Terminal / CMD

```
# cd vào thư mục gốc dự án
tailscale status      # phải thấy máy tickeasy-dev
ping tickeasy-dev     # phải có phản hồi
```

Rồi mở http://tickeasy-dev:3000 (Grafana, user `admin`). Vào được trang đăng nhập là thành công. Tới đây, bạn đã có thể connect database, redis,... và bắt đầu code dự án.

**Lưu ý:** Không thấy `tickeasy-dev` hoặc ping không được: máy chủ có thể đang tắt để tiết kiệm chi phí. Nhắn người vận hành chạy `task start` (mất khoảng 2 phút).

## 3. Địa chỉ các dịch vụ

Luôn dùng tên `tickeasy-dev`, không dùng IP.

| Dịch vụ | Địa chỉ | Tài khoản |
|---|---|---|
| PostgreSQL | `tickeasy-dev:5432` | user `tickeasy`. Database: `identity`, `catalog`, `booking`, `payment`, `ticketing`, `analytics`, `notification` |
| MongoDB | `tickeasy-dev:27017` | user `tickeasy`, `authSource=admin` |
| Redis | `tickeasy-dev:6379` | chỉ cần mật khẩu |
| Kafka | `tickeasy-dev:9094` | không xác thực |
| Elasticsearch | `http://tickeasy-dev:9200` | user `elastic` |
| Logstash | `tickeasy-dev:5000` | TCP, mỗi dòng một JSON object |
| MinIO | S3: `http://tickeasy-dev:9000`, console: `http://tickeasy-dev:9001` | user `tickeasy` |
| Kibana |`http://tickeasy-dev:5601` | user `elastic` |
| Grafana | `http://tickeasy-dev:3000` | user `admin` |
| Prometheus | `http://tickeasy-dev:9090` | không xác thực |

**Lưu ý:** Mọi connect sử dụng host và username ở trên (nếu xác thực), password sẽ do người vận hành cung cấp. (password trong `/infra/compose/.env` chỉ phục vụ khi chạy hạ tầng dưới local, không có ý nghĩa khi kết nối từ xa)

## 4. Gặp sự cố

| Triệu chứng | Cách xử lý |
|---|---|
| Không thấy `tickeasy-dev` | Máy chủ đang tắt, hoặc bạn chưa chấp nhận lời mời. Hỏi người vận hành |
| Kafka kết nối được rồi báo không phân giải được host | Dùng `tickeasy-dev:9094` thay vì IP, và đảm bảo Tailscale đang bật |
| Sai mật khẩu | Xin lại từ người vận hành |

Mọi vấn đề khác: nhắn người vận hành.
