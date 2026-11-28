# Kế hoạch triển khai production lên GCP

> Kế hoạch hiện thực [ADR-0004](../06-adr/0004-production-deployment.md) trên Google Cloud, region `asia-southeast1`, zone `asia-southeast1-a`. Làm lần lượt từng giai đoạn: giai đoạn sau dùng kết quả của giai đoạn trước.

---

## Tổng quan

| # | Giai đoạn | Kết quả cuối | Ai làm |
|---|---|---|---|
| 0 | Chuẩn bị tài khoản | Có đủ tài khoản, quyền, tên miền | Nhóm |
| 1 | Nền móng (bootstrap) | Project GCP, bucket state, GitHub đăng nhập được GCP | Nhóm chạy, agent viết mã |
| 2 | Hạ tầng | Mạng, GKE, Cloud SQL, Memorystore, VM (gồm MongoDB), Cloudflare dựng bằng OpenTofu | Agent viết, nhóm duyệt và apply |
| 3 | Đóng gói ứng dụng | Helm chart, image migration, cấu hình service chạy được trên GKE | Agent |
| 4 | Triển khai lần đầu | Hệ thống chạy ở profile `small`, truy cập được qua tên miền | Nhóm và agent |
| 5 | CD chạy tay | Bấm chạy workflow là đưa một commit của `main` lên production | Agent viết, nhóm cấu hình GitHub |
| 6 | Vận hành | Bật/tắt profile, runbook | Agent viết, nhóm diễn tập |
| 7 | Đo tải | Kết quả NFR01–NFR04 ở profile `peak` | Nhóm và agent |

---

## Giai đoạn 0. Chuẩn bị tài khoản

Những thứ nhóm cần chuẩn bị và cung cấp cho agent. Bí mật (mật khẩu, key) **không** dán vào repo hay chat; agent chỉ cần biết tên biến, nhóm tự đặt giá trị vào Secret Manager hoặc GitHub Secrets.

| Cần có | Dùng để | Cung cấp cho agent |
|---|---|---|
| Tài khoản GCP có billing (dùng credit 300 USD nếu là tài khoản mới) | Chạy toàn bộ hạ tầng | Billing account ID, tên project muốn đặt |
| Budget alert trên billing (ví dụ 50, 100, 200 USD) | Không bị bất ngờ hóa đơn | Không cần |
| Tên miền | Web App và API | Tên miền |
| Tài khoản Cloudflare, tên miền đã trỏ nameserver về Cloudflare | DNS, HTTPS, WAF | Zone ID; API token đặt vào GitHub Secret |
| ~~Tài khoản MongoDB Atlas~~ | Bỏ từ 2026-11-27: MongoDB tự chạy trên VM `mongo` (bước 2.8) | Không cần |
| Tailscale (đang dùng cho dev) | Truy cập giao diện SigNoz (các VM khác vào bằng SSH qua IAP) | API key / OAuth client đặt vào GitHub Secret |
| Quyền admin repo GitHub | Tạo Environment `production`, biến, secret | Không cần |
| Thông tin cổng thanh toán sandbox, Mail/SMS | Service Payment, Notification | Tên biến; giá trị nhóm tự nhập |

**Xong khi:** có project GCP, tên miền chạy trên Cloudflare.

**Kết quả (đã xong 2026-11-24):**

| Thông tin | Giá trị |
|---|---|
| GCP project ID | `tickeasy-prod-515715` (Free Trial, credit đến 2027-02-03) |
| Tên miền | `tickeasy.io.vn` (mua tại PA Vietnam, nameserver Cloudflare) |
| Cloudflare zone ID | `be616d95b29492672cbc80265ed2c5a2` |
| Cloudflare account ID | `0f069edae0da37a86dfc2b2449864110` |
| Atlas organization ID | `6b05b24c9713ee5eeb34cba8` (không dùng nữa từ 2026-11-27) |
| GitHub | Có quyền admin; Environment `production` đã tạo, không có Required reviewers nên mọi lần áp dụng lên production đều chạy tay |

