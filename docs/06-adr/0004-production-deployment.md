# ADR-0004: Hạ tầng production và quy trình triển khai liên tục

- **Trạng thái**: Accepted
- **Ngày**: 2026-11-24
- **Người quyết định**: Team Tickeasy

---

## Bối cảnh

Tickeasy cần một môi trường production để demo, đo tải theo NFR01–NFR04 và phục vụ các đợt mở bán. Các ràng buộc:

- **Tải:** 1.000 RPS cho API đọc (p95 < 200 ms) và API ghi (p95 < 500 ms), không bán vượt khi có từ 1.000 request đồng thời. Tải dồn vào vài giây đầu giờ mở bán. Tranh chấp ghế đã được giải ở tầng ứng dụng bằng Lua script trên Redis, còn đợt tăng tải được chặn bằng phòng chờ ảo.
- **Ứng dụng:** 9 thành phần container hóa (Web App, API Gateway, 7 service). Dữ liệu nằm ở PostgreSQL (7 database), MongoDB (replica set, cần transaction), Redis, Kafka, Elasticsearch, object storage.
- **Cloud:** chạy được trên AWS và GCP. Toàn bộ hạ tầng phải khai báo bằng mã (IaC).
- **Ngân sách:** nhóm sinh viên, nên chỉ trả tiền cho tài nguyên khi thật sự dùng.

## Quyết định

### 1. Tổng thể

```mermaid
flowchart TD
    User["Người mua, ban tổ chức, Scanner App"] --> CF["Cloudflare: DNS, HTTPS, CDN, WAF"]
    CF --> LB["Load balancer"]
    subgraph VPC["VPC, region Singapore, 1 zone"]
        LB --> Traefik["Traefik"]
        subgraph K8s["Cụm Kubernetes"]
            Traefik --> Web["Web App"]
            Traefik --> GW["API Gateway"]
            GW --> Svc["7 service nghiệp vụ"]
        end
        GW --> Redis[("Redis managed")]
        Svc --> Redis
        Svc --> PG[("PostgreSQL managed")]
        Svc --> DataVM["VM data: Kafka, Elasticsearch"]
        GW -->|OTLP| SigNoz["VM SigNoz"]
        Svc -->|OTLP| SigNoz
    end
    Svc --> Atlas[("MongoDB Atlas")]
    Svc --> Obj[("Object storage")]
    Svc --> Ext["Cổng thanh toán, Mail/SMS"]
    SigNoz -->|Webhook phòng chờ| CF
```

Nguyên tắc đặt từng thành phần:

- **Thành phần không giữ dữ liệu** chạy trên Kubernetes: Web App, Gateway và 7 service.
- **Dữ liệu không được mất**, hoặc mất thì dừng bán, dùng dịch vụ managed: PostgreSQL, Redis, MongoDB, object storage.
- **Dữ liệu dựng lại được** tự chạy trên VM: Kafka, Elasticsearch.
- **SigNoz** chạy trên VM riêng, ngoài cụm Kubernetes.

### 2. Thành phần và ánh xạ sang từng cloud

Region Singapore, một zone (`ap-southeast-1a` trên AWS, `asia-southeast1-a` trên GCP). Image build cho `linux/amd64`.

