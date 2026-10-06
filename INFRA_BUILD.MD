# Kế hoạch dựng hạ tầng dev

Hạ tầng gồm: Kafka, PostgreSQL, Redis, MinIO, MongoDB, Elasticsearch, Kibana, Prometheus, Grafana.

Mô hình: Terraform/OpenTofu tạo VM, cloud-init cài Docker và Tailscale, Docker Compose chạy các container. Truy cập qua Tailscale, không mở port public. Mọi thao tác qua một lệnh `task`.

## Quyết định đã chốt

- Cloud làm trước: **AWS**. AWS CLI profile cho Terraform: `tickeasy-terraform` (user IAM `terraform-tickeasy`, chỉ có quyền `ec2:*` trong một region).
- Cấu hình VM: `t3.xlarge` (4 vCPU, 16 GB RAM), ổ data EBS gp3 100 GB, region `ap-southeast-1` (Singapore). Region phải khớp với `aws:RequestedRegion` trong policy IAM của `terraform-tickeasy`.
- MinIO: image chính thức đã bị gỡ khỏi Docker Hub (10/2025), dùng fork cộng đồng `pgsty/minio` qua biến `MINIO_IMAGE`.
- Truy cập: Tailscale gói Personal (miễn phí, tối đa 6 user). Không dùng Elastic IP, không cần domain.
- VM dùng auth key **không ephemeral**, gắn tag, để không tốn quỹ 1.000 phút ephemeral/tháng.
- Terraform state để **local** (chỉ một người vận hành). Không dùng bucket state.
- Không backup dữ liệu. Chuyển cloud AWS ↔ GCP chỉ là kịch bản, chưa chuẩn bị.

## Giai đoạn 0: Chuẩn bị

- [x] 1. Chọn cloud (AWS), tạo tài khoản, bật billing.
- [x] 2. Đặt budget alert.
- [x] 3. Tạo IAM user/service account riêng cho Terraform, quyền tối thiểu.
- [x] 4. Tạo tailnet Tailscale, mời 2 thành viên.
- [x] 5. Tạo Tailscale API key / OAuth client cho Terraform.
- [x] 6. Cài công cụ trên Windows: OpenTofu, go-task, Docker Desktop, Tailscale, AWS CLI hoặc gcloud, Git.
- [x] 7. Chốt cấu hình máy (16 GB RAM, 4 vCPU) và region.

## Giai đoạn 1: Compose chạy local

- [x] 8. Tạo cấu trúc thư mục `infra/` và `.gitignore` (chặn `*.tfstate*`, `.terraform/`, `.env`).
- [x] 9. Viết `compose.yaml` cho 10 dịch vụ (9 dịch vụ ban đầu cộng Logstash).
- [x] 10. Thêm healthcheck, `depends_on`, `restart: unless-stopped`, `mem_limit`, heap size.
- [x] 11. Viết `.env.example` và config Prometheus/Grafana.
- [x] 12. Cấu hình Kafka `advertised.listeners` (listener trong Docker và listener ngoài).
- [x] 13. Chạy thử toàn bộ trên local.
- [x] 14. Viết script khởi tạo: topic Kafka, bucket MinIO, migration DB.

## Giai đoạn 2: Hạ tầng cloud (IaC)

- [x] 15. Viết Terraform (`infra/terraform/`): VM, ổ data EBS gắn kèm VM, security group không có inbound.
- [x] 16. Dùng Tailscale Terraform provider tạo auth key không ephemeral, gắn tag.
- [x] 17. Viết cloud-init: cài Docker (data-root trên ổ data), mount ổ data, join Tailscale. File compose được đẩy lên bằng `task deploy` (giai đoạn 3), nên VM không cần credential git.
- [x] 18. Secrets: Terraform sinh mật khẩu ngẫu nhiên cho từng dịch vụ và cloud-init ghi vào `.env` trên VM (không dùng SOPS/Secret Manager).
- [x] 19. Cấu hình ACL Tailscale: bật SSH cho tag `tag:dev-server` (làm tay trong admin console).
- [x] 20. `tofu apply` thử, kiểm tra truy cập qua tên MagicDNS.
- ~~21. Bật HTTPS cho web UI bằng `tailscale serve`~~ Bỏ qua: traffic trong tailnet đã được WireGuard mã hóa.

## Giai đoạn 3: Một lệnh cho mọi thứ

- [ ] 22. Viết `Taskfile.yml`: `up`, `deploy` (đẩy compose lên VM rồi `docker compose up -d`), `stop`, `start`, `destroy`, `status`, `ssh`, `logs`, `local:up`, `local:down`.
- [ ] 23. `up` tự copy file state sang chỗ đồng bộ (OneDrive), `destroy` hỏi xác nhận.
- [ ] 23b. Viết script dọn thiết bị Tailscale: provider không có resource xóa thiết bị, nên `destroy` phải gọi Tailscale API để xóa node cũ, tránh tên `tickeasy-dev-1`.
- [ ] 24. Kiểm tra vòng đời `up` → `stop` → `start` → `destroy`, xác nhận không còn resource sót (kể cả thiết bị trong Tailscale).

## Giai đoạn 4: Hoàn tất

- [ ] 25. Cho 2 thành viên cài Tailscale, kiểm tra họ kết nối được từng dịch vụ.
- [ ] 26. Viết tài liệu hướng dẫn cho team.
- [ ] 27. Cập nhật [AGENTS.md](AGENTS.md) (cây thư mục, lệnh thực tế).
- [ ] 28. Rà soát cuối: không mở port public, không secrets trong git, budget alert đã bật.