Lưu ý: Free Trial giới hạn 8 vCPU Compute Engine chạy cùng lúc, vừa đủ profile `small`. Phải nâng lên tài khoản trả phí trước giai đoạn 7.

---

## Giai đoạn 1. Nền móng (bootstrap)

Phần chạy tay **một lần**, tạo những thứ mà các giai đoạn sau cần để chạy tự động.

1. Bật các API cần thiết của GCP (Compute, GKE, Cloud SQL Admin, Memorystore, Secret Manager, Artifact Registry, Service Networking, IAM).
2. Tạo bucket GCS chứa state OpenTofu, bật versioning.
3. Tạo Workload Identity Federation cho GitHub Actions: chỉ repo Tickeasy được đăng nhập, không dùng file key.
4. Tạo service account cho pipeline với quyền vừa đủ.
5. Tạo Artifact Registry chứa image, giữ 20 bản gần nhất mỗi thành phần.

Mã nằm ở `infra/envs/bootstrap-gcp/`, state của chính nó lưu local rồi chuyển lên bucket sau khi bucket tồn tại.

**Xong khi:** một workflow thử trên GitHub đăng nhập được GCP và đẩy được một image lên Artifact Registry.

---

## Giai đoạn 2. Hạ tầng

Viết module trong `infra/modules/gcp/` và `infra/modules/common/`, ghép lại ở `infra/envs/prod-gcp/`. Mỗi bước dưới đây là một PR nhỏ, có `tofu plan` để duyệt trước khi apply.

| Bước | Module | Nội dung | Kiểm tra |
|---|---|---|---|
| 2.1 | `network` | VPC, subnet private, Cloud NAT có IP tĩnh, firewall chỉ cho dải IP Cloudflare và IP NAT vào load balancer | Máy trong subnet ra Internet qua đúng IP NAT |
| 2.2 | `cluster` | GKE Standard zonal, node pool `base` (`e2-standard-2` × 2), node pool `burst` (`e2-standard-4` Spot, 0 node, có taint) | `kubectl get nodes` thấy 2 node |
| 2.3 | `postgres` | Cloud SQL PostgreSQL 17, IP private, 7 database, ổ 10 GB tự tăng, không backup hằng ngày và không PITR (chỉ backup cuối khi xóa instance), `max_connections` theo profile | Kết nối được từ một pod thử |
| 2.4 | `redis` | Memorystore for Redis Standard 1 GB, IP private | `redis-cli ping` từ pod thử |
| 2.5 | `storage` | Bucket ảnh banner, bucket sao lưu (giữ 30 ngày), HMAC key cho S3 API | Upload thử bằng S3 client |
| 2.6 | `vm` (`data`) | VM `e2-standard-2`, ổ 20 GB, Docker Compose chạy Kafka và Elasticsearch, SSH qua IAP | Từ pod: tạo topic, ping Elasticsearch |
| 2.7 | `vm` (`signoz`) | VM `e2-highmem-2`, ổ 30 GB, SigNoz theo `infra/signoz`, join Tailscale | Mở UI qua Tailscale, tạo tài khoản admin |
| 2.8 | `vm` (`mongo`) | VM `e2-medium` riêng, MongoDB 8.0 replica set `rs0` một node, dữ liệu trên persistent disk 10 GB giữ ở mọi profile, không snapshot định kỳ, SSH qua IAP. Thay cụm Atlas M10 từ 2026-11-27 (lý do ở ADR-0004 mục 2) | Kết nối được từ pod thử bằng `mongodb-catalog-uri` |
| 2.9 | `common/cloudflare` | DNS `<domain>`, `api.<domain>`, TLS Full (strict), rule WAF cho đường dẫn webhook phòng chờ | `curl https://api.<domain>` tới được load balancer |
| 2.10 | `profile` | Biến `profile` (`off`, `small`, `peak`) điều khiển kích thước các module trên | `tofu plan` với từng profile cho kết quả đúng bảng trong ADR |

