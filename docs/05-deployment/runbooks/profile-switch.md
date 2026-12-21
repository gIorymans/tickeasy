# Runbook: bật, tắt và đổi profile production

> Trình tự theo [ADR-0004](../../06-adr/0004-production-deployment.md) mục 4, 6 và 8. Hạ tầng: [infra/envs/prod-gcp](../../../infra/envs/prod-gcp). Workflow: [infra.yml](../../../.github/workflows/infra.yml), [cd.yml](../../../.github/workflows/cd.yml).

Mọi thao tác dưới đây làm trên GitHub: **Actions** → chọn workflow → **Run workflow** → branch `main`. Không cần máy cá nhân, trừ bước xem SigNoz (cần Tailscale).

| Profile | Khi dùng | Chi phí |
|---|---|---|
| `off` | Ngoài đợt demo, đo tải | Chỉ phí lưu trữ |
| `small` | Demo, vận hành thường ngày | ~0,8 USD/giờ |
| `peak` | Đo tải, đợt mở bán lớn | ~2 USD/giờ |

---

## 1. Tắt (`small` hoặc `peak` → `off`)

1. **Infra** → profile `off`, để trống `skip_drain` → **Run workflow**.
2. Workflow tự làm theo thứ tự:
   1. Ngưng nhận traffic: API Gateway và Web App về 0 bản sao.
   2. Chờ outbox của 6 database PostgreSQL và của Catalog (MongoDB) gửi hết, consumer lag Kafka về 0 (tối đa 10 phút mỗi bước).
   3. Gỡ release `tickeasy` và Traefik, để GKE nhả IP tĩnh.
   4. Apply `off`: xóa GKE, Redis, VM `data`, `signoz`, `mongo`; dừng PostgreSQL; giữ ổ dữ liệu MongoDB và SigNoz, bucket, secret, image.
3. Kết quả đúng: workflow xanh, `https://tickeasy.io.vn` không còn trả lời.

**Nếu bước chờ thất bại:** workflow trả API Gateway và Web App về 1 bản sao, production chạy tiếp với profile cũ. Xem log job (`postgres-outbox`, `mongo-outbox`, `kafka-lag`) để biết service nào còn tồn, sửa rồi chạy lại. Chỉ chọn `skip_drain` khi chấp nhận mất các sự kiện chưa gửi (ví dụ môi trường không có giao dịch thật).

**Lưu ý:** tài khoản, dashboard, cảnh báo, API key, trace, metric và log của SigNoz được giữ trên ổ `tickeasy-signoz-data`. Telemetry vẫn bị xóa theo thời hạn lưu đặt trong SigNoz (mặc định trace và log 15 ngày, metric 30 ngày), tính cả thời gian đang tắt; muốn giữ lâu hơn thì tăng thời hạn ở **Settings → General**.

## 2. Bật (`off` → `small` hoặc `peak`)

1. **Infra** → profile `small` (hoặc `peak`) → **Run workflow**. Mất khoảng 20–30 phút.
   - Workflow apply hai lần rồi yêu cầu `tofu plan` không còn thay đổi. Lý do: khi bật lại PostgreSQL đang dừng, provider gửi lệnh bật riêng, rồi gửi phần còn lại với cỡ máy cũ, nên lần apply đầu không đổi cỡ. Ngày 2026-12-02, `off` → `peak` báo xanh nhưng PostgreSQL vẫn ở 2 vCPU thay vì 4. Muốn kiểm tra bằng tay: `gcloud sql instances describe <instance> --format="value(settings.tier)"`, `peak` phải là `db-custom-4-16384`.
2. Infra xanh thì tự khởi chạy **CD** cho commit mới nhất của `main`. Theo dõi ở **Actions → CD**:
   1. Build 9 image (image đã có thì bỏ qua). API chưa chạy nên Web App để sau.
   2. Deploy backend, kiểm tra dữ liệu: MongoDB là `PRIMARY` (VM mới có IP mới, script khởi tạo tự sửa replica set), Kafka trả lời, index tìm kiếm `catalog-events-v2` đã có (Catalog tự dựng lại từ MongoDB).
   3. Build Web App từ API vừa lên, deploy lần hai có Web App, smoke test.
   - CD dừng ở bước kiểm tra CI nếu commit mới nhất của `main` có CI đỏ. Khi đó chạy lại **CD** với một commit xanh.
3. **Kiểm tra SigNoz:** bật Tailscale, mở `http://tickeasy-prod-signoz:8080`, đăng nhập bằng tài khoản đã có. Chỉ khi ổ `tickeasy-signoz-data` còn trống mới phải tạo tài khoản admin; chưa có admin thì SigNoz không nhận trace.
4. Kết quả đúng: CD xanh, `https://tickeasy.io.vn` mở được, đăng nhập và xem sự kiện được.