| Thành phần | Cách chạy | AWS | GCP |
|---|---|---|---|
| DNS, HTTPS, CDN, WAF | Cloudflare, proxy bật, TLS Full (strict) | Cloudflare | Cloudflare |
| Load balancer | chỉ nhận từ dải IP của Cloudflare và IP NAT | NLB | External passthrough NLB |
| Kubernetes | Cụm managed, 1 zone | EKS | GKE Standard, zonal |
| Node pool `base` | On-demand, 2 vCPU / 8 GB | `m6i.large` | `e2-standard-2` |
| Node pool `burst` | Spot, 4 vCPU / 16 GB, chỉ chạy service không giữ dữ liệu | `m6i.xlarge` Spot | `e2-standard-4` Spot |
| PostgreSQL 17 | Managed, 1 instance chứa 7 database, chỉ IP private | RDS for PostgreSQL | Cloud SQL for PostgreSQL (Enterprise) |
| Redis 7.x | Managed, 1 primary + 1 replica, không bật cluster mode, chỉ IP private | ElastiCache (Redis OSS) | Memorystore for Redis, Standard tier |
| MongoDB 8.0 | Atlas M10 trở lên (replica set 3 node), cùng cloud và region | Atlas trên AWS | Atlas trên GCP |
| Object storage | Ảnh banner, bản sao lưu; truy cập qua S3 API | S3 | GCS (S3 interoperability, HMAC key) |
| VM `data` | Kafka 3.9 KRaft 1 broker, Elasticsearch 8.18 single node, Docker Compose | EC2 | Compute Engine |
| VM `signoz` | SigNoz theo cấu hình `infra/signoz`, 2 vCPU / 16 GB, ổ 100 GB | `r6i.large` | `e2-highmem-2` |
| VM `k6` | Máy sinh tải, chỉ tồn tại ở profile `peak` | `c6i.xlarge` | `e2-highcpu-4` |
| NAT | 1 NAT, IP tĩnh | NAT Gateway | Cloud NAT |
| Secret | Kho bí mật của cloud, đồng bộ vào cụm bằng External Secrets Operator | SSM Parameter Store | Secret Manager |
| Container registry | Giữ 20 image gần nhất mỗi thành phần | ECR | Artifact Registry |
| Định danh cho CI/CD | GitHub OIDC, không dùng khóa dài hạn | IAM role | Workload Identity Federation |
| Truy cập vận hành | VM join Tailscale, không mở cổng quản trị ra Internet; API cụm xác thực bằng IAM | Tailscale | Tailscale |

Add-on trong cụm: Traefik, External Secrets Operator, metrics-server, và Cluster Autoscaler (chỉ cần trên EKS; GKE có sẵn autoscaler). Cụm không chạy service mesh, không chạy GitOps controller và không chạy cơ sở dữ liệu.

**Tên miền:** `<domain>` là Web App, `api.<domain>` là API Gateway. Callback của cổng thanh toán và webhook phòng chờ đi vào `api.<domain>`.

### 3. Mạng

- Một VPC, gồm subnet public (load balancer, NAT) và subnet private (node, VM, PostgreSQL, Redis).
- PostgreSQL, Redis, VM `data` và VM `signoz` chỉ có IP private.
- MongoDB Atlas nối qua IP allowlist, chỉ cho IP NAT.
- Load balancer chỉ nhận traffic từ dải IP của Cloudflare và từ IP NAT. IP NAT là đường đi của VM `k6` và VM `signoz`.

### 4. Profile vận hành

Kích thước hạ tầng do một biến `profile` quyết định. Mọi profile dùng chung một bộ mã IaC và một Helm chart.

| | `off` | `small` | `peak` |
|---|---|---|---|
| Khi dùng | Ngoài các đợt demo, đo tải | Demo, vận hành thường ngày | Đo tải, đợt mở bán lớn |
| Node | Không có | `base` × 2 | `base` × 2 + `burst` 0–4 |
| PostgreSQL | Không có (dữ liệu ở bản dump) | 2 vCPU / 4 GB, `max_connections` 200 | 4 vCPU / 16 GB, `max_connections` 400 |
| Redis | Không có | 1 GB (`cache.t4g.small` / Standard 1 GB) | `cache.m7g.large` / Standard 5 GB |
| MongoDB Atlas | Paused | M10 | M20 |
| VM `data` | Không có | 2 vCPU / 8 GB | 4 vCPU / 16 GB |
| VM `signoz` | Không có | Có | Có |
| VM `k6` | Không có | Không có | Có |
| Gateway, Catalog, Booking | Không có | 1 bản sao, HPA tối đa 2 | HPA 3–6 |
| Payment | Không có | 1 bản sao, HPA tối đa 2 | HPA 2–4 |
| Các thành phần còn lại | Không có | 1 bản sao | 2 bản sao |
| Lấy mẫu trace | Không có | 100% | 10% |

Ở profile `off` vẫn giữ lại: bucket state, bucket ảnh, bucket sao lưu, registry, cụm Atlas (đang pause), cấu hình Cloudflare.

### 5. Cấu hình ứng dụng trên Kubernetes

