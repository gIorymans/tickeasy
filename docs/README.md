# Tài liệu dự án Tickeasy

> Điểm vào của thư mục docs: bản đồ tài liệu và thứ tự đọc theo loại tác vụ, dành cho team và các coding agent (Claude Code, Codex).

---

## 1. Bản đồ tài liệu

| Thư mục | Nội dung | Trạng thái |
|---|---|---|
| `00-standard/` | Chuẩn phát triển phần mềm | Có |
| `01-requirement/` | Yêu cầu chức năng (FR01-FR38) và phi chức năng (NFR01-NFR07) | Có |
| `02-business/` | Quy tắc nghiệp vụ theo nhóm | Có |
| `03-architecture/` | Kiến trúc tổng thể và thiết kế luồng (sequence) | Đang viết |
| `04-testing/` | Nợ kỹ thuật của hạ tầng kiểm thử | Có |
| `05-deployment/` | Triển khai, runbook | Có |
| `06-adr/` | Quyết định kiến trúc (ADR) | Có |

**1.1. Tài liệu nghiệp vụ (`02-business/`)**

| File | Phạm vi |
|---|---|
| `account-authorization-business.md` | Tài khoản, đăng ký và duyệt BTC, nhân sự, phân quyền |
| `event-management-business.md` | Tạo và duyệt sự kiện, hạng vé, sơ đồ ghế, tạm dừng bán |
| `booking-reservation-business.md` | Vòng đời vé, giữ chỗ, chống xung đột ghế, thanh toán, ca biên |
| `discount-promotion-business.md` | Mã giảm giá, phân bổ kinh phí tài trợ, sử dụng mã đồng thời |
| `pricing-fee-business.md` | Phí nền tảng, phí cổng thanh toán, hoàn tiền, quyết toán |
| `checkin-business.md` | Soát vé, hiệu lực vé, đồng bộ offline, kết quả quét |

**1.2. Tài liệu kiến trúc (`03-architecture/`)**

| File | Phạm vi |
|---|---|
| `system-architecture.md` | Sơ đồ kiến trúc tổng thể |
| `flow-design-task.md` | Danh sách các flow cần thiết kế |
| `ticket-reservation-flow.md` | Flow giữ chỗ và đặt vé |

**1.3. Tài liệu kiểm thử (`04-testing/`)**

| File | Phạm vi |
|---|---|
| `technical-debt.md` | Nợ kỹ thuật của hạ tầng kiểm thử và cổng chất lượng, kèm cách tái hiện và hướng sửa |

---
