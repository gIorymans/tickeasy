# Kế hoạch dựng hạ tầng dev

Hạ tầng gồm: Kafka, PostgreSQL, Redis, MinIO, MongoDB, Elasticsearch, Logstash, Kibana, Prometheus, Grafana.

Mô hình: OpenTofu tạo VM, cloud-init cài Docker và Tailscale, Docker Compose chạy các container. Truy cập qua Tailscale, không mở port public. Mọi thao tác qua một lệnh `task`.

## Quyết định đã chốt

- Cloud: **AWS**, profile CLI `tickeasy-terraform` (user IAM `terraform-tickeasy`, chỉ có quyền `ec2:*` trong một region).
- VM: `t3.xlarge` (4 vCPU, 16 GB RAM), ổ data EBS gp3 100 GB, region `ap-southeast-1`. Region phải khớp `aws:RequestedRegion` trong policy IAM.
- Truy cập: Tailscale gói Personal (miễn phí, tối đa 6 user). Không dùng Elastic IP, không cần domain.
- VM dùng auth key **không ephemeral**, gắn tag, để không tốn quỹ 1.000 phút ephemeral/tháng.
- Terraform state để local (chỉ một người vận hành).
- MinIO: image chính thức đã bị gỡ khỏi Docker Hub (10/2025), dùng fork `pgsty/minio` qua biến `MINIO_IMAGE`.

## Giai đoạn 0: Chuẩn bị

- [x] 1. Chọn cloud, tạo tài khoản, bật billing.
- [x] 2. Đặt budget alert.
- [x] 3. Tạo IAM user riêng cho Terraform, quyền tối thiểu.
- [x] 4. Tạo tailnet Tailscale, mời 2 thành viên.
- [x] 5. Tạo OAuth client Tailscale cho Terraform.
- [x] 6. Cài công cụ: OpenTofu, go-task, Docker Desktop, Tailscale, AWS CLI, Git.
- [x] 7. Chốt cấu hình VM và region.

## Giai đoạn 1: Compose chạy local

- [x] 8. Tạo cấu trúc `infra/` và `.gitignore`.
- [x] 9. Viết `compose.yaml` cho 10 dịch vụ.
- [x] 10. Thêm healthcheck, `depends_on`, `restart`, `mem_limit`, heap size.
- [x] 11. Viết `.env.example` và config Prometheus, Grafana, Logstash.
- [x] 12. Cấu hình Kafka `advertised.listeners` (trong Docker và bên ngoài).
- [x] 13. Chạy thử toàn bộ trên local.
- [x] 14. Viết script khởi tạo topic Kafka, bucket MinIO, database Postgres.

## Giai đoạn 2: Hạ tầng cloud (IaC)

- [x] 15. Viết Terraform (`infra/terraform/`): VM, ổ data, security group không có inbound.
- [x] 16. Tạo auth key Tailscale (không ephemeral, gắn tag) bằng Terraform.
- [x] 17. Viết cloud-init: cài Docker (data-root trên ổ data), mount ổ data, join Tailscale. Compose được đẩy lên bằng `task deploy`, nên VM không cần credential git.
- [x] 18. Terraform sinh mật khẩu ngẫu nhiên cho từng dịch vụ, cloud-init ghi vào `.env` trên VM.
- [x] 19. Bật Tailscale SSH cho `tag:dev-server` trong ACL (làm tay trong admin console).
- [x] 20. `tofu apply` thử, kiểm tra truy cập qua tên MagicDNS.

## Giai đoạn 3: Một lệnh cho mọi thứ

- [x] 21. Viết `Taskfile.yml`: `up`, `deploy`, `stop`, `start`, `destroy`, `status`, `ssh`, `logs`, `secrets`, `local:up`, `local:down`.
- [x] 22. `destroy` hỏi xác nhận (`task destroy -- -Yes` để bỏ qua) và gọi Tailscale API xóa node cũ, vì provider không có resource xóa thiết bị.
- [x] 23. Kiểm tra vòng đời `up` → `stop` → `start` → `destroy`, không còn resource sót (kể cả node Tailscale).

## Giai đoạn 4: Hoàn tất

- [ ] 24. Cho 2 thành viên cài Tailscale, kiểm tra họ kết nối được từng dịch vụ.
- [ ] 25. Viết tài liệu hướng dẫn cho team.
- [ ] 26. Cập nhật [AGENTS.md](AGENTS.md) (cây thư mục, lệnh thực tế).
- [ ] 27. Rà soát cuối: không mở port public, không secrets trong git, budget alert đã bật.
