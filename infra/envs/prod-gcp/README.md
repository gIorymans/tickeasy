# Production GCP

Stack production trên GCP. Thiết kế: [ADR-0004](../../../docs/06-adr/0004-production-deployment.md), kế hoạch: [gcp-production-plan.md](../../../docs/05-deployment/gcp-production-plan.md) giai đoạn 2. State nằm ở bucket `tickeasy-prod-515715-tfstate`, prefix `prod-gcp`.

Tới giai đoạn 5, stack chạy tay từ máy cá nhân. Sau đó chạy qua workflow `infra.yml`.

Chỉ VM `signoz` join Tailscale (giao diện SigNoz); VM `data` và `mongo` vào bằng SSH qua IAP (mục Truy cập VM). Provider Tailscale dùng một OAuth client riêng cho production: scope Auth Keys (write), **chỉ** gắn tag `tag:prod-server` (Tailscale bắt key mang đúng bộ tag của client, nên không dùng chung client với dev). Tag phải có trong `tagOwners` của tailnet. Chạy từ máy cá nhân thì chép `secrets.auto.tfvars.example` thành `secrets.auto.tfvars` (đã gitignore) rồi điền; trên CI đặt các biến `TF_VAR_*` cùng tên.

Provider Cloudflare dùng một API token giới hạn trong zone `tickeasy.io.vn`, quyền: DNS Edit, Zone Settings Edit, Zone WAF Edit, SSL and Certificates Edit (`cloudflare_api_token`).

MongoDB tự chạy trên VM `mongo` (ADR-0004 mục 2); cụm Atlas cũ đã xóa ngày 2026-11-27, stack không còn dùng provider Atlas.

## Thành phần

