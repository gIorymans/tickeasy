# ADR-0004: Hạ tầng production và quy trình triển khai liên tục

- **Trạng thái**: Accepted
- **Ngày**: 2026-11-24; sửa 2026-11-27 (MongoDB tự chạy trên VM `mongo` thay cho Atlas, xem mục 2)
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
    Svc --> MongoVM["VM mongo: MongoDB"]
    Svc --> Obj[("Object storage")]
    Svc --> Ext["Cổng thanh toán, Mail/SMS"]
    SigNoz -->|Webhook phòng chờ| CF
```

Nguyên tắc đặt từng thành phần:

- **Thành phần không giữ dữ liệu** chạy trên Kubernetes: Web App, Gateway và 7 service.
- **Dữ liệu không được mất**, hoặc mất thì dừng bán, dùng dịch vụ managed: PostgreSQL, Redis, object storage. Riêng MongoDB tự chạy trên VM `mongo` riêng, dữ liệu nằm trên một persistent disk tách khỏi VM (lý do ở mục 2).
- **Dữ liệu dựng lại được** tự chạy trên VM: Kafka, Elasticsearch.
- **SigNoz** chạy trên VM riêng, ngoài cụm Kubernetes.

### 2. Thành phần và ánh xạ sang từng cloud

Region Singapore, một zone (`ap-southeast-1a` trên AWS, `asia-southeast1-a` trên GCP). Image build cho `linux/amd64`.

| Thành phần | Cách chạy | AWS | GCP |
|---|---|---|---|
| DNS, HTTPS, CDN, WAF | Cloudflare, proxy bật, TLS Full (strict) | Cloudflare | Cloudflare |
| Load balancer | chỉ nhận từ dải IP của Cloudflare và IP NAT | NLB | External passthrough NLB |
| Kubernetes | Cụm managed, 1 zone | EKS | GKE Standard, zonal |
| Node pool `base` | On-demand, 2 vCPU / 8 GB, chỉ có ở profile `small` | `m6i.large` | `e2-standard-2` |
| Node pool `core` | On-demand, 4 vCPU / 16 GB, chỉ có ở profile `peak` | `m6i.xlarge` | `e2-standard-4` |
| Node pool `burst` | Spot, 4 vCPU / 16 GB, chỉ chạy service không giữ dữ liệu | `m6i.xlarge` Spot | `e2-standard-4` Spot |
| PostgreSQL 17 | Managed, 1 instance chứa 7 database, chỉ IP private | RDS for PostgreSQL | Cloud SQL for PostgreSQL (Enterprise) |
| Redis 7.x | Managed, 1 primary + 1 replica, không bật cluster mode, chỉ IP private | ElastiCache (Redis OSS) | Memorystore for Redis, Standard tier |
| MongoDB 8.0 | VM `mongo` riêng, replica set `rs0` một node (cần transaction và change stream), dữ liệu trên persistent disk 10 GB giữ ở mọi profile | EC2 + EBS | Compute Engine + persistent disk `pd-balanced` |
| Object storage | Ảnh banner, bản sao lưu; truy cập qua S3 API | S3 | GCS (S3 interoperability, HMAC key) |
| VM `data` | Kafka 3.9 KRaft 1 broker, Elasticsearch 8.18 single node, Docker Compose | EC2 | Compute Engine |
| VM `signoz` | SigNoz theo cấu hình `infra/signoz`, 2 vCPU / 16 GB, ổ 30 GB | `r6i.large` | `e2-highmem-2` |
| VM `k6` | Máy sinh tải, chỉ tồn tại ở profile `peak` | `c6i.xlarge` | `e2-highcpu-4` |
| NAT | 1 NAT, IP tĩnh | NAT Gateway | Cloud NAT |
| Secret | Kho bí mật của cloud, đồng bộ vào cụm bằng External Secrets Operator | SSM Parameter Store | Secret Manager |
| Container registry | Giữ 20 image gần nhất mỗi thành phần | ECR | Artifact Registry |
| Định danh cho CI/CD | GitHub OIDC, không dùng khóa dài hạn | IAM role | Workload Identity Federation |
| Truy cập vận hành | Không mở cổng quản trị ra Internet. VM `signoz` join Tailscale (giao diện SigNoz); VM `data`, `mongo` vào bằng SSH qua IAP với OS Login; API cụm xác thực bằng IAM | Tailscale, SSM Session Manager | Tailscale, IAP TCP forwarding |

**MongoDB tự chạy thay cho Atlas (sửa 2026-11-27).** Atlas tính tiền trên tài khoản Atlas, kể cả khi pause, không trừ vào credit của cloud. MongoDB chỉ phục vụ Catalog nên tự chạy là đủ, đặt trên VM riêng thay vì chung VM `data` vì:

- **Vòng đời khác nhau.** Kafka và Elasticsearch là dữ liệu dựng lại được, VM `data` bị xóa ở profile `off`. MongoDB là nguồn của Catalog và của index tìm kiếm (ADR-0003), nên dữ liệu nằm trên một persistent disk riêng, sống qua mọi profile. Đặt chung thì một sự cố trên VM `data` mất cùng lúc cả nguồn lẫn bản dựng lại từ nguồn.
- **Cô lập tài nguyên.** VM `data` đã dành khoảng 6/8 GB cho Kafka và Elasticsearch; cache WiredTiger cần RAM riêng. Chung VM thì OOM của một thành phần kéo theo cả tìm kiếm, nhắn tin và Catalog.
- **Đổi kích thước độc lập.** Đổi profile hay đổi máy VM `data` không làm MongoDB khởi động lại, và số đo tải tách được từng thành phần.

Đổi lại: chỉ một node, không tự failover như Atlas 3 node; VM hỏng thì dựng lại VM và gắn lại ổ; ổ hỏng thì mất dữ liệu (không có snapshot định kỳ, xem mục 8).

Add-on trong cụm: Traefik, External Secrets Operator, metrics-server, SigNoz k8s-infra (sửa 2026-12-16), và Cluster Autoscaler (chỉ cần trên EKS; GKE có sẵn autoscaler). Cụm không chạy service mesh, không chạy GitOps controller và không chạy cơ sở dữ liệu.

**Tên miền:** `<domain>` là Web App, `api.<domain>` là API Gateway. Callback của cổng thanh toán và webhook phòng chờ đi vào `api.<domain>`.

### 3. Mạng

- Một VPC, gồm subnet public (load balancer, NAT) và subnet private (node, VM, PostgreSQL, Redis).
- PostgreSQL, Redis, VM `data`, VM `mongo` và VM `signoz` chỉ có IP private.
- Load balancer chỉ nhận traffic từ dải IP của Cloudflare và từ IP NAT. IP NAT là đường đi của VM `k6` và VM `signoz`.

### 4. Profile vận hành

Kích thước hạ tầng do một biến `profile` quyết định. Mọi profile dùng chung một bộ mã IaC và một Helm chart.

| | `off` | `small` | `peak` |
|---|---|---|---|
| Khi dùng | Ngoài các đợt demo, đo tải | Demo, vận hành thường ngày | Đo tải, đợt mở bán lớn |
| Node | Không có | `base` × 2 | `core` × 2 + `burst` 0–4 |
| PostgreSQL | Dừng (chỉ tính phí ổ đĩa, dữ liệu giữ nguyên) | 2 vCPU / 4 GB, `max_connections` 200 | 4 vCPU / 16 GB, `max_connections` 400 |
| Redis | Không có | 1 GB (`cache.t4g.small` / Standard 1 GB) | `cache.m7g.large` / Standard 5 GB |
| VM `mongo` | Không có (ổ dữ liệu giữ nguyên) | 2 vCPU / 4 GB | 2 vCPU / 8 GB |
| VM `data` | Không có | 2 vCPU / 8 GB | 4 vCPU / 16 GB |
| VM `signoz` | Không có | Có | Có |
| VM `k6` | Không có | Không có | Có |
| Gateway, Catalog | Không có | 1 bản sao, HPA tối đa 2 | 1 trên `core` + 4 trên `burst` |
| Booking | Không có | 1 bản sao, HPA tối đa 2 | 1 trên `core` + 2–6 trên `burst` (HPA) |
| Payment | Không có | 1 bản sao, HPA tối đa 2 | 1 trên `core` + 1–3 trên `burst` (HPA) |
| Identity | Không có | 1 bản sao | 1 trên `core` + 1 trên `burst` |
| Ticketing, Analytics, Notification | Không có | 1 bản sao | 1 trên `core` |
| Web App, Traefik | Không có | 2 bản sao | 2 bản sao trên `core` |
| Lấy mẫu trace | Không có | 100% | 10% |

Ở profile `off` vẫn giữ lại: VPC (instance PostgreSQL đang dừng cần nó), instance PostgreSQL (đang dừng), bucket state, bucket ảnh, bucket sao lưu, registry, ổ dữ liệu MongoDB, cấu hình Cloudflare.

### 5. Cấu hình ứng dụng trên Kubernetes

- **Tài nguyên mỗi service Java:** request 500m CPU / 768 Mi, limit 1 Gi RAM, `-XX:MaxRAMPercentage=75`. Web App: limit 512 Mi.
- **Probe:** readiness `/actuator/health/readiness`, liveness `/actuator/health/liveness`. Bật graceful shutdown.
- **Thành phần có từ 2 bản sao:** PodDisruptionBudget `minAvailable: 1`, trải bản sao trên nhiều node.
- **HPA:** theo CPU, ngưỡng 70%, cửa sổ ổn định khi tăng 60 giây (sửa 2026-12-01: với 180 giây, HPA của Booking không thêm pod dù CPU vượt ngưỡng suốt 17 phút trong lần đo ngày 2026-11-30; nguyên nhân chưa xác định, lần đo sau ghi lại trạng thái HPA bằng `hpa-watch.sh`).
- **Kết nối PostgreSQL:** Hikari `maximum-pool-size` = 8 mỗi instance, Booking 16 ở `peak`. Luôn giữ: tổng (số bản sao tối đa × pool) ≤ 80% `max_connections` của profile. Ở `peak`: Booking 7 × 16 + Payment 4 × 8 + Identity 2 × 8 + 3 service còn lại × 8 = 184 ≤ 320.
- **Vị trí pod (sửa 2026-12-01).** Mỗi thành phần luôn có 1 bản chính chạy trên node on-demand (`base` ở `small`, `core` ở `peak`), là node Google không thu hồi. Traefik và Web App chỉ chạy trên node on-demand. Ở `peak`, Gateway, Catalog, Booking, Payment và Identity có thêm bản phụ trên `burst` (Deployment `<tên>-spot`, dùng chung Service với bản chính), và bản phụ của mỗi thành phần được rải đều trên các node `burst` (node nhiều nhất hơn node ít nhất tối đa 1 bản). Mất một node Spot vì vậy chỉ mất một phần nhỏ bản phụ của mỗi thành phần. (Sửa 2026-12-02: trước đây mỗi node `burst` giữ tối đa 1 bản phụ của một thành phần. Booking cần tới 6 bản phụ trong khi pool `burst` tối đa 4 node, và thêm node thì vượt quota 40 vCPU, nên đổi sang rải đều: 4 node chứa được 18 bản phụ, khoảng 9 vCPU. Gateway và Catalog giữ cố định 4 bản phụ ở `peak`, vì ở 1.000 request/giây chúng cần khoảng 1,6 và 2,2–2,8 core, và với ít bản hơn, phút đầu đợt mở bán chạy thiếu pod trong lúc HPA còn tăng; Booking tối đa 6 bản phụ vì đã chạm trần 4 ở 345% CPU so với request. Lần đo ngày 2026-12-02, xem [báo cáo](../04-testing/reports/p7-load-production.md).) Lý do: lần đo giai đoạn 7 ngày 2026-11-30, cả 3 bản Booking và cả 3 bản Catalog cùng nằm trên một node Spot, và sáng hôm sau các node Spot bị thu hồi. Trước đó, các service ưu tiên `base` và tràn sang `burst`, nhưng 2 node `base` chỉ chứa được khoảng 3 pod Java ở `peak`, và Traefik cùng 2/3 Gateway trên `base` làm 2 node này chạm 85–93% CPU ở 1.000 request/giây. Traefik chạy 2 bản trên 2 node khác nhau, giới hạn 1 GiB bộ nhớ (sửa 2026-11-29: 1 bản 256 MiB bị OOMKilled ở 750–1.000 request/giây); ở `peak` nó xin 500m CPU để không bị các service giành CPU.
- **Cấu hình và bí mật:** bí mật đọc từ External Secrets; cấu hình khác truyền qua biến môi trường trong values của Helm.

Các con số trong mục 4 và 5 được chỉnh lại theo kết quả đo tải.

### 6. Quy trình trước giờ mở bán

Giờ mở bán do ban tổ chức đặt nên biết trước. Với đợt mở bán lớn:

1. **T−30 phút:** chuyển sang profile `peak`. Mọi pod dời từ `base` sang `core` theo 3 bước: thêm `core`, deploy lại để pod mới chạy trên `core` trước khi pod cũ dừng, rồi mới bỏ `base` (workflow Infra tự làm). Kiểm tra 2 node `core` và node `burst` đã sẵn sàng, mỗi thành phần đã có bản chính và đủ số bản phụ tối thiểu.
2. **T−20 phút:** làm nóng đường đọc trong 2 phút (danh sách, gợi ý, chi tiết sự kiện sắp mở bán), để JVM và Elasticsearch đã ấm khi người mua vào. Lần đo ngày 2026-12-02, lượt đầu tiên ở 1.000 request/giây chậm vì JVM, cache và Elasticsearch còn nguội.
3. **T−15 phút:** admin bật phòng chờ cho suất diễn qua API quản trị, rồi kiểm tra một lượt vào hàng.
4. **Trong đợt bán:** cảnh báo SigNoz là lớp dự phòng tự bật phòng chờ khi tải hoặc độ trễ vượt ngưỡng.
5. **Sau khi bán xong:** chuyển về profile `small`.

### 7. Giám sát

- Mỗi pod gắn OpenTelemetry Java agent, gửi OTLP HTTP tới IP private của VM `signoz`, cổng 4318. Lấy mẫu trace theo `parentbased_traceidratio`, tỷ lệ theo profile. Metrics và logs không lấy mẫu.
- Metric của node và pod (sửa 2026-12-16): SigNoz k8s-infra chạy 1 agent mỗi node (kubelet: CPU, RAM node và pod) và 1 collector cho cả cụm (API Kubernetes: số node, pod, trạng thái), gửi OTLP HTTP tới cùng địa chỉ như các service, 15 giây một lần. Chỉ lấy metric: log container và sự kiện Kubernetes tắt, vì các service đã gửi log qua OTLP. Mỗi pod collector xin 20m CPU và 64 MiB. Lý do: trước đó SigNoz chỉ có metric trong JVM, không thấy CPU, RAM thật của node và pod. `deploy.sh` cài addon này; lỗi ở bước này chỉ cảnh báo, không dừng deploy ứng dụng.
- Thời hạn lưu: mặc định của SigNoz; ổ VM `signoz` 30 GB, theo dõi dung lượng và giảm thời hạn lưu nếu ổ gần đầy.
- Giao diện SigNoz chỉ truy cập qua Tailscale.
- SigNoz thuộc đường bảo vệ tải: webhook phòng chờ gọi `https://api.<domain>/api/v1/internal/waiting-room/trigger` bằng secret dùng chung. Rule WAF của Cloudflare chỉ cho phép đường dẫn này từ IP NAT.
- VM `signoz` chạy on-demand, container đặt `restart: unless-stopped`. SigNoz có cảnh báo cho chính VM của nó (CPU, RAM, ổ đĩa).

