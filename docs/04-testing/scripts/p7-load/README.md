# Đo tải production, giai đoạn 7

> Bước 2–5 của giai đoạn 7 trong [gcp-production-plan.md](../../../05-deployment/gcp-production-plan.md). Kịch bản và tiêu chí đạt lấy theo chương 5 của báo cáo (bảng `tab:kich-ban-tai`). Đo ở profile `peak`; máy sinh tải là VM `k6`, gọi thẳng load balancer, không qua Cloudflare (ADR-0004 mục 11).

## Phạm vi

| Mã | Script | Chỉ tiêu | Cách đo |
|---|---|---|---|
| TT01 | `tt01-read.js` | NFR01: p95 < 200 ms | Từng API `list`, `suggestions`, `detail` riêng, `RATE` request/giây |
| TT02 | `tt02-waiting-room.js` | NFR02: p95 < 500 ms | Vào phòng chờ rồi đọc vị trí; `RATE` request/giây = `RATE/2` người/giây, mỗi người một tài khoản |
| TT03 | `tt03-checkout.js` | NFR02: p95 < 500 ms mỗi bước | Giữ chỗ → người nhận → áp mã → tạo đơn; `RATE` request/giây = `RATE/4` lượt mua/giây, mỗi lượt một cặp (tài khoản, sự kiện) chưa dùng |
| TT04 | `tt04-stock.js` | NFR03: không bán vượt | 1.000 người cùng lúc giữ 1 vé của suất diễn có 50 vé, rồi đối soát |
| TT05 | `tt05-checkin.js` | NFR04: p95 < 1 giây | Quét QR động online từ 20 thiết bị (20 tài khoản soát vé) trên một suất diễn, `RATE` lượt quét/giây; rồi kiểm tra không vé nào được nhận vào hai lần |

Không đo trong đợt này:

- **Quét offline của TT05:** việc quét offline diễn ra trên thiết bị, không đi qua server; đo trên Scanner App.
- **CAPTCHA:** chưa được hiện thực.
- **Bước thanh toán:** cổng thanh toán nằm ngoài hệ thống.

Một lượt chạy đạt khi:

- p95 dưới chỉ tiêu;
- tỷ lệ lỗi dưới 0,1%;
- `dropped_iterations` = 0;
- kết quả giữ được ở cả 3 lần chạy mức 1.000 RPS.

## Các file

| File | Việc |
|---|---|
| `seed-job.sh` + `seed.py` | Seed, xem trạng thái, đối soát TT04, kiểm tra TT05 và dọn dữ liệu; chạy trong cụm |
| `values-loadtest.yaml` | Cấu hình tạm trong lúc đo: tắt rate limit, token sống 4 giờ |
| `trace-check.sh` | Kiểm tra mọi service đều gửi được trace tới SigNoz (bước 0 và bước 1) |
| `k6vm.sh` | Đẩy script lên VM `k6`, đăng nhập, chạy một lượt, kéo kết quả về |
| `lib.js`, `login.js`, `tt0*.js` | Kịch bản k6 |

Dữ liệu seed được đánh dấu bằng tiền tố id `1a7e…`, tổ chức giả `1a7e0a90-…`, email `@loadtest.invalid` và marker `p7-load-v1`. Cụ thể:

- 1.000 sự kiện công khai, trong đó 40 sự kiện bán được (mỗi suất 10.000 vé đứng);
- 1 suất 50 vé cho TT04;
- 1 suất có phòng chờ cho TT02;
- 5.000 tài khoản người mua;
- TT05: một tổ chức test, 20 tài khoản soát vé được phân công cho sự kiện TT05, 50.000 vé hợp lệ, suất diễn mở cổng check-in từ lúc seed đến 8 giờ sau;
- mã `LOADTEST10` (giảm 10%, chỉ áp cho các danh mục test).

Trong lúc đo, các sự kiện test hiện trên trang chủ.

## Trình tự

Mọi lệnh chạy từ thư mục gốc repo, bằng Git Bash. Cần `gcloud`, `kubectl` trỏ vào cụm (`gcloud container clusters get-credentials tickeasy --zone asia-southeast1-a --dns-endpoint`) và `tofu` đọc được state.