| Module | Tạo ra |
|---|---|
| [`network`](../../modules/gcp/network) | VPC `tickeasy`, subnet private, Cloud NAT có IP tĩnh, dải IP private cho Cloud SQL và Memorystore, firewall cho load balancer, firewall SSH từ dải IAP `35.235.240.0/20` tới VM gắn tag `iap-ssh` |
| [`cluster`](../../modules/gcp/cluster) | GKE Standard zonal `tickeasy`, node pool `base` (`e2-standard-2` × 2), node pool `burst` (Spot `e2-standard-4`, mặc định 0 node, taint `tickeasy.io/burst`), service account `tickeasy-gke-nodes` |
| [`postgres`](../../modules/gcp/postgres) | Cloud SQL PostgreSQL 17 `tickeasy-pg-<hex>` (2 vCPU / 4 GB, `max_connections` 200), ổ SSD 10 GB tự tăng, chỉ IP private, bắt buộc TLS, không backup hằng ngày và không PITR (chỉ backup cuối khi xóa instance, giữ 30 ngày), bật deletion protection. Muốn tạo lại instance (ví dụ giảm ổ) thì tạm đặt `deletion_protection = false` và tạo khi instance đang chạy: database và user không tạo hay xóa được trên instance đã dừng. Profile `off` dừng instance chứ không xóa, dữ liệu giữ nguyên. Mỗi service một database và một user cùng tên; mật khẩu ở Secret Manager `postgres-<service>-password` |
| [`redis`](../../modules/gcp/redis) | Memorystore Redis 7.2 `tickeasy-redis`, Standard 1 GB (primary + replica), chỉ IP private, bật AUTH (Secret Manager `redis-auth`), không mã hóa trên đường truyền vì service chưa có cấu hình TLS cho Redis |
| [`storage`](../../modules/gcp/storage) | Bucket `tickeasy-prod-515715-catalog-assets` (ảnh banner, đọc công khai), bucket `tickeasy-prod-515715-backups` (tự xóa sau 30 ngày), bucket private `tickeasy-prod-515715-identity-private` và `tickeasy-prod-515715-analytics-private` (tài liệu Identity, file xuất của Analytics), service account `tickeasy-storage` có HMAC key cho S3 API (Secret Manager `storage-hmac-access-key`, `storage-hmac-secret-key`) |
| [`vm`](../../modules/gcp/vm) `data` | VM `tickeasy-data` (`e2-standard-2`, đĩa 20 GB, IP private cố định) chạy [vm/data-compose.yaml](vm/data-compose.yaml): Kafka 3.9 một broker (cổng 9094) và Elasticsearch 8.18 (cổng 9200, user `elastic`, mật khẩu ở Secret Manager `data-elastic-password`). SSH qua IAP |
| [`vm`](../../modules/gcp/vm) `signoz` | VM `tickeasy-signoz` (`e2-highmem-2`, đĩa 30 GB, IP private cố định) chạy SigNoz từ [infra/signoz](../../signoz) (bản Foundry sinh ra) cộng [vm/signoz-override.yaml](vm/signoz-override.yaml) (ClickHouse 10 GB, tắt log tự chẩn đoán, dữ liệu trên ổ `tickeasy-signoz-data` mount ở `/mnt/data`). OTLP gRPC 4317 và HTTP 4318 cho pod; giao diện cổng 8080 chỉ mở qua Tailscale tại `http://tickeasy-prod-signoz:8080` |
| [`vm`](../../modules/gcp/vm) `mongo` | VM `tickeasy-mongo` (`e2-medium`, ổ boot `pd-standard` 20 GB, IP private cố định) chạy [vm/mongo-compose.yaml](vm/mongo-compose.yaml): MongoDB 8.0 replica set `rs0` một node, cổng 27017, mạng host. Dữ liệu và key replica set nằm trên ổ `tickeasy-mongo-data` (`pd-balanced` 10 GB, `prevent_destroy`, gắn tại `/mnt/data`) tạo ngoài module nên giữ ở mọi profile; không snapshot định kỳ, chụp tay trước thay đổi rủi ro. User `root` (Secret Manager `mongo-root-password`) và `catalog` (readWrite trên database `catalog`, `mongo-catalog-password`); chuỗi kết nối ở `mongodb-catalog-uri`, dùng làm `SPRING_DATA_MONGODB_URI` của Catalog. SSH qua IAP |
| [`common/cloudflare`](../../modules/common/cloudflare) | Bản ghi A có proxy cho `tickeasy.io.vn` và `api.tickeasy.io.vn` trỏ vào IP tĩnh của load balancer; TLS Full (strict), luôn HTTPS, TLS tối thiểu 1.2; chứng chỉ Cloudflare Origin CA cho origin (Secret Manager `origin-tls-crt`, `origin-tls-key`, Traefik dùng ở giai đoạn 3); rule WAF chặn mọi `/api/v1/internal/*` trên `api.<domain>`, trừ `/api/v1/internal/waiting-room/*` đến từ IP NAT |
| [`common/tailscale`](../../modules/common/tailscale) | Auth key reusable, ephemeral, tag `tag:prod-server`, tự tạo lại khi hết hạn (90 ngày) |
| [`app.tf`](app.tf) | Phần chart [deploy/helm](../../../deploy) cần (giai đoạn 3): secret tự sinh `jwt-secret`, `identity-aes-key`, `ticketing-qr-secret-key`, `waiting-room-webhook-secret`; service account `tickeasy-external-secrets` cho External Secrets Operator, chỉ đọc được các secret ứng dụng dùng (không đọc key Tailscale), Workload Identity cho `external-secrets/external-secrets`; output `helm_values` là file values chứa địa chỉ hạ tầng |

Cụm GKE không có endpoint IP public. `kubectl` từ máy cá nhân hay từ CI đi qua DNS endpoint, và chỉ cần quyền IAM, không cần allowlist IP. Node không có IP public, ra Internet qua Cloud NAT và mang tag `tickeasy-lb-backend` để nhận traffic từ load balancer.

Dải địa chỉ:

| Dải | CIDR | Dùng cho |
|---|---|---|
| Subnet `tickeasy-private` | `10.10.0.0/20` | Node GKE, VM |
| Secondary `pods` | `10.20.0.0/16` | Pod GKE |
| Secondary `services` | `10.30.0.0/20` | Service GKE |
| `tickeasy-private-services` | `10.40.0.0/20` | Cloud SQL, Memorystore |

