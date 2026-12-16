# Demo bảo vệ: phòng chờ khi chịu tải

Bộ công cụ cho buổi bảo vệ. Người thuyết trình nhập sự kiện, bấm **Bắt đầu tải**: một Job k6 trong cluster
prod bắn tải nhẹ vào phòng chờ của suất diễn đã chọn, dashboard trên laptop hiện số liệu theo thời gian thực,
còn người thuyết trình mua vé trên Web App và thấy mình phải xếp hàng.

Đây không phải bài đo tải (xem [p7-load](../p7-load/README.md)). Tải chỉ cần đủ để hàng đợi luôn có người.
Nó chạy được ở profile `small`.

| Tệp | Vai trò |
|---|---|
| `demo-load.js` | Kịch bản k6: người mua ảo vào phòng chờ, hỏi vị trí, người được cho vào mở trang chọn vé. Không giữ chỗ, không tốn vé |
| `server.mjs` | Server trên laptop (Node 18+, không cần cài gói): phục vụ dashboard, tạo và xóa Job k6 bằng `kubectl`, đọc hàng đợi qua API admin, lấy biểu đồ từ SigNoz |
| `dashboard.html` | Dashboard realtime và nút điều khiển |
| [`infra/signoz/dashboards/defense-demo.json`](../../../../infra/signoz/dashboards/defense-demo.json) | Dashboard SigNoz "Tickeasy - Metric Phòng chờ", cùng số liệu và bố cục với trang demo, để đưa hội đồng xem số liệu gốc |

## Số liệu hiển thị

| Số liệu | Nguồn | Ý nghĩa khi demo |
|---|---|---|
| Tải vào Gateway (req/s) | Bộ đếm `http_server_requests` của các pod `api-gateway` | Tải đang đổ vào hệ thống |
| Đang chờ (người) | API admin phòng chờ (Redis), mỗi giây; biểu đồ: gauge `tickeasy_waitingroom_queue` | Hàng đợi tăng khi tải vượt tốc độ cho vào |
| Vào hàng đợi / được cho vào (người/s) | `tickeasy_waitingroom_joins_total{result="queued"}`, `tickeasy_waitingroom_admitted_total` | Vào nhiều nhưng chỉ được cho vào đều khoảng 20 người/giây (100 người mỗi 5 giây) |
| Tải tới Booking (req/s) | Bộ đếm `http_server_requests` của các pod `booking` | Booking chỉ nhận người đã được cho vào, nên tải ở đây phẳng |

Server đọc endpoint Prometheus của các pod Gateway và Booking qua API server của Kubernetes (`kubectl get
--raw .../proxy/actuator/prometheus`) khoảng 2 giây một lần, giữ lịch sử 35 phút. Request/giây tính trên
cửa sổ 10 giây, số người vào và được cho vào trên 30 giây (phòng chờ cho vào theo đợt 5 giây). Đây là cùng
bộ đếm Micrometer mà SigNoz nhận qua OTLP. Trang không đọc từ SigNoz vì SigNoz gộp metric thành điểm 60
giây và trễ khoảng 100 giây; dashboard SigNoz "Phòng chờ Metric" dùng làm bằng chứng lưu lại, theo phút.

Ô "Tải" là **lượt/giây** của k6. Người được cho vào gọi thêm 1 request mở trang chọn vé, nên tải vào
Gateway cao hơn số này khoảng 20 req/s.

Khi hội đồng hỏi sâu: p95 có ở dashboard "NFR Metric"; CPU, JVM và pool kết nối DB ở các dashboard
"Service ..."; node và pod ở "K8s Metric".

## Chuẩn bị (làm một lần, trước ngày bảo vệ)

1. Merge nhánh này và chạy CD. Gateway cần bản có metric `tickeasy.waitingroom.*`.
2. Để nạp dashboard SigNoz (không cần cho trang demo): bật Tailscale, mở SigNoz prod
   (`http://tickeasy-prod-signoz:8080`), tạo key trong Settings > Service Accounts.
3. Nạp dashboard vào SigNoz (cập nhật theo tên, chạy lại được):

   ```powershell
   $env:SIGNOZ_URL = 'http://tickeasy-prod-signoz:8080'; $env:SIGNOZ_API_KEY = '<key>'
   powershell -File infra/scripts/signoz-dashboards.ps1
   ```

4. Lấy quyền `kubectl` vào cluster (cần Cloud SDK trong PATH, gồm `gke-gcloud-auth-plugin`):

   ```powershell
   gcloud container clusters get-credentials tickeasy --zone asia-southeast1-a --project tickeasy-prod-515715 --dns-endpoint
   ```

5. Chọn sự kiện demo: đã mở bán, còn nhiều vé. Kịch bản không giữ chỗ nên vé không bị tiêu hao. Chỉ người
   thuyết trình giữ chỗ thật.

## Chạy

Mỗi lần demo, từ thư mục gốc repo:

```powershell
powershell -ExecutionPolicy Bypass -File docs/04-testing/scripts/defense-demo/start.ps1
```