### 8. Sao lưu và khôi phục

- **PostgreSQL:**
  - Không bật backup hằng ngày và PITR (sửa 2026-11-27, để giảm chi phí). Chỉ giữ bản backup cuối Cloud SQL tự chụp khi instance bị xóa, lưu 30 ngày.
- **MongoDB:** không sao lưu định kỳ (sửa 2026-11-27). Trước thay đổi rủi ro thì chụp tay một snapshot của ổ `tickeasy-mongo-data`; journal WiredTiger nằm cùng ổ nên snapshot khôi phục được.
- **Redis:** không sao lưu. Dữ liệu trong đó là tạm (phòng chờ, giữ ghế, rate limit, cache).
- **Elasticsearch:** không sao lưu. Index dựng lại từ MongoDB theo ADR-0003.
- **Kafka:** không sao lưu. Outbox giữ sự kiện đã phát trong 7 ngày; khi cần phát lại thì đặt lại trạng thái chờ gửi của các bản ghi đó bằng SQL.

**Chuyển sang `off`** (workflow `infra.yml` làm theo thứ tự; sửa 2026-11-28):
1. Dừng nhận traffic: API Gateway và Web App về 0 bản sao.
2. Chờ outbox của các database PostgreSQL và của Catalog (MongoDB) không còn bản ghi chờ gửi, consumer lag Kafka bằng 0. Quá thời gian chờ thì trả traffic lại và giữ profile cũ.
3. Gỡ release ứng dụng và Traefik để GKE nhả IP tĩnh của load balancer.
4. Apply profile `off`: PostgreSQL dừng, không bị xóa; VM `mongo` bị xóa, ổ dữ liệu của nó giữ lại.