GCP không cần subnet public: load balancer và Cloud NAT là dịch vụ theo region. Firewall chỉ cho dải IP Cloudflare và IP NAT vào cổng 80, 443 của máy mang tag `tickeasy-lb-backend`. Rule chặn đứng trên các rule GKE tự tạo, nên Service `LoadBalancer` không mở thêm được đường vào.

## Cách chạy

Yêu cầu: giống [bootstrap-gcp](../bootstrap-gcp/README.md) (`gcloud` đăng nhập, ADC hợp lệ, OpenTofu ≥ 1.8). Chạy trong PowerShell.

```powershell
cd infra/envs/prod-gcp
tofu init
tofu plan -var profile=small -out=prod.tfplan
tofu apply prod.tfplan
```

Biến `profile` bắt buộc khai báo ở mọi lệnh `plan` và `apply`, không có giá trị mặc định.

## Profile

Biến `profile` quyết định kích thước mọi thành phần, theo bảng ở ADR-0004 mục 4. Các giá trị nằm trong `locals.profiles` ở [main.tf](main.tf).

| | `off` | `small` | `peak` |
|---|---|---|---|
| Network, NAT, IP load balancer | Không có | Có | Có |
| GKE | Không có | `base` × 2 | `base` × 2 + `burst` Spot 0–4 |
| Cloud SQL | Không có (bản backup cuối giữ 30 ngày) | `db-custom-2-4096`, `max_connections` 200 | `db-custom-4-16384`, `max_connections` 400 |
| Redis | Không có | Standard 1 GB | Standard 5 GB |
| VM `data` | Không có | `e2-standard-2`, Kafka 1g / ES 2g heap | `e2-standard-4`, Kafka 2g / ES 4g heap |
| VM `signoz` | Không có | `e2-highmem-2` | `e2-highmem-2` |
| VM `mongo` | Không có (ổ dữ liệu giữ nguyên) | `e2-medium`, cache 1,5 GB | `e2-standard-2`, cache 4 GB |
| Cloudflare | Giữ cấu hình, bỏ bản ghi DNS | Đủ | Đủ |
| Bucket, ổ dữ liệu MongoDB và SigNoz, chứng chỉ origin | Giữ | Giữ | Giữ |

Lưu ý khi đổi profile:
- Trước khi chuyển sang `off` phải `pg_dump` (runbook ở giai đoạn 6): Cloud SQL, Redis, Kafka và Elasticsearch đều mất dữ liệu.
- VM `mongo` tạo lại sau mỗi lần bật thường có IP private khác; `mongo-init` tự sửa host của member replica set và `mongodb-catalog-uri` được ghi lại theo IP mới.
- Dữ liệu SigNoz (tài khoản, dashboard, cảnh báo, API key, telemetry) nằm trên ổ `tickeasy-signoz-data` (20 GB, `prevent_destroy`), giữ qua mọi profile. Telemetry vẫn hết hạn theo thời hạn lưu đặt trong SigNoz, tính cả thời gian tắt.
- IP NAT và IP load balancer đổi sau mỗi lần bật lại; rule WAF và DNS Cloudflare tự cập nhật theo.

## Kiểm tra network

Tạo một VM tạm không có IP public. Startup script của VM gọi một dịch vụ trả về IP nguồn rồi ghi vào serial log:

```powershell
gcloud compute instances create nat-check --zone=asia-southeast1-b --machine-type=e2-micro --subnet=tickeasy-private --no-address --metadata=startup-script='curl -s https://checkip.amazonaws.com > /dev/ttyS0'
gcloud compute instances get-serial-port-output nat-check --zone=asia-southeast1-b | Select-String '^\d+\.\d+\.\d+\.\d+$'
tofu output nat_ip
gcloud compute instances delete nat-check --zone=asia-southeast1-b --quiet
```

Kết quả đạt khi hai IP trùng nhau. Nhớ xóa VM sau khi thử.

## Kết nối cụm