- **Tài nguyên mỗi service Java:** request 500m CPU / 768 Mi, limit 1 Gi RAM, `-XX:MaxRAMPercentage=75`. Web App: limit 512 Mi.
- **Probe:** readiness `/actuator/health/readiness`, liveness `/actuator/health/liveness`. Bật graceful shutdown.
- **Thành phần có từ 2 bản sao:** PodDisruptionBudget `minAvailable: 1`, trải bản sao trên nhiều node.
- **HPA:** theo CPU, ngưỡng 70%.
- **Kết nối PostgreSQL:** Hikari `maximum-pool-size` = 8 mỗi instance. Luôn giữ: tổng (số bản sao tối đa × 8) ≤ 80% `max_connections` của profile.
- **Node pool `burst`:** có taint và chỉ nhận Gateway, Catalog, Booking, Payment.
- **Cấu hình và bí mật:** bí mật đọc từ External Secrets; cấu hình khác truyền qua biến môi trường trong values của Helm.

Các con số trong mục 4 và 5 được chỉnh lại theo kết quả đo tải.

### 6. Quy trình trước giờ mở bán

Giờ mở bán do ban tổ chức đặt nên biết trước. Với đợt mở bán lớn:

1. **T−30 phút:** chuyển sang profile `peak`. Kiểm tra node `burst` đã sẵn sàng và số bản sao đã đạt mức tối thiểu.
2. **T−15 phút:** admin bật phòng chờ cho suất diễn qua API quản trị, rồi kiểm tra một lượt vào hàng.
3. **Trong đợt bán:** cảnh báo SigNoz là lớp dự phòng tự bật phòng chờ khi tải hoặc độ trễ vượt ngưỡng.
4. **Sau khi bán xong:** chuyển về profile `small`.

### 7. Giám sát

- Mỗi pod gắn OpenTelemetry Java agent, gửi OTLP HTTP tới IP private của VM `signoz`, cổng 4318. Lấy mẫu trace theo `parentbased_traceidratio`, tỷ lệ theo profile. Metrics và logs không lấy mẫu.
- Thời hạn lưu: traces và logs 7 ngày, metrics 30 ngày.
- Giao diện SigNoz chỉ truy cập qua Tailscale.
- SigNoz thuộc đường bảo vệ tải: webhook phòng chờ gọi `https://api.<domain>/api/v1/internal/waiting-room/trigger` bằng secret dùng chung. Rule WAF của Cloudflare chỉ cho phép đường dẫn này từ IP NAT.
- VM `signoz` chạy on-demand, container đặt `restart: unless-stopped`. SigNoz có cảnh báo cho chính VM của nó (CPU, RAM, ổ đĩa).

### 8. Sao lưu và khôi phục

- **PostgreSQL:**
  - Bật backup tự động của dịch vụ managed, khôi phục theo thời điểm (PITR) trong 7 ngày.
  - Mỗi ngày một Kubernetes CronJob chạy `pg_dump` cho 7 database, ghi vào bucket sao lưu theo đường dẫn `postgres/<yyyy-mm-dd>/<database>.dump`, giữ 30 ngày.
  - Bản dump là dạng sao lưu dùng được trên cả hai cloud.
- **MongoDB:** bật cloud backup của Atlas.
- **Redis:** không sao lưu. Dữ liệu trong đó là tạm (phòng chờ, giữ ghế, rate limit, cache).
- **Elasticsearch:** không sao lưu. Index dựng lại từ MongoDB theo ADR-0003.
- **Kafka:** không sao lưu. Outbox giữ sự kiện đã phát trong 7 ngày, và việc phát lại dùng công cụ republish (xem "Việc cần làm để hiện thực").
- **Diễn tập:** mỗi đợt demo hoặc đo tải có ít nhất một lần khôi phục thử từ bản dump vào database tạm, ghi lại thời gian khôi phục.

**Chuyển sang `off`:**
1. Dừng nhận traffic.
2. Chờ outbox không còn bản ghi chờ gửi và consumer lag bằng 0.
3. Chạy job dump.
4. Pause cụm Atlas.
5. Apply profile `off`.

**Bật lại từ `off`:**
1. Apply profile `small`.
2. Resume cụm Atlas.
3. Job khôi phục nạp bộ dump mới nhất.
4. Tạo topic Kafka từ `kafka-topics.txt`.
5. Rebuild index Elasticsearch.
6. CD triển khai image mới nhất.

### 9. Tổ chức IaC

