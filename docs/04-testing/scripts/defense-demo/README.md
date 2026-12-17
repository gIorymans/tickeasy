# Demo bảo vệ: phòng chờ khi chịu tải

Bộ công cụ cho buổi bảo vệ. Người thuyết trình nhập sự kiện, bấm **Bắt đầu tải**: một Job k6 trong cluster
prod bắn tải nhẹ vào phòng chờ của suất diễn đã chọn, dashboard trên laptop hiện số liệu theo thời gian thực,
còn người thuyết trình mua vé trên Web App và thấy mình phải xếp hàng.

Đây không phải bài đo tải (xem [p7-load](../p7-load/README.md)). Tải chỉ cần đủ để hàng đợi luôn có người.
Nó chạy được ở profile `small`.

| Tệp | Vai trò |
|---|---|
| `demo-load.js` | Kịch bản k6 chế độ **Phòng chờ**: người mua ảo vào phòng chờ, hỏi vị trí, người được cho vào mở trang chọn vé. Không giữ chỗ, không tốn vé |
| `demo-seats.js` | Kịch bản k6 chế độ **Giành ghế**: người mua ảo qua phòng chờ rồi tranh nhau giữ ghế của suất có sơ đồ ghế, giữ một lúc rồi trả. Không thanh toán, không bán vé |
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
   gcloud container clusters get-credentials tickeasy --zone asia-southeast1-b --project tickeasy-prod-515715 --dns-endpoint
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

## Chế độ Giành ghế

Chọn tab **Giành ghế** trên đầu dashboard. Người thuyết trình chọn ghế trên Web App trong lúc người mua ảo tranh
cùng vùng ghế, nên có lúc bấm ghế thì Web App báo ghế vừa có người giữ.

**Chuẩn bị:** một sự kiện có sơ đồ ghế, khoảng 200 ghế, đã duyệt **sau khi** prod lên `small`. Tồn kho ghế nằm
trong Redis và được khởi tạo khi sự kiện được duyệt; Redis trống sau mỗi lần off sang small, nên sự kiện cũ có
thể hiện toàn bộ ghế "đã bán". Bật phòng chờ cho suất đó như chế độ Phòng chờ.

**Người mua ảo** (`demo-seats.js`), mỗi người đi trọn luồng thật: vào phòng chờ, đợi tới lượt, mở trang chọn vé,
xem sơ đồ ghế. Sau đó:

- "Giành ghế" % (mặc định 30%) chọn 1-2 ghế liền nhau còn trống và giữ chỗ. 70% lượt nhắm vào 40 ghế đẹp nhất
  (hàng đầu, gần giữa hàng), cũng là vùng người thuyết trình muốn chọn. Bị giành (409) thì đọc lại sơ đồ và thử
  ghế khác, tối đa 2 lần. Không chừa ghế lẻ trong hàng (Booking từ chối 400). Giữ được thì giữ 20-60 giây, làm
  mới sơ đồ mỗi 5 giây như Web App, rồi trả ghế.
- Khi ghế đang giữ và đã bán chạm "Lấp tối đa" (mặc định 60%), người mua ảo chỉ xem rồi đi, nên luôn còn ghế để giành.
- Số còn lại xem sơ đồ một hai lần rồi bỏ đi.

**Đám đông** (mặc định 25 lượt/s, 0 để tắt) chỉ vào phòng chờ rồi bỏ đi, để hàng đợi luôn có người (phòng chờ cho
vào 20 người/giây). Hàng đợi chạm "Hàng đợi" (mặc định 300) thì đám đông xem trang sự kiện thay vì vào thêm.
Người thuyết trình chờ khoảng `hàng đợi / 20` giây.

Với 3 người mua/giây, khoảng 1 lượt giữ chỗ mỗi giây và thường 50-80 ghế đang bị giữ, dồn ở vùng ghế đẹp. Tải vào
Gateway khoảng 60-80 req/s.

| Số liệu | Nguồn |
|---|---|
| Ghế trống / đang giữ / đã bán, sơ đồ ghế | `GET /api/v1/event-sessions/{id}/seats` bằng tài khoản admin, khoảng 1,5 giây một lần. Ghế vừa đổi trạng thái nháy viền |
| Giữ được / bị giành mất (lượt/phút) | Bộ đếm `http_server_requests` của Booking, `POST /api/v1/reservations` trả 201 / 409, tính trên 30 giây. Bộ đếm gồm mọi suất, kể cả lượt của người thuyết trình |
| Bị giành mất (%) | Số 409 chia tổng 201 và 409 trong 60 giây qua |
| Trạng thái ghế theo thời gian | Trang tự ghi lại từ sơ đồ ghế; mất khi tải lại trang |

Bấm **Dừng tải** thì pod k6 bị xóa ngay: ghế người mua ảo đang giữ không được trả, mà tự nhả khi hết thời gian giữ
(tối đa 10 phút). Muốn sơ đồ sạch trước lượt demo tiếp theo, chờ 10 phút sau khi dừng.

## An toàn và dọn dẹp

- Người mua ảo dùng token tự ký bằng `JWT_SECRET` của Gateway, lấy thẳng từ secret `api-gateway-secrets` trong
  cluster. Không tạo tài khoản, không ghi gì vào PostgreSQL. Dữ liệu duy nhất là entry phòng chờ và chỗ giữ ghế
  trong Redis, tự hết hạn (đang chờ 6 giờ, đã cho vào 15 phút, giữ ghế 10 phút).
- Pod k6 xin 50m CPU, vì profile `small` đã đặt trước khoảng 95% CPU mỗi node, nhưng thực tế chỉ dùng khoảng 15%.
  Chế độ Giành ghế giữ vài trăm VU sống lâu nên được tới 1 GiB bộ nhớ (Phòng chờ 512 MiB).
- Job tự dừng sau 65 phút nếu quên bấm Dừng, và tự xóa 10 phút sau khi xong. Xóa tay:
  `kubectl -n tickeasy delete job,configmap defense-demo-load`.
- Hàng đợi ảo còn lại sau khi dừng sẽ rút hết sau khoảng `số người chờ / 20` giây. Trong lúc đó người mua thật vào
  sau phải chờ phía sau. Nếu đặt suất về `OFF`, người mới vào thẳng, còn người đã xếp hàng vẫn được cho vào theo đợt.