**Bật lại từ `off`:**
1. Apply profile `small`: PostgreSQL chạy lại với dữ liệu cũ, VM `mongo` gắn lại ổ dữ liệu cũ. VM mới có IP mới; script khởi tạo cập nhật member của replica set theo IP đó.
2. Topic Kafka tự tạo khi service gửi tin đầu tiên (auto-create, như dev).
3. Index Elasticsearch tự dựng lại: Catalog đồng bộ index từ MongoDB theo chu kỳ.
4. `infra.yml` tự khởi chạy CD cho commit mới nhất của `main`. CD deploy backend trước, build Web App khi API đã trả lời, rồi deploy Web App; sau mỗi lần deploy kiểm tra MongoDB là primary, Kafka trả lời, index tìm kiếm đã có.
5. Tạo tài khoản admin SigNoz trên VM `signoz` mới (làm tay qua Tailscale).

Trình tự chi tiết cho người vận hành: [runbook đổi profile](../05-deployment/runbooks/profile-switch.md).

### 9. Tổ chức IaC

Công cụ là OpenTofu. Mỗi module tầng nền có một bản cài đặt cho mỗi cloud, dùng cùng tên biến đầu vào và đầu ra. Ví dụ module `postgres` nhận `profile`, `databases` và trả về `host`, `port`, `secret_ref`.