Công cụ là OpenTofu. Mỗi module tầng nền có một bản cài đặt cho mỗi cloud, dùng cùng tên biến đầu vào và đầu ra. Ví dụ module `postgres` nhận `profile`, `databases` và trả về `host`, `port`, `secret_ref`.

```
infra/
  modules/aws/{network,cluster,postgres,redis,vm,storage,registry,identity}
  modules/gcp/{network,cluster,postgres,redis,vm,storage,registry,identity}
  modules/common/{cloudflare,atlas,tailscale}
  envs/bootstrap-aws/   # bucket state, role OIDC cho CI/CD
  envs/bootstrap-gcp/
  envs/prod-aws/        # gọi modules/aws/* và modules/common/*
  envs/prod-gcp/
deploy/helm/tickeasy/   # chart chung cho 9 thành phần
  values.yaml
  values-aws.yaml, values-gcp.yaml        # registry, annotation load balancer, storage class
  values-small.yaml, values-peak.yaml     # bản sao, HPA, tài nguyên, tỷ lệ lấy mẫu
```

- **State:** lưu ở bucket S3 (khóa bằng `use_lockfile`) hoặc bucket GCS (khóa sẵn có). Bucket bật mã hóa và versioning.
- **Bucket state** do stack `bootstrap` tạo. Stack này chạy tay một lần.
- **Hạ tầng dev hiện tại** chuyển vào `infra/envs/dev` theo cùng cấu trúc.

### 10. Triển khai liên tục

Có hai workflow GitHub Actions. Cả hai xác thực với cloud bằng OIDC. **Mọi thay đổi lên production đều do người chạy tay** (`workflow_dispatch`): không workflow nào tự áp dụng lên production khi merge. Job áp dụng chạy trong GitHub Environment `production`, chỉ cho phép từ nhánh `main`. Biến `PROD_CLOUD` (`aws` hoặc `gcp`) chọn thư mục `envs/prod-<cloud>` và file `values-<cloud>.yaml`. Biến `PROD_PROFILE` lưu profile đang chạy, `PROD_DEPLOYED_SHA` lưu commit đang chạy trên production.

**Workflow hạ tầng (`infra.yml`):**
- PR sửa `infra/`: tự chạy `tofu fmt -check`, `tofu validate`, `tofu plan` với `PROD_PROFILE` hiện tại, và đăng phần thay đổi vào PR. Không apply.
- Chạy tay với tham số `profile` (mặc định là `PROD_PROFILE` hiện tại):
  1. Chạy `tofu plan` và in phần thay đổi ra log.
  2. Chạy `tofu apply` đúng bản plan vừa tạo.
  3. Chạy `helm upgrade` với `values-<profile>.yaml` (bỏ qua khi profile là `off`).
  4. Cập nhật `PROD_PROFILE`.
- Người chạy xem phần thay đổi trong PR trước khi merge; workflow chạy tay chỉ dùng mã trên `main`.

**Workflow ứng dụng (`cd.yml`), chạy tay với tham số `ref` (mặc định là commit mới nhất của `main`):**
1. **Kiểm tra điều kiện:** CI của commit đó đã thành công; `PROD_PROFILE` khác `off`.
2. **Phát hiện thành phần thay đổi** giữa `PROD_DEPLOYED_SHA` và commit được chọn bằng `.github/scripts/detect-affected.py`. Lần triển khai đầu tiên coi mọi thành phần là thay đổi.
3. **Build image:** mỗi thành phần thay đổi build một image `linux/amd64`, tag bằng commit SHA, đẩy lên registry; bỏ qua nếu image tag đó đã có. Image `tickeasy-migrations` chứa Flyway cùng thư mục `db/migration` của các service. Thành phần không thay đổi giữ nguyên tag đang chạy.
4. **Migration:** chạy Kubernetes Job dùng image `tickeasy-migrations`, `flyway migrate` từng database bị ảnh hưởng, từ bên trong cụm. Job lỗi thì workflow dừng, ứng dụng giữ nguyên bản cũ.
5. **Triển khai:** `helm upgrade --install --atomic --wait --timeout 10m` với tag image mới. Pod mới không qua readiness thì Helm tự quay về bản trước.
6. **Smoke test:** gọi `GET https://api.<domain>/actuator/health` và `GET https://api.<domain>/api/v1/events`. Thất bại thì chạy `helm rollback` về revision trước.
7. **Ghi nhận:** thành công thì cập nhật `PROD_DEPLOYED_SHA`.