```bash
P=docs/04-testing/scripts/p7-load
# Git Bash: gcloud compute ssh/scp qua IAP hỏng vì dấu cách trong "Cloud SDK"; dùng đường dẫn ngắn.
export PATH=/c/Users/DELL/AppData/Local/Google/CLOUDS~1/GOOGLE~1/bin:$PATH
```

### 0. Kiểm tra trace ở `small`, trước khi bật `peak`

Đợt 2026-11-29 chỉ `catalog-service` và `api-gateway` có span, nên không có trace để giải thích kết quả. Vì vậy phải kiểm tra trước khi tốn tiền cho `peak`:

```bash
bash $P/trace-check.sh            # PASS: mọi service có span của trace thử
```

Lần đầu SSH vào VM `signoz` (qua IAP), chạy `echo y | gcloud compute ssh tickeasy-signoz --zone asia-southeast1-a --tunnel-through-iap --command true` để lưu host key. Nếu FAIL, script in cấu hình exporter và log của service thiếu span; sửa xong mới bật `peak`.

### 1. Bật `peak`

Vào Actions, chọn **Infra**, chạy với profile `peak`. Sau đó kiểm tra:

- `kubectl get nodes`: có node `burst`;
- `kubectl -n tickeasy get hpa`: Gateway, Catalog, Booking, Ticketing có ít nhất 3 bản sao;
- `gcloud compute instances list`: có `tickeasy-k6`;
- `bash $P/trace-check.sh` lại một lần (ở `peak` trace chỉ lấy mẫu 10%, script ép lấy mẫu nên vẫn phải PASS).

### 2. Seed

```bash
# TT05 cần một vé mới cho mỗi lượt quét: (100+250+500+750) × 60 + 3 × 1.000 × 120 = 456.000.
CHECKIN_TICKETS=460000 bash $P/seed-job.sh seed   # manifest ở .tools/p7-load/manifest.json
bash $P/seed-job.sh status
```

Với ít vé hơn, k6 quét vòng lại từ đầu và các lượt sau chỉ nhận `ALREADY_CHECKED_IN`, một đường xử lý nhẹ hơn. Nếu cần đo lại TT05, chạy `bash $P/seed-job.sh reset-checkin` (phát lại vé mới dưới salt QR mới, ghi manifest mới), rồi `k6vm.sh push` và xoá trạng thái offset trên VM: `gcloud compute ssh tickeasy-k6 --zone asia-southeast1-a --tunnel-through-iap --command 'sudo rm -f /opt/tickeasy/work/state/tt05-offset'`.

Lệnh `seed` chỉ dừng khi Booking đã nhận đủ snapshot và Redis đã có tồn kho của từng suất diễn.

### 3. Bật cấu hình tạm

```bash
tag=$(kubectl -n tickeasy get deploy api-gateway -o jsonpath='{.spec.template.spec.containers[0].image}' | sed 's/.*://')
bash deploy/helm/deploy.sh gcp "$tag" -f $P/values-loadtest.yaml
```

Mỗi lần workflow Infra hoặc CD chạy `deploy.sh` đều bỏ cấu hình tạm này: sau đó phải chạy lại lệnh trên.

### 4. Đẩy script và đăng nhập

```bash
bash $P/k6vm.sh push
bash $P/k6vm.sh login             # 5.000 người mua + 20 nhân viên soát vé, ghi /work/tokens.json; token sống 4 giờ
```

Token hết hạn sau 4 giờ. Nếu đợt đo kéo dài hơn thì chạy `login` lại. Cổng check-in của TT05 đóng sau 8 giờ kể từ lúc seed.

### 5. Chạy thử ở tải thấp

```bash
bash $P/k6vm.sh run smoke-tt01 tt01-read.js -e ENDPOINT=detail -e RATE=5 -e DURATION=10
bash $P/k6vm.sh run smoke-tt02 tt02-waiting-room.js -e RATE=4 -e DURATION=10
bash $P/k6vm.sh run smoke-tt03 tt03-checkout.js -e RATE=4 -e DURATION=10
bash $P/k6vm.sh run smoke-tt05 tt05-checkin.js -e RATE=5 -e DURATION=10
```

Mọi check phải đạt 100% thì mới chạy thật.

### 6. Chạy thật: tăng dần 100 → 1.000, mức 1.000 lặp 3 lần

Mỗi lượt là một thư mục kết quả riêng. Ghi lại **giờ bắt đầu và kết thúc** của từng kịch bản (UTC; SigNoz và Cloud Console hiển thị theo giờ máy người xem, UTC+7), vì khi chụp SigNoz và Cloud Monitoring cần chọn đúng khung giờ.