Hoặc gõ `task demo`. Script lấy lại quyền `kubectl` vào cluster, hỏi những gì còn thiếu (email và mật khẩu
admin, mật khẩu gõ không hiện), chạy server rồi mở trình duyệt. Muốn khỏi nhập lại mỗi lần, lưu một lần vào biến môi trường của
tài khoản Windows (chỉ nằm trên máy, không mã hóa):

```powershell
[Environment]::SetEnvironmentVariable('ADMIN_EMAIL', '<email admin>', 'User')
[Environment]::SetEnvironmentVariable('ADMIN_PASSWORD', '<mật khẩu admin>', 'User')
```

Chạy tay, không qua script:

```powershell
$env:ADMIN_EMAIL = '<tài khoản PLATFORM_ADMIN>'; $env:ADMIN_PASSWORD = '<mật khẩu>'
# kubectl cần gke-gcloud-auth-plugin (thư mục bin của Cloud SDK) trong PATH để đăng nhập GKE.
$env:PATH = "$env:LOCALAPPDATA\Google\Cloud SDK\google-cloud-sdk\bin;$env:PATH"
# Chỉ cần khi kubectl không có trong PATH, ví dụ bản đi kèm Docker Desktop:
$env:KUBECTL = "$env:LOCALAPPDATA\Programs\DockerDesktop\resources\bin\kubectl.exe"
node docs/04-testing/scripts/defense-demo/server.mjs
```

Mở `http://localhost:4000`. Server chỉ nghe trên `127.0.0.1`. Mật khẩu chỉ nằm trong biến môi trường của cửa sổ
PowerShell, không ghi ra tệp nào.

| Biến | Mặc định | |
|---|---|---|
| `API_URL` | `https://api.tickeasy.io.vn` | Để tìm sự kiện và gọi API admin |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | trống | Thiếu thì không có ô hàng đợi theo giây và nút Bật ON |
| `KUBECTL`, `NAMESPACE` | `kubectl`, `tickeasy` | |
| `K6_IMAGE` | `grafana/k6:1.0.0` | |
| `LOAD_BASE_URL` | `http://api-gateway:8080` | k6 gọi thẳng Service Gateway trong cluster, không qua Cloudflare |
| `PORT` | `4000` | |

## Trên sân khấu

1. Mở dashboard, chọn sự kiện và suất diễn trong 2 danh sách đầu trang.
2. Bấm **Bật phòng chờ (ON)** nếu suất chưa bật (huy hiệu trên cùng hiện `Phòng chờ ON`).
3. Bấm **Bắt đầu tải**. Pod k6 cần khoảng 10-30 giây để khởi động. Tải tăng dần trong 60 giây đầu.
4. Khi ô "Đang chờ" đã lên vài trăm, sang Web App mua vé cùng suất diễn: màn hình phòng chờ hiện vị trí,
   giảm khoảng 100 người mỗi 5 giây, đến lượt thì vào chọn vé.
5. Quay lại dashboard: tải vào Gateway cao, tải tới Booking phẳng, p95 dưới 500 ms, không có lỗi 5xx.
6. Khi hội đồng hỏi số liệu gốc, mở SigNoz, dashboard **Tickeasy - Metric Phòng chờ**, chọn "Last 15 minutes" và
   bật tự làm mới 5 giây.
7. Bấm **Dừng tải**. Hàng đợi rút dần.

### Chọn mức tải

- Khoảng 60% số lượt là vào phòng chờ. Hàng đợi chỉ tăng khi số người vào lớn hơn tốc độ cho vào (20 người/giây),
  tức tải từ khoảng 40 req/s trở lên. Mặc định 60 req/s (khoảng 36 người vào mỗi giây).
- "Giữ hàng đợi quanh" (mặc định 400): khi hàng đợi chạm mức này, k6 chuyển sang hỏi vị trí và xem trang thay vì
  vào thêm, nên tải vẫn giữ nguyên. Người thuyết trình vào sau sẽ chờ khoảng `mức này / 20` giây (400 thì khoảng
  20 giây). Muốn chờ ngắn hơn khi demo, hạ xuống 200.
- Đổi mức tải: bấm **Bắt đầu tải** lần nữa. Job cũ bị thay bằng Job mới.

## An toàn và dọn dẹp

- Người mua ảo dùng token tự ký bằng `JWT_SECRET` của Gateway, lấy thẳng từ secret `api-gateway-secrets` trong
  cluster. Không tạo tài khoản, không ghi gì vào PostgreSQL. Dữ liệu duy nhất là entry phòng chờ trong Redis, tự
  hết hạn (đang chờ 6 giờ, đã cho vào 15 phút).
- Pod k6 xin 50m CPU, vì profile `small` đã đặt trước khoảng 95% CPU mỗi node, nhưng thực tế chỉ dùng khoảng 15%.
- Job tự dừng sau 65 phút nếu quên bấm Dừng, và tự xóa 10 phút sau khi xong. Xóa tay:
  `kubectl -n tickeasy delete job,configmap defense-demo-load`.
- Hàng đợi ảo còn lại sau khi dừng sẽ rút hết sau khoảng `số người chờ / 20` giây. Trong lúc đó người mua thật vào
  sau phải chờ phía sau. Nếu đặt suất về `OFF`, người mới vào thẳng, còn người đã xếp hàng vẫn được cho vào theo đợt.