Muốn quay về một bản cũ, chạy lại `cd.yml` với `ref` là commit cũ; quy tắc migration bên dưới bảo đảm bản cũ chạy được trên schema mới.

**Quy tắc migration:**
- Mỗi migration phải chạy được với cả bản ứng dụng ngay trước nó, vì trong lúc rolling update có hai phiên bản chạy song song, và rollback chỉ lùi code chứ không lùi schema.
- Thay đổi phá vỡ tương thích tách thành ba bản phát hành:
  1. Thêm cấu trúc mới, code ghi vào cả cũ lẫn mới.
  2. Chuyển dữ liệu, code đọc cấu trúc mới.
  3. Xóa cấu trúc cũ.

### 11. Đo tải

- Đo ở profile `peak`, máy sinh tải là VM `k6` trong subnet private, gọi thẳng load balancer bằng tên miền nội bộ trỏ vào IP load balancer. Kịch bản và tiêu chí đạt theo chương kiểm thử.
- Dữ liệu mẫu (sự kiện, suất diễn, tài khoản người mua) do script seed nạp sau khi bật profile.
- Kết quả xuất thành báo cáo trong `docs/04-testing/reports` trước khi chuyển profile, vì dữ liệu SigNoz mất khi chuyển sang `off`.

## Hệ quả

**Tích cực**

- Một bộ Helm chart và một quy trình CD dùng cho cả AWS lẫn GCP. Khi chuyển cloud, chỉ viết lại các module tầng nền có cùng giao diện.
- Chịu được NFR01–NFR04 nhờ ba lớp: phòng chờ chặn lượng vào, tăng máy trước giờ mở bán, HPA làm lưới an toàn. Dữ liệu tiền và đơn nằm trên dịch vụ managed có PITR.
- Chi phí theo giờ dùng thật. Theo ước tính từ bảng giá công khai (cần kiểm lại bằng Pricing Calculator), trên AWS:
  - Profile `small` khoảng 0,8 USD/giờ.
  - Profile `peak` khoảng 2 USD/giờ.
  - Profile `off` chỉ còn phí lưu trữ.
  - Trên GKE, phí quản lý cụm được free tier chi trả.
- Không có khóa cloud dài hạn trong GitHub. Không có cổng quản trị mở ra Internet.

**Tiêu cực và rủi ro chấp nhận**

- **Một zone:** sự cố cả zone làm hệ thống ngừng tới khi zone phục hồi.
- **Kafka một broker:** VM `data` hỏng làm các luồng bất đồng bộ (phát vé sau thanh toán, thông báo, ghi sổ) dừng tới khi dựng lại VM và phát lại outbox. Đơn hàng và thanh toán không mất vì đã nằm trong PostgreSQL.
- **Profile `off`** làm mất lịch sử giám sát. Mỗi lần bật lại mất khoảng 20–30 phút dựng hạ tầng cộng thời gian khôi phục dữ liệu.
- **Phải duy trì hai bộ module tầng nền,** mỗi cloud một bộ.
- **Phòng chờ tự động phụ thuộc VM `signoz`.** Bật thủ công trước giờ mở bán là cách chính.

**Việc cần làm để hiện thực**

1. Stack `bootstrap`, các module tầng nền và `envs/prod-<cloud>`. Chuyển hạ tầng dev vào `infra/envs/dev`, state chuyển lên bucket.
2. Helm chart `deploy/helm/tickeasy` cùng các file values theo cloud và profile.
3. Image `tickeasy-migrations` và Kubernetes Job chạy migration.
4. CronJob `pg_dump`, job khôi phục, quy trình bật/tắt profile.
5. Công cụ republish outbox: đặt lại trạng thái chờ gửi cho các bản ghi trong một khoảng thời gian.
6. Cấu hình rate limit và CAPTCHA cho tài khoản k6 ở profile `peak`.
7. Workflow `infra.yml` và `cd.yml` theo mục 10.
8. Runbook trong `docs/05-deployment/runbooks`: trước giờ mở bán, bật/tắt profile, khôi phục dữ liệu.