```
infra/
  modules/aws/{network,cluster,postgres,redis,vm,storage,registry,identity}
  modules/gcp/{network,cluster,postgres,redis,vm,storage,registry,identity}
  modules/common/{cloudflare,tailscale}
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

Có hai workflow GitHub Actions. Cả hai xác thực với cloud bằng OIDC. **Mọi thay đổi lên production đều do người chạy tay** (`workflow_dispatch`): không workflow nào tự áp dụng lên production khi merge. Job áp dụng chạy trong GitHub Environment `production`, chỉ cho phép từ nhánh `main`. Profile đang chạy đọc từ output `profile` của state, không lưu ở biến GitHub. Workflow viết cho GCP (`envs/prod-gcp`, `values-gcp.yaml`); chạy trên AWS thì thêm bản tương ứng.

Repo private trên gói GitHub Free không có branch protection, nên commit CI đỏ vẫn vào được `main` (sửa 2026-11-28). `cd.yml` vì vậy tự kiểm tra: chỉ triển khai commit có lần chạy CI trên `main` thành công.

**Workflow hạ tầng (`infra.yml`):**
- PR sửa `infra/`: tự chạy `tofu fmt -check`, `tofu validate`, `tofu plan` với profile đang chạy, và đăng phần thay đổi vào PR. Không apply.
- Chạy tay với tham số `profile`:
  1. Sang `off`: dừng traffic, chờ outbox và consumer, gỡ release (mục 8).
  2. Chạy `tofu apply`.
  3. Đổi giữa `small` và `peak`: `helm upgrade` release với đúng image đang chạy và `values-<profile>.yaml`, rồi kiểm tra dữ liệu.
  4. Bật từ `off`: khởi chạy `cd.yml` cho commit mới nhất của `main`.
- Người chạy xem phần thay đổi trong PR trước khi merge; workflow chạy tay chỉ dùng mã trên `main`.

**Workflow ứng dụng (`cd.yml`), chạy tay với tham số `commit` (mặc định là commit mới nhất của `main`):**
1. **Kiểm tra:** commit phải nằm trên `main` và có lần chạy CI trên `main` thành công.
2. **Build image:** build cả 9 thành phần song song, mỗi thành phần một image `linux/amd64` tag bằng 7 ký tự đầu của commit SHA, đẩy lên registry; image đã có thì bỏ qua. Web App prerender từ API thật, nên khi API chưa chạy (vừa bật từ `off`) thì build sau khi backend đã deploy.
3. **Triển khai:** `helm upgrade --install --atomic --wait --timeout 15m` với tag image mới. Mỗi service tự chạy Flyway cho database của mình khi khởi động; migration lỗi thì pod không qua readiness và Helm tự quay về bản trước.
4. **Kiểm tra dữ liệu:** một Job trong cụm kiểm tra MongoDB là primary ghi được, Kafka trả lời, index tìm kiếm đã có.
5. **Smoke test:** gọi `GET https://api.<domain>/actuator/health`, `GET https://api.<domain>/api/v1/events` và trang chủ Web App. Thất bại thì workflow báo lỗi để người chạy quyết định quay về bản cũ.

