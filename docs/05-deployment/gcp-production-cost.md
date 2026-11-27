# Chi phí production trên GCP

> Ước tính theo [kế hoạch triển khai](gcp-production-plan.md) và cấu hình trong `infra/envs/prod-gcp`, region `asia-southeast1`. Giá tham khảo bảng giá công khai tháng 11/2026, chưa có thuế; một tháng tính 730 giờ. Kiểm lại bằng Google Cloud Pricing Calculator trước khi bật profile.

| Khoản chi | Cấu hình | Ước tính (USD) |
|---|---|---|
| **Profile `small`** (demo, vận hành thường ngày) | | |
| GKE: node pool `base` | `e2-standard-2` × 2, ổ `pd-balanced` 40 GB mỗi node | ~0,18/giờ (~130/tháng) |
| GKE: phí quản lý cụm | 1 cụm zonal, free tier của GKE chi trả | 0 |
| Cloud SQL PostgreSQL 17 | Enterprise, zonal, 2 vCPU / 4 GB, SSD 20 GB, backup hằng ngày giữ 7 ngày | ~0,14/giờ (~105/tháng) |
| Memorystore for Redis | Standard HA 1 GB | ~0,08/giờ (~60/tháng) |
| VM `data` | `e2-standard-2`, ổ 40 GB | ~0,09/giờ (~65/tháng) |
| VM `signoz` | `e2-highmem-2`, ổ 100 GB | ~0,13/giờ (~95/tháng) |
| Load balancer, IP tĩnh | 1 forwarding rule, IP tĩnh cho load balancer và Cloud NAT | ~0,04/giờ (~30/tháng) |
| Cloud NAT | Phí gateway theo số VM, cộng 0,045/GB dữ liệu đi qua | ~0,01/giờ + dữ liệu |
| VM `mongo` | `e2-medium` (2 vCPU dùng chung / 4 GB), ổ boot `pd-standard` 20 GB | ~0,05/giờ (~35/tháng) |
| **Tổng profile `small`** | Bật 24/7 cả tháng | **~0,72/giờ (~525/tháng)** |
| **Profile `peak`** (đo tải, đợt mở bán lớn): phần cộng thêm so với `small` | | |
| GKE: node pool `burst` | `e2-standard-4` Spot, 0–4 node, tính theo node đang chạy | 0–0,32/giờ |
| Cloud SQL | Nâng lên 4 vCPU / 16 GB | +~0,20/giờ |
| Memorystore for Redis | Nâng lên Standard 5 GB | +~0,17/giờ |
| VM `data` | Nâng lên 4 vCPU / 16 GB | +~0,08/giờ |
| VM `k6` | `e2-highcpu-4`, chỉ có ở `peak` | ~0,12/giờ |
| VM `mongo` | Nâng lên `e2-standard-2` | +~0,05/giờ |
| **Tổng profile `peak`** | Burst chạy đủ 4 node | **~1,65/giờ** |
| **Profile `off`** (ngoài các đợt demo, đo tải): chỉ còn phí lưu trữ | | |
| Cloud SQL (đang dừng) | Chỉ tính ổ SSD 20 GB và bản backup | ~5/tháng |
| IP tĩnh | IP load balancer và IP Cloud NAT giữ lại cùng VPC, không gắn vào máy nào | ~15/tháng |
| Cloud Storage | Bucket ảnh, bucket sao lưu (giữ 30 ngày), bucket state OpenTofu | < 1/tháng |
| Artifact Registry | Giữ 20 image mỗi thành phần, 0,5 GB đầu miễn phí | ~1–4/tháng |
| Secret Manager | 6 secret version đầu miễn phí, sau đó 0,06 mỗi version mỗi tháng | ~1/tháng |
| Ổ dữ liệu MongoDB | `pd-balanced` 20 GB giữ ở mọi profile, snapshot hằng ngày giữ 7 ngày | ~3/tháng |
| **Tổng profile `off`** | | **~25–30/tháng** |
| **Khoản phát sinh theo mức dùng** | | |
| Dữ liệu ra Internet | Phần Cloudflare không cache được, khoảng 0,1/GB | Theo lưu lượng |
| Cloud Logging | 50 GB đầu mỗi tháng miễn phí | Thường 0 |
| SMS, email thông báo | Theo nhà cung cấp Mail/SMS | Theo số tin gửi |
| Tên miền `tickeasy.io.vn` | Gia hạn hằng năm tại PA Vietnam | Theo hóa đơn nhà đăng ký |
| **Khoản miễn phí** | | |
| Cloudflare | Gói Free: DNS, CDN, WAF cơ bản | 0 |
| Tailscale | Gói Personal | 0 |
| GitHub Actions | Theo hạn mức miễn phí của repo | 0 |
| Workload Identity Federation | Không tính phí | 0 |
| Cổng thanh toán sandbox | ZaloPay / VNPAY sandbox | 0 |
| **Credit Free Trial** | 300 USD, hết hạn 2027-02-03, giới hạn 8 vCPU chạy cùng lúc | Đủ khoảng 390 giờ profile `small`; `peak` cần nâng lên tài khoản trả phí |