Thứ tự cố định, để TT04 xen giữa các kịch bản khác (mỗi lần cách nhau ≥ 11 phút, xem bước 7) và TT03 chạy cuối: giữ chỗ của TT03 sống 10 phút, chạy giữa chừng thì chiếm hàng đợi trả giữ chỗ của các kịch bản sau.

```bash
run_levels() {  # $1 nhãn, $2 script, các tham số còn lại truyền cho k6
  local label=$1 script=$2; shift 2
  for r in 100 250 500 750; do bash $P/k6vm.sh run "$label-$r" "$script" -e RATE=$r -e DURATION=60 "$@"; sleep 30; done
  for n in 1 2 3; do bash $P/k6vm.sh run "$label-1000-r$n" "$script" -e RATE=1000 -e DURATION=120 "$@"; sleep 60; done
}
stamp() { echo "$(date -u +%FT%TZ) $*" | tee -a .tools/p7-load/timeline.txt; }
tt04() { stamp "tt04-r$1 start"; bash $P/k6vm.sh run "tt04-r$1" tt04-stock.js; bash $P/seed-job.sh reconcile; stamp "tt04-r$1 end"; }

mkdir -p .tools/p7-load
tt04 1
for ep in list suggestions detail; do stamp "tt01-$ep start"; run_levels "tt01-$ep" tt01-read.js -e ENDPOINT=$ep; stamp "tt01-$ep end"; done
tt04 2
stamp "tt02 start"; run_levels tt02 tt02-waiting-room.js; stamp "tt02 end"
stamp "tt05 start"; run_levels tt05 tt05-checkin.js; stamp "tt05 end"
bash $P/seed-job.sh checkin       # lưu dòng CHECKIN vào báo cáo
tt04 3
stamp "tt03 start"; run_levels tt03 tt03-checkout.js; stamp "tt03 end"
```

TT05: với 460.000 vé, mọi lượt quét đều là lượt đầu (`ACCEPTED`). Đạt khi p95 < 1 giây, `tt05_unexpected` = 0 và trong `CHECKIN`, `ticketsAcceptedTwice` = 0.

TT03 tạo khoảng 114.000 đơn chờ thanh toán. Seed có 200.000 cặp (tài khoản, sự kiện), nên chạy lại hết một lượt vẫn đủ. Khi hết cặp, k6 tự dừng và báo phải seed lại.

### 7. TT04 và đối soát

Hàm `tt04` ở bước 6 chạy một lần TT04 rồi đối soát; lưu dòng `RECONCILE` của mỗi lần vào báo cáo. Giữa hai lần phải cách **ít nhất 11 phút**: vé giữ chỗ hết hạn sau 10 phút mới trả về kho (TT01 và TT02 + TT05 ở giữa đã dài hơn thế). Khi `RECONCILE` của lần sau báo kho không đủ 50 lúc bắt đầu, xem `expiryBacklog`: giữ chỗ hết hạn mà worker chưa trả về kho.

Đạt khi:

- `tt04_held` = 50;
- `tt04_unexpected` = 0;
- trong `RECONCILE`: `oversold` là `false`, `takenPerRedis` không vượt 50.

### 8. Thu kết quả trước khi tắt `peak` (bắt buộc)

Khi chuyển profile, VM `k6` và VM `signoz` bị xóa, nên kết quả trên đó mất theo. Thu đủ 5 nguồn sau rồi mới làm bước 9:

1. **k6:** `bash $P/k6vm.sh pull` kéo về `.tools/p7-load/results/<run-id>/` (lệnh này nén cả `metrics.json.gz`, khoảng 500 MB, nên chậm qua IAP; chạy `pull --light` trước để có ngay phần nhẹ, rồi `pull` đầy đủ):
   - `summary.json`: p50/p95/p99, tỷ lệ lỗi, số request, `dropped_iterations`; đây là số điền vào bảng NFR;
   - `report.html`: biểu đồ RPS và độ trễ theo thời gian, dùng để chụp hình;
   - `metrics.json.gz`: dữ liệu thô từng request, dùng để vẽ p95 theo từng bậc RPS;
   - `k6.log`.