Muốn quay về một bản cũ, chạy lại `cd.yml` với `commit` là commit cũ; quy tắc migration bên dưới bảo đảm bản cũ chạy được trên schema mới.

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
- Chịu được NFR01–NFR04 nhờ ba lớp: phòng chờ chặn lượng vào, tăng máy trước giờ mở bán, HPA làm lưới an toàn. Dữ liệu tiền và đơn nằm trên dịch vụ managed; không có backup hằng ngày nên hỏng instance là mất dữ liệu kể từ lần backup tay gần nhất, chấp nhận được với môi trường demo.
- Chi phí theo giờ dùng thật. Theo ước tính từ bảng giá công khai (cần kiểm lại bằng Pricing Calculator), trên AWS:
  - Profile `small` khoảng 0,8 USD/giờ.
  - Profile `peak` khoảng 2 USD/giờ.
  - Profile `off` chỉ còn phí lưu trữ.
  - Trên GKE, phí quản lý cụm được free tier chi trả.
- Không có khóa cloud dài hạn trong GitHub. Không có cổng quản trị mở ra Internet.

**Tiêu cực và rủi ro chấp nhận**

- **Một zone:** sự cố cả zone làm hệ thống ngừng tới khi zone phục hồi.
- **Kafka một broker:** VM `data` hỏng làm các luồng bất đồng bộ (phát vé sau thanh toán, thông báo, ghi sổ) dừng tới khi dựng lại VM và phát lại outbox. Đơn hàng và thanh toán không mất vì đã nằm trong PostgreSQL.
- **Profile `off`** làm mất lịch sử giám sát. Mỗi lần bật lại mất khoảng 20–30 phút dựng hạ tầng.
- **Phải duy trì hai bộ module tầng nền,** mỗi cloud một bộ.
- **Phòng chờ tự động phụ thuộc VM `signoz`.** Bật thủ công trước giờ mở bán là cách chính.

**Việc cần làm để hiện thực**

1. Stack `bootstrap`, các module tầng nền và `envs/prod-<cloud>`. Chuyển hạ tầng dev vào `infra/envs/dev`, state chuyển lên bucket.
2. Helm chart `deploy/helm/tickeasy` cùng các file values theo cloud và profile.
3. Quy trình bật/tắt profile.
4. Cấu hình rate limit và CAPTCHA cho tài khoản k6 ở profile `peak`.
5. Workflow `infra.yml` và `cd.yml` theo mục 10.
6. Runbook `docs/05-deployment/runbooks/profile-switch.md`: bật, tắt, đổi profile.