Cần cài plugin xác thực một lần: `gcloud components install gke-gcloud-auth-plugin`. Sau đó:

```powershell
gcloud container clusters get-credentials tickeasy --location asia-southeast1-b --project tickeasy-prod-515715 --dns-endpoint
kubectl get nodes
```

Kết quả đúng: hai node của pool `base` ở trạng thái `Ready`.

## Kiểm tra PostgreSQL

Chạy một pod `psql` tạm trong cụm, đăng nhập bằng user `booking`:

```powershell
$env:PGPASSWORD = gcloud secrets versions access latest --secret=postgres-booking-password --project=tickeasy-prod-515715
$pgHost = tofu output -raw postgres_host
kubectl run pg-check --rm -i --restart=Never --image=postgres:17-alpine --env="PGPASSWORD=$env:PGPASSWORD" -- psql "host=$pgHost dbname=booking user=booking sslmode=require" -c "select version();"
Remove-Item Env:PGPASSWORD
```

Kết quả đúng: in ra dòng `PostgreSQL 17...`, sau đó pod tự xóa.

## Kiểm tra Redis

```powershell
$redisAuth = gcloud secrets versions access latest --secret=redis-auth --project=tickeasy-prod-515715
$redisHost = tofu output -raw redis_host
kubectl run redis-check --rm -i --restart=Never --image=redis:7-alpine --env="REDISCLI_AUTH=$redisAuth" -- redis-cli -h $redisHost ping
```

Kết quả đúng: `PONG`.

## Kiểm tra object storage

Dùng AWS CLI với HMAC key, endpoint `https://storage.googleapis.com`. AWS CLI v2 bản mới mặc định gửi checksum kiểu `aws-chunked`, GCS không nhận kiểu này và báo `SignatureDoesNotMatch`. Hai biến `*_CHECKSUM_*` bên dưới tắt checksum mặc định.

```powershell
$env:AWS_REQUEST_CHECKSUM_CALCULATION = "when_required"
$env:AWS_RESPONSE_CHECKSUM_VALIDATION = "when_required"
$env:AWS_ACCESS_KEY_ID = gcloud secrets versions access latest --secret=storage-hmac-access-key --project=tickeasy-prod-515715
$env:AWS_SECRET_ACCESS_KEY = gcloud secrets versions access latest --secret=storage-hmac-secret-key --project=tickeasy-prod-515715
"hello" | Out-File probe.txt
aws s3 cp probe.txt s3://tickeasy-prod-515715-catalog-assets/probe.txt --endpoint-url https://storage.googleapis.com --region auto
curl https://storage.googleapis.com/tickeasy-prod-515715-catalog-assets/probe.txt
aws s3 rm s3://tickeasy-prod-515715-catalog-assets/probe.txt --endpoint-url https://storage.googleapis.com --region auto
Remove-Item probe.txt, Env:AWS_ACCESS_KEY_ID, Env:AWS_SECRET_ACCESS_KEY, Env:AWS_REQUEST_CHECKSUM_CALCULATION, Env:AWS_RESPONSE_CHECKSUM_VALIDATION
```

Kết quả đúng: upload thành công và `curl` đọc được file mà không cần đăng nhập. Với bucket `backups`, `curl` phải bị từ chối (`AccessDenied`).

## VM

Mỗi VM chạy một Docker Compose project tên `tickeasy` tại `/opt/tickeasy`. Các file của project (biến `files` của module: file compose, cấu hình mount vào container) được gửi dưới dạng JSON trong metadata, tổng dung lượng phải nhỏ hơn 256 KB. Ký tự xuống dòng được chuẩn hóa về LF, nên checkout trên Windows hay Linux đều cho cùng một metadata. Startup script ([startup.sh.tftpl](../../modules/gcp/vm/startup.sh.tftpl)) chạy mỗi lần boot:
1. Cài Docker (và Tailscale với VM `signoz`) nếu chưa có, join tailnet nếu chưa join; VM có ổ dữ liệu thì format lần đầu và mount vào `/mnt/data`.
2. Ghi các file của project từ metadata, ghi `.env` từ metadata cộng với secret đọc từ Secret Manager.
3. Chạy `docker compose up -d`.

