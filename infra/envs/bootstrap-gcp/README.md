# Bootstrap GCP (giai đoạn 1)

Stack chạy tay **một lần** từ máy cá nhân, tạo nền cho các stack production chạy từ GitHub Actions. Thiết kế: [ADR-0004](../../../docs/06-adr/0004-production-deployment.md), kế hoạch: [gcp-production-plan.md](../../../docs/05-deployment/gcp-production-plan.md).

| Tạo ra | Để làm gì |
|---|---|
| Các API của GCP | GKE, Cloud SQL, Memorystore, Secret Manager… dùng ở giai đoạn 2 |
| Bucket `tickeasy-prod-515715-tfstate` | Lưu state của mọi stack, có versioning |
| Artifact Registry `tickeasy` | Chứa image, giữ 20 bản gần nhất mỗi image |
| Service account `github-deployer` | Danh tính của pipeline |
| Workload Identity Federation | GitHub Actions của repo `gIorymans/tickeasy` đăng nhập GCP không cần file key |
| Miễn org policy `iam.disableServiceAccountKeyCreation` cho project này | Cho phép tạo đúng một HMAC key để Catalog gọi GCS qua S3 API (module `storage` của `prod-gcp`) |

## Cách chạy

Yêu cầu: đã làm giai đoạn 0 (`gcloud` đăng nhập, ADC hợp lệ), cài OpenTofu ≥ 1.8. Chạy trong PowerShell. Tài khoản chạy cần role **Organization Policy Administrator** (`roles/orgpolicy.policyAdmin`) ở cấp tổ chức để tạo policy miễn trừ; Org Administrator mặc định không có role này.

**1. Tạo bucket state** (chỉ lần đầu; OpenTofu cần bucket có sẵn để lưu state của chính nó, sau đó bước 3 nhận quản lý bucket này):

```powershell
gcloud storage buckets create gs://tickeasy-prod-515715-tfstate --project=tickeasy-prod-515715 --location=asia-southeast1 --uniform-bucket-level-access --public-access-prevention
```

**2. Khởi tạo:**

```powershell
cd infra/envs/bootstrap-gcp
tofu init
```

**3. Xem trước và áp dụng:**

```powershell
tofu plan
tofu apply
```

Plan đúng sẽ có dòng `1 to import` (bucket state) và 33 tài nguyên `to add`. Gõ `yes` để áp dụng. Lần đầu bật API có thể mất vài phút; nếu lỗi kiểu "API has not been used in project… or it is disabled", chờ 1–2 phút rồi chạy lại `tofu apply`.

**4. Đặt biến GitHub.** In giá trị:

```powershell
tofu output github_variables
```

Vào repo trên GitHub → **Settings** → **Secrets and variables** → **Actions** → tab **Variables** → **New repository variable**, thêm từng cặp tên/giá trị đã in: `GCP_PROJECT_ID`, `GCP_REGION`, `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT`, `GCP_REGISTRY`, `TF_STATE_BUCKET`. Đây là biến (variable), không phải secret.

**5. Kiểm tra từ GitHub.** Sau khi workflow `.github/workflows/gcp-auth-check.yml` đã nằm trên `main`: tab **Actions** → **GCP auth check** → **Run workflow**. Đạt khi cả ba bước xanh: đăng nhập, liệt kê bucket state, đẩy image `auth-check`.

## Lưu ý

- Không xóa stack này: bucket state có `prevent_destroy`, và pool Workload Identity đã xóa bị giữ tên 30 ngày.
- Service account `github-deployer` có quyền gán quyền IAM trong project; chỉ workflow của repo `gIorymans/tickeasy` được dùng nó. Đổi tên repo hoặc chuyển owner thì sửa biến `github_repository` rồi apply lại.
- File `.terraform.lock.hcl` được commit để mọi người dùng cùng phiên bản provider.
