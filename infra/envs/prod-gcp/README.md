# Production GCP

Stack production trên GCP. Thiết kế: [ADR-0004](../../../docs/06-adr/0004-production-deployment.md), kế hoạch: [gcp-production-plan.md](../../../docs/05-deployment/gcp-production-plan.md) giai đoạn 2. State nằm ở bucket `tickeasy-prod-515715-tfstate`, prefix `prod-gcp`.

Tới giai đoạn 5, stack chạy tay từ máy cá nhân. Sau đó chạy qua workflow `infra.yml`.

## Thành phần

| Module | Tạo ra |
|---|---|
| [`network`](../../modules/gcp/network) | VPC `tickeasy`, subnet private, Cloud NAT có IP tĩnh, dải IP private cho Cloud SQL và Memorystore, firewall cho load balancer |
| [`cluster`](../../modules/gcp/cluster) | GKE Standard zonal `tickeasy`, node pool `base` (`e2-standard-2` × 2), node pool `burst` (Spot `e2-standard-4`, mặc định 0 node, taint `tickeasy.io/burst`), service account `tickeasy-gke-nodes` |
| [`postgres`](../../modules/gcp/postgres) | Cloud SQL PostgreSQL 17 `tickeasy-pg-<hex>` (2 vCPU / 4 GB, `max_connections` 200), chỉ IP private, bắt buộc TLS, backup hằng ngày + PITR 7 ngày, bản backup cuối giữ 30 ngày khi xóa instance. Mỗi service một database và một user cùng tên; mật khẩu ở Secret Manager `postgres-<service>-password` |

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
tofu plan -out=prod.tfplan
tofu apply prod.tfplan
```

## Kiểm tra network

Tạo một VM tạm không có IP public. Startup script của VM gọi một dịch vụ trả về IP nguồn rồi ghi vào serial log:

```powershell
gcloud compute instances create nat-check --zone=asia-southeast1-a --machine-type=e2-micro --subnet=tickeasy-private --no-address --metadata=startup-script='curl -s https://checkip.amazonaws.com > /dev/ttyS0'
gcloud compute instances get-serial-port-output nat-check --zone=asia-southeast1-a | Select-String '^\d+\.\d+\.\d+\.\d+$'
tofu output nat_ip
gcloud compute instances delete nat-check --zone=asia-southeast1-a --quiet
```

Kết quả đạt khi hai IP trùng nhau. Nhớ xóa VM sau khi thử.

## Kết nối cụm

Cần cài plugin xác thực một lần: `gcloud components install gke-gcloud-auth-plugin`. Sau đó:

```powershell
gcloud container clusters get-credentials tickeasy --location asia-southeast1-a --project tickeasy-prod-515715 --dns-endpoint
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

## Cập nhật dải IP Cloudflare

Danh sách nằm ở biến `cloudflare_ipv4_cidrs` của module `network`. Khi Cloudflare thông báo thay đổi, so lại với https://www.cloudflare.com/ips-v4.