**Xong khi:** `tofu apply` với profile `small` dựng đủ mọi thứ từ đầu, và `tofu apply` với profile `off` dọn sạch, chỉ còn VPC, Cloud SQL (đang dừng), bucket, registry, ổ dữ liệu MongoDB.

---

## Giai đoạn 3. Đóng gói ứng dụng

1. **Rà cấu hình service.** Mọi địa chỉ, mật khẩu đọc từ biến môi trường; không còn giá trị dev viết cứng. Kiểm tra riêng phần upload banner của Catalog chạy được với GCS qua S3 API (hiện đọc `MINIO_ENDPOINT`). Migration không cần image hay Job riêng: mỗi service tự chạy Flyway khi khởi động (`spring.flyway.enabled: true`).
2. **Helm chart `deploy/helm/tickeasy`.** Một template dùng chung cho 9 thành phần: Deployment, Service, HPA, PodDisruptionBudget, probe, tài nguyên theo ADR mục 5. File `values-gcp.yaml`, `values-small.yaml`, `values-peak.yaml`.
3. **Add-on trong cụm.** Traefik (luật định tuyến `<domain>` → Web App, `api.<domain>` → Gateway), External Secrets Operator đọc Secret Manager.
4. **OpenTelemetry.** Biến môi trường trỏ OTLP về IP private của VM `signoz`, tỷ lệ lấy mẫu theo profile.

**Xong khi:** chạy được `helm template` không lỗi, và cài thử lên cụm thì mọi pod qua readiness.

---

## Giai đoạn 4. Triển khai lần đầu

1. Nhập bí mật vào Secret Manager (mật khẩu database, key cổng thanh toán, Mail/SMS, JWT, secret webhook phòng chờ).
2. Tạo topic Kafka từ `infra/compose/kafka-topics.txt`.
3. `helm install` ở profile `small`; các service tự migrate 7 database khi khởi động.
4. Rebuild index Elasticsearch theo ADR-0003.
5. Cấu hình SigNoz: dashboard, alert phòng chờ (`infra/signoz/alerts`), webhook tới `api.<domain>`.
6. Đăng ký URL callback mới với cổng thanh toán sandbox.
7. Chạy luồng mua vé đầu cuối: đăng ký, tạo sự kiện, duyệt, giữ chỗ, thanh toán sandbox, nhận vé, quét vé bằng Scanner App.

**Xong khi:** luồng ở bước 7 chạy trọn vẹn trên tên miền thật, trace hiện trong SigNoz.

**Kết quả (xong 2026-11-28):** luồng đăng ký, nộp và duyệt hồ sơ BTC, tạo và duyệt sự kiện, giữ chỗ, thanh toán ZaloPay sandbox, nhận vé qua mail chạy trên `tickeasy.io.vn` ở release `3c59e90`; trace gateway → booking → payment hiện trong SigNoz. Chưa làm: quét vé bằng Scanner App, webhook và cảnh báo phòng chờ (bước 5). Các lỗi gặp trong lúc triển khai ghi ở [story.md](story.md).

---

## Giai đoạn 5. CD chạy tay

