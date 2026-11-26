# Đóng gói và triển khai ứng dụng

> Giai đoạn 3 của [kế hoạch triển khai GCP](../docs/05-deployment/gcp-production-plan.md), theo [ADR-0004](../docs/06-adr/0004-production-deployment.md). Hạ tầng nằm ở [infra/envs/prod-gcp](../infra/envs/prod-gcp).

| Đường dẫn | Nội dung |
|---|---|
| [helm/tickeasy](helm/tickeasy) | Chart chung cho 9 thành phần: Deployment, Service, HPA, PodDisruptionBudget, ExternalSecret, Ingress |
| [helm/addons](helm/addons) | Giá trị cho External Secrets Operator và Traefik |
| [helm/deploy.sh](helm/deploy.sh) | Cài hoặc nâng cấp add-on rồi chart, đọc mọi địa chỉ từ output OpenTofu |
| [cloudbuild.yaml](cloudbuild.yaml) | Build 8 image Spring Boot từ máy cá nhân bằng Cloud Build |
| [cloudbuild-web.yaml](cloudbuild-web.yaml) | Build image Web App, chạy khi API đã trả lời trên tên miền thật |

## Cách chart nhận cấu hình

Thứ tự file values, file sau ghi đè file trước:

1. `values.yaml`: mặc định của mọi cloud và profile (biến môi trường, probe, tài nguyên).
2. `values-<cloud>.yaml`: registry và kho bí mật (`values-gcp.yaml`).
3. `values-<profile>.yaml`: bản sao, HPA, tài nguyên, tỷ lệ lấy mẫu trace (`small`, `peak`).
4. `infra-values.yaml`: địa chỉ PostgreSQL, Redis, Kafka, Elasticsearch, SigNoz, bucket, tên miền. Sinh bằng `tofu output -raw helm_values`, không commit.

Bí mật không đi qua Helm. Mỗi thành phần có một `ExternalSecret` ánh xạ biến môi trường sang tên secret trong Secret Manager (mục `secrets` của thành phần trong `values.yaml`). External Secrets Operator đọc Secret Manager bằng Workload Identity, qua service account `tickeasy-external-secrets`, và chỉ được đọc các secret có trong danh sách ở `infra/envs/prod-gcp/app.tf`. Thêm một secret mới thì sửa cả hai chỗ.

Mỗi service tự chạy Flyway cho database của mình khi khởi động. Migration lỗi thì pod không qua readiness.

## Build image

Mỗi image tag bằng commit SHA. Từ thư mục gốc repo:

```powershell
$tag = git rev-parse --short HEAD
gcloud builds submit --project tickeasy-prod-515715 --region asia-southeast1 `
  --config deploy/cloudbuild.yaml --substitutions "_TAG=$tag" `
  --gcs-source-staging-dir gs://tickeasy-prod-515715-build-source/source .
```

Image Web App build riêng bằng `deploy/cloudbuild-web.yaml` với cùng tham số. `next build` prerender trang chủ bằng dữ liệu đọc từ `https://api.<domain>` (danh mục, thành phố, sự kiện nổi bật), nên chỉ build được khi API Gateway và Catalog đã chạy trên production.

Build chạy bằng service account `tickeasy-builder` (chỉ có quyền đẩy image và ghi log). File upload được lọc bởi `.gcloudignore`. Các biến `NEXT_PUBLIC_*` của Web App được gắn vào lúc build, nên image `web` chỉ dùng được cho đúng tên miền đã build.

## Triển khai

Cần `helm`, `kubectl` đã trỏ vào cụm (lệnh ở output `cluster_credentials_command`), và `tofu` đọc được state của `infra/envs/prod-gcp`. Chạy bằng Git Bash từ thư mục gốc:

```bash
deploy/helm/deploy.sh gcp <tag>
```

Script cài lần lượt:

1. External Secrets Operator (namespace `external-secrets`).
2. Traefik (namespace `traefik`), Service `LoadBalancer` trên IP tĩnh `lb_ip`, tin header `X-Forwarded-*` từ dải IP Cloudflare.
3. Chart `tickeasy` (namespace `tickeasy`) với `--atomic --wait`: pod mới không qua readiness thì Helm tự quay về bản trước.

Profile `off` không có cụm nên script dừng ngay.

Lần cài đầu chưa có image Web App, nên cài backend trước rồi mới build và bật Web App:

```bash
deploy/helm/deploy.sh gcp <tag> --set components.web.enabled=false
# đợi api.<domain> trả lời, build image web bằng cloudbuild-web.yaml với cùng <tag>, rồi:
deploy/helm/deploy.sh gcp <tag>
```

## Kiểm tra

```bash
kubectl -n tickeasy get pods
kubectl -n tickeasy get externalsecrets
curl -s https://api.tickeasy.io.vn/actuator/health
```

Kết quả đúng: mọi pod `Running` và `READY 1/1`, mọi ExternalSecret `SecretSynced`, health trả `{"status":"UP"}`.