Sửa file compose hoặc biến môi trường thì `tofu apply` cập nhật metadata, nhưng VM không tự chạy lại script. Áp dụng bằng cách SSH vào VM rồi chạy `sudo google_metadata_script_runner startup`, hoặc khởi động lại VM.

Truy cập: `tailscale ssh ubuntu@tickeasy-prod-signoz`; VM `data` và `mongo` qua IAP: `gcloud compute ssh tickeasy-data --zone asia-southeast1-b --tunnel-through-iap --project tickeasy-prod-515715` (OS Login, cần `roles/compute.osAdminLogin` và `roles/iap.tunnelResourceAccessor`; owner project đã có). Log của startup script xem bằng `sudo journalctl -u google-startup-scripts`.

## Kiểm tra VM data

Từ một pod trong cụm:

```powershell
$dataIp = tofu output -raw vm_data_ip
$esPass = gcloud secrets versions access latest --secret=data-elastic-password --project=tickeasy-prod-515715
kubectl run kafka-check --rm -i --restart=Never --image=apache/kafka:3.9.1 -- /opt/kafka/bin/kafka-topics.sh --bootstrap-server "${dataIp}:9094" --create --topic probe --partitions 1
kubectl run es-check --rm -i --restart=Never --image=curlimages/curl -- curl -s -u "elastic:$esPass" "http://${dataIp}:9200/_cluster/health"
```

Kết quả đúng: tạo được topic `probe` (xóa lại bằng `--delete --topic probe`), và Elasticsearch trả `"status":"green"` hoặc `"yellow"`.

## Kiểm tra SigNoz

1. Mở `http://tickeasy-prod-signoz:8080` (cần bật Tailscale). Chỉ khi ổ dữ liệu còn trống mới phải tạo tài khoản admin.
2. Gửi thử một trace từ pod:

```powershell
$signozIp = tofu output -raw vm_signoz_ip
kubectl run otlp-check --rm -i --restart=Never --image=curlimages/curl -- curl -s -o /dev/null -w "%{http_code}" -X POST "http://${signozIp}:4318/v1/traces" -H "Content-Type: application/json" -d '{"resourceSpans":[]}'
```

Kết quả đúng: `200`.

## Kiểm tra MongoDB

Từ một pod trong cụm:

```powershell
$mongoUri = gcloud secrets versions access latest --secret=mongodb-catalog-uri --project=tickeasy-prod-515715
kubectl run mongo-check --rm -i --restart=Never --image=mongo:8.0 --env="URI=$mongoUri" -- bash -c 'mongosh "$URI" --quiet --eval "db.probe.insertOne({ok: 1}); printjson(db.probe.countDocuments()); db.probe.drop()"'
```

Kết quả đúng: in ra số `1`. Trên chính VM (`gcloud compute ssh tickeasy-mongo --zone asia-southeast1-b --tunnel-through-iap`), `sudo docker logs tickeasy-mongo-init-1` phải kết thúc bằng `MongoDB rs0 is PRIMARY at <IP>:27017`.

## Kiểm tra Cloudflare

Trước giai đoạn 3 chưa có load balancer, nên origin chưa trả lời:

```powershell
Resolve-DnsName api.tickeasy.io.vn            # IP của Cloudflare, không phải IP load balancer
curl.exe -s -o NUL -w "%{http_code}" https://api.tickeasy.io.vn/                                   # 521/522: Cloudflare không tới được origin
curl.exe -s -o NUL -w "%{http_code}" https://api.tickeasy.io.vn/api/v1/internal/dev/event-approvals  # 403: rule WAF chặn
```

Sau giai đoạn 3, `curl https://api.tickeasy.io.vn/actuator/health` phải tới được Gateway.

## Cập nhật dải IP Cloudflare

Danh sách nằm ở biến `cloudflare_ipv4_cidrs` của module `network`. Khi Cloudflare thông báo thay đổi, so lại với https://www.cloudflare.com/ips-v4.