2. **SigNoz** (qua Tailscale, chọn khung giờ của từng kịch bản), chụp:
   - **Services:** p95 và RPS của `api-gateway`, `catalog-service`, `booking-service`, `ticketing-service` và `identity-service` (TT05 gọi Identity ở mỗi lượt quét). Lấy p95 từ metrics, **không lấy từ trace**: ở `peak` trace chỉ lấy mẫu 10%.
   - **Traces:** 1–2 flame graph của request chậm nhất mỗi kịch bản.
   - **Pool DB:** `hikaricp.connections.pending` và `hikaricp.connections.active` của Booking và Ticketing (pool 16 mỗi pod ở `peak`): còn request chờ kết nối thì pool vẫn là điểm nghẽn.
   - **JVM:** heap, GC, CPU của các service nóng.
3. **Cloud Monitoring** (console GCP, cùng khung giờ), chụp:
   - Cloud SQL: CPU và số kết nối, để so với `max_connections` 400;
   - Memorystore: CPU và số lệnh mỗi giây;
   - GKE: CPU từng node, số pod của từng Deployment (HPA);
   - VM `data` và `mongo`: CPU.
4. **TT04 và TT05:** các dòng `RECONCILE` và `CHECKIN`.
5. **Môi trường:**
   - `kubectl -n tickeasy get deploy,hpa -o wide` (số bản sao, image tag);
   - commit đang chạy;
   - giờ bắt đầu và kết thúc của từng kịch bản.

Sau đó viết báo cáo vào `docs/04-testing/reports/` theo [report-template.md](../../reports/report-template.md).

### 9. Trả cấu hình

```bash
bash deploy/helm/deploy.sh gcp "$tag"     # bỏ values-loadtest: bật lại rate limit, token 15 phút
```

### 10. Dọn dữ liệu

```bash
bash $P/seed-job.sh cleanup
bash $P/seed-job.sh status        # mọi số đếm phải về 0
```

Đơn chờ thanh toán bị xóa luôn, nên sau đó không còn đơn nào hết hạn để phát `ORDER_CANCELLED`. Nếu `cleanup` báo vẫn còn sự kiện đơn hàng chờ relay, chạy lại sau vài phút. Secret `loadtest-accounts` có thể giữ lại cho đợt sau.

### 11. Về `small` hoặc `off`

Dùng workflow **Infra**. Chỉ làm bước này khi bước 8 đã xong.

## Thời gian và chi phí

| Hạng mục | Thời gian |
|---|---|
| TT01 | khoảng 3 × 12 phút |
| TT02 | khoảng 12 phút |
| TT03 | khoảng 12 phút |
| TT04 | khoảng 25 phút (3 lần, cách nhau 11 phút) |
| TT05 | khoảng 12 phút |
| Seed, chạy thử, thu kết quả | khoảng 45 phút |
| **Tổng** | **khoảng 2,5–3 giờ ở `peak`, tức khoảng ₫125.000–150.000** |

## Đã kiểm chứng

Ngày 2026-11-29, trên production ở `small`, với 5 sự kiện, 2 suất diễn bán được và 3 tài khoản:

- seed: Booking nhận đủ snapshot trong 10 giây;
- TT01: cả 3 API đạt 100% check;
- TT02: join và position đạt 100% check (cảnh báo phòng chờ bắn từ trong cụm);
- TT03: 4 bước đạt 100% check, đơn ở trạng thái `PENDING_PAYMENT`;
- TT04: giữ được 3/3;
- `reconcile`: số liệu khớp;
- `cleanup`: mọi số đếm về 0.

Phần TT05 (cùng ngày, release `5ad0a4f`, 2 nhân viên, 20 vé):

- 101/101 lượt quét đúng (`ACCEPTED` hoặc `ALREADY_CHECKED_IN`);
- `checkin`: 20/20 vé được nhận vào đúng một lần;
- `cleanup` xóa đủ lượt quét, vé, thống kê check-in, nhân viên và tổ chức.

Lần thử đầu cho thấy mã QR phụ thuộc đồng hồ: máy sinh tải lệch hơn 30 giây so với server thì một phần lượt quét bị `INVALID`. Vì vậy `tt05-checkin.js` lấy giờ server lúc bắt đầu.

Đường dẫn webhook phòng chờ bị Cloudflare chặn khi gọi từ máy ngoài IP NAT. Đây là đúng thiết kế; VM `k6` đi qua IP NAT nên không bị chặn.