1. GitHub Environment `production` (đã tạo ở giai đoạn 0): giới hạn **Deployment branches** chỉ nhánh `main`. Job áp dụng hạ tầng và job deploy chạy trong environment này.
2. Không đặt branch protection cho `main` (gói GitHub Free của repo private không hỗ trợ): commit trên `main` vẫn vào được dù CI đỏ. Vì vậy `cd.yml` tự kiểm tra: lần chạy CI của commit đó trên `main` phải thành công, đang chạy hoặc thất bại thì CD dừng.
3. Biến và secret ở mức **repository** (job plan trên PR và job build không chạy trong environment `production`), danh sách ở [deploy/README.md](../../deploy/README.md#cd-từ-github-actions).
4. Workflow [`infra.yml`](../../.github/workflows/infra.yml): PR sửa `infra/envs/prod-gcp` hoặc `infra/modules` thì tự đăng `tofu plan` (profile đang chạy, đọc từ state) thành comment; muốn áp dụng thì vào tab **Actions**, chọn **Infra**, bấm **Run workflow** với profile mong muốn. Chuyển sang `off` thì workflow gỡ release `tickeasy` và Traefik trước khi apply.
5. Workflow [`cd.yml`](../../.github/workflows/cd.yml) (thay `cd.yml.disabled`, registry là Artifact Registry): vào tab **Actions**, chọn **CD**, bấm **Run workflow**, nhập commit (bỏ trống là mới nhất của `main`) → build song song 9 image, tag bằng 7 ký tự đầu của commit SHA, image đã có thì bỏ qua → `deploy/helm/deploy.sh` (`helm upgrade --install --atomic --wait`: pod mới không qua readiness thì Helm tự quay về bản trước) → smoke test `GET https://api.<domain>/actuator/health` và trang chủ. Muốn quay về bản cũ thì chạy lại `cd.yml` với commit cũ.

**Xong khi:** bấm **Run workflow** một lần là commit mới nhất của `main` lên production.

**Kết quả (xong 2026-11-28):** Infra bật lại `small` từ `off`, rồi CD đưa `495c1c0` (mới nhất của `main`) lên production: 9 image build trên GitHub Actions, `helm upgrade` qua readiness, smoke test xanh. Lần đầu sau `off` vẫn phải cài tay một bản có sẵn image (`3c59e90`) để API chạy trước khi build `web`. Lỗi gặp phải ghi ở [story.md](story.md).

---

## Giai đoạn 6. Vận hành

1. Workflow [`infra.yml`](../../.github/workflows/infra.yml) bật, tắt và đổi profile theo trình tự trong ADR mục 8: trước khi tắt thì dừng traffic, chờ outbox và consumer Kafka, gỡ release; đổi giữa `small` và `peak` thì nâng cấp release; bật từ `off` thì tự khởi chạy CD.
2. [`cd.yml`](../../.github/workflows/cd.yml) chạy được trên cụm vừa bật: deploy backend trước, build Web App khi API đã trả lời rồi deploy Web App. Sau mỗi lần deploy, [`deploy/helm/data-check.sh`](../../deploy/helm/data-check.sh) kiểm tra MongoDB primary, Kafka và index tìm kiếm từ trong cụm.
3. Runbook [`runbooks/profile-switch.md`](runbooks/profile-switch.md): bật, tắt, đổi profile, trước giờ mở bán, khi cần làm tay.

**Xong khi:** làm theo runbook tắt về `off` rồi bật lại `small` thành công.

---

## Giai đoạn 7. Đo tải

1. Chuyển sang profile `peak` (thêm VM `k6`).
2. Seed dữ liệu: sự kiện, suất diễn, tài khoản người mua.
3. Cấu hình rate limit và CAPTCHA cho tài khoản k6.
4. Chạy các kịch bản TT01–TT05, tải tăng dần từ 100 đến 1.000 RPS, mức 1.000 RPS lặp 3 lần.
5. Xuất kết quả vào `docs/04-testing/reports/` trước khi tắt.
6. Chỉnh lại kích thước, pool kết nối trong ADR nếu kết quả cho thấy cần.
7. Chuyển về `small` hoặc `off`.

**Xong khi:** có bảng kết quả NFR01–NFR04 với số đo thật.

---

## Chi phí cần theo dõi

- Profile `small` chạy liên tục là khoản lớn nhất: chỉ bật trong các đợt demo, còn lại để `off`.
- Mỗi lần đo tải ở `peak` chỉ nên kéo dài vài giờ.
- Xem báo cáo billing mỗi tuần; budget alert ở giai đoạn 0 là lưới an toàn.