Dữ liệu sau khi bật: PostgreSQL, MongoDB và SigNoz giữ nguyên; Redis (giữ ghế, phòng chờ, cache) và Kafka trống; Kafka tự tạo topic khi service gửi tin đầu tiên.

**Tồn kho vé sau khi bật:** Redis mới không có tồn kho của Booking. Booking tự dựng lại tồn kho của các suất `SCHEDULED` từ database Booking ngay khi khởi động và kiểm tra lại mỗi 30 giây (`INVENTORY_REBUILD_CHECK_DELAY`), xem [ADR-0005](../../06-adr/0005-booking-inventory-rebuild.md). Trong lúc chưa dựng xong, giữ chỗ trả `503 BOOKING_INVENTORY_UNAVAILABLE`; log Booking ghi "Rebuilt missing stock of session" cho từng suất đã dựng.

## 3. Đổi giữa `small` và `peak`

1. **Infra** → profile đích → **Run workflow**.
2. Workflow làm 3 bước, vì mọi pod dời giữa 2 node pool on-demand (`base` ở `small`, `core` ở `peak`):
   1. apply profile mới nhưng **giữ cả `base` lẫn `core`** (biến `on_demand_handover=true`): thêm hoặc bỏ `burst`, đổi cỡ PostgreSQL, Redis, VM;
   2. nâng cấp release với đúng image đang chạy và cấu hình của profile mới, rồi kiểm tra dữ liệu. Lên `peak`: pod mới chạy trên `core` trước khi pod cũ trên `base` dừng, nên không gián đoạn. Về `small`: mỗi thành phần chỉ có 1 bản sao và `small` thay pod tại chỗ, nên mỗi thành phần gián đoạn khoảng 1 phút;
   3. apply lần nữa để bỏ pool cũ; những gì còn lại trên đó (pod hệ thống của GKE, Traefik) dời đi từng node một.
3. Đổi cỡ PostgreSQL, Redis hay VM có thể khởi động lại thành phần đó, gây vài phút gián đoạn. Không đổi profile trong lúc đang bán vé.

## 4. Trước một đợt mở bán lớn

Theo ADR-0004 mục 6, giờ mở bán là `T`:

1. **T−30 phút:** chuyển `peak` (mục 3). Kiểm tra: `kubectl get nodes -L tickeasy.io/pool` có 2 node `core` và node `burst`, không còn node `base`; `kubectl -n tickeasy get deploy` có bản chính của mọi thành phần và các bản `-spot` của Gateway, Catalog (4), Booking (2), Payment, Identity (1) đều sẵn sàng.
2. **T−20 phút:** làm nóng đường đọc trong 2 phút: gọi danh sách, gợi ý và chi tiết của các sự kiện sắp mở bán, khoảng 300 request/giây, ví dụ bằng `tt01-read.js` từ VM `k6` với manifest chứa slug và từ khóa của các sự kiện đó. JVM và Elasticsearch mới khởi động trả lời chậm ở những request đầu tiên (đo ngày 2026-12-02: một truy vấn gợi ý mất 16,8 giây ở lượt đầu).
3. **T−15 phút:** admin bật phòng chờ cho suất diễn qua API quản trị, thử vào hàng một lượt.
4. **Trong đợt bán:** theo dõi SigNoz; cảnh báo tự bật phòng chờ khi tải hoặc độ trễ vượt ngưỡng.
5. **Sau khi bán xong:** chuyển về `small`.

## 5. Khi cần làm tay

Cần `gcloud`, `tofu`, `helm`, `kubectl` và quyền trên project. Từ thư mục gốc repo, bằng Git Bash:

```bash
eval "$(tofu -chdir=infra/envs/prod-gcp output -raw cluster_credentials_command)"
deploy/helm/data-check.sh gcp verify   # MongoDB primary, Kafka, index tìm kiếm
deploy/helm/data-check.sh gcp drain    # outbox rỗng, consumer lag 0
deploy/helm/deploy.sh gcp <tag>        # cài hoặc nâng cấp release với image <tag>
```

MongoDB không thành `PRIMARY` (log Catalog báo `REPLICA_SET_GHOST`): khởi động lại VM `tickeasy-mongo` để script khởi tạo chạy lại; vẫn lỗi thì SSH qua IAP và `rs.reconfig` với `force: true`, member là `<IP VM>:27017` (xem [story.md](../story.md)).
