# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: identity/seed-test-data.sql rồi analytics/seed-test-data.sql (README.md mục 1).
@baseUrl = http://localhost:8080
@password = P@ssw0rd
@managerToken = {{loginManager.response.body.data.accessToken}}
@eventManagerToken = {{loginEventManager.response.body.data.accessToken}}

### Đăng nhập: Quản lý tổ chức A
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginManager
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "rep@tickeasy.test",
  "password": "{{password}}"
}

### Đăng nhập: Nhân viên quản lý sự kiện tổ chức A
# @name loginEventManager
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "event-manager@tickeasy.test",
  "password": "{{password}}"
}

# Cần MinIO bật (MINIO_ENABLED=true) và file chứng từ mẫu: tạo bằng
#   printf '%%PDF-1.4\n%%test\n' > docs/09-apis/requests/analytics/proof.pdf
# File proof.pdf không commit. Đường dẫn < ./proof.pdf tính từ thư mục file này.

### Gửi chuyển khoản cho công nợ có lần trước bị từ chối
# Mong đợi 201: data.status = PENDING_VERIFICATION, data.amount = 150000. Công nợ 601 vẫn UNPAID.
# Gửi lại đúng request: 409 ANALYTICS_DEBT_PAYMENT_PENDING.
POST {{baseUrl}}/api/v1/organizations/current/debts/00000000-0000-4000-8000-000000000601/payments
Authorization: Bearer {{managerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="amount"

150000
--TickeasyBoundary
Content-Disposition: form-data; name="bankTransRef"

TEST-DEBT-NEW-0001
--TickeasyBoundary
Content-Disposition: form-data; name="paidAt"

2026-11-16T03:00:00Z
--TickeasyBoundary
Content-Disposition: form-data; name="note"

Chuyển khoản bù phí cổng thanh toán
--TickeasyBoundary
Content-Disposition: form-data; name="proof"; filename="proof.pdf"
Content-Type: application/pdf

< ./proof.pdf
--TickeasyBoundary--

### Công nợ đang có lần gửi chờ xác minh
# Mong đợi 409 ANALYTICS_DEBT_PAYMENT_PENDING (604 có TEST-DEBT-PENDING).
POST {{baseUrl}}/api/v1/organizations/current/debts/00000000-0000-4000-8000-000000000604/payments
Authorization: Bearer {{managerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="amount"

90000
--TickeasyBoundary
Content-Disposition: form-data; name="bankTransRef"

TEST-DEBT-NEW-0002
--TickeasyBoundary
Content-Disposition: form-data; name="paidAt"

2026-11-16T03:00:00Z
--TickeasyBoundary
Content-Disposition: form-data; name="proof"; filename="proof.pdf"
Content-Type: application/pdf

< ./proof.pdf
--TickeasyBoundary--

### Công nợ đã trả
# Mong đợi 409 ANALYTICS_DEBT_ALREADY_PAID.
POST {{baseUrl}}/api/v1/organizations/current/debts/00000000-0000-4000-8000-000000000603/payments
Authorization: Bearer {{managerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="amount"

30000
--TickeasyBoundary
Content-Disposition: form-data; name="bankTransRef"

TEST-DEBT-NEW-0003
--TickeasyBoundary
Content-Disposition: form-data; name="paidAt"

2026-11-16T03:00:00Z
--TickeasyBoundary
Content-Disposition: form-data; name="proof"; filename="proof.pdf"
Content-Type: application/pdf

< ./proof.pdf
--TickeasyBoundary--

### Trả một phần
# Chạy lại seed trước. Mong đợi 409 ANALYTICS_DEBT_PAYMENT_AMOUNT_MISMATCH.
POST {{baseUrl}}/api/v1/organizations/current/debts/00000000-0000-4000-8000-000000000601/payments
Authorization: Bearer {{managerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="amount"

100000
--TickeasyBoundary
Content-Disposition: form-data; name="bankTransRef"

TEST-DEBT-NEW-0004
--TickeasyBoundary
Content-Disposition: form-data; name="paidAt"

2026-11-16T03:00:00Z
--TickeasyBoundary
Content-Disposition: form-data; name="proof"; filename="proof.pdf"
Content-Type: application/pdf

< ./proof.pdf
--TickeasyBoundary--

### Mã giao dịch đã dùng
# Chạy lại seed trước. Mong đợi 409 ANALYTICS_DEBT_PAYMENT_BANK_TRANS_REF_TAKEN.
POST {{baseUrl}}/api/v1/organizations/current/debts/00000000-0000-4000-8000-000000000601/payments
Authorization: Bearer {{managerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="amount"

150000
--TickeasyBoundary
Content-Disposition: form-data; name="bankTransRef"

TEST-DEBT-VERIFIED
--TickeasyBoundary
Content-Disposition: form-data; name="paidAt"

2026-11-16T03:00:00Z
--TickeasyBoundary
Content-Disposition: form-data; name="proof"; filename="proof.pdf"
Content-Type: application/pdf

< ./proof.pdf
--TickeasyBoundary--

### Thiếu file chứng từ
# Mong đợi 400 ERR_REQUEST_PART_REQUIRED.
POST {{baseUrl}}/api/v1/organizations/current/debts/00000000-0000-4000-8000-000000000601/payments
Authorization: Bearer {{managerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="amount"

150000
--TickeasyBoundary
Content-Disposition: form-data; name="bankTransRef"

TEST-DEBT-NEW-0005
--TickeasyBoundary
Content-Disposition: form-data; name="paidAt"

2026-11-16T03:00:00Z
--TickeasyBoundary--

### Chứng từ không phải PNG, JPEG hoặc PDF
# Nội dung không khớp chữ ký PDF. Mong đợi 400 ANALYTICS_DEBT_PAYMENT_PROOF_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/debts/00000000-0000-4000-8000-000000000601/payments
Authorization: Bearer {{managerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="amount"

150000
--TickeasyBoundary
Content-Disposition: form-data; name="bankTransRef"

TEST-DEBT-NEW-0006
--TickeasyBoundary
Content-Disposition: form-data; name="paidAt"

2026-11-16T03:00:00Z
--TickeasyBoundary
Content-Disposition: form-data; name="proof"; filename="proof.pdf"
Content-Type: application/pdf

plain text, not a pdf
--TickeasyBoundary--

### Thiếu amount, bankTransRef rỗng, paidAt ở tương lai
# Mong đợi 400 với lỗi đầu tiên theo tên field: ANALYTICS_DEBT_PAYMENT_AMOUNT_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/debts/00000000-0000-4000-8000-000000000601/payments
Authorization: Bearer {{managerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="bankTransRef"

  
--TickeasyBoundary
Content-Disposition: form-data; name="paidAt"

2099-01-01T00:00:00Z
--TickeasyBoundary
Content-Disposition: form-data; name="proof"; filename="proof.pdf"
Content-Type: application/pdf

< ./proof.pdf
--TickeasyBoundary--

### paidAt sai định dạng
# Mong đợi 400 ERR_REQUEST_PARAMETER_TYPE_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/debts/00000000-0000-4000-8000-000000000601/payments
Authorization: Bearer {{managerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="amount"

150000
--TickeasyBoundary
Content-Disposition: form-data; name="bankTransRef"

TEST-DEBT-NEW-0007
--TickeasyBoundary
Content-Disposition: form-data; name="paidAt"

16/11/2026
--TickeasyBoundary
Content-Disposition: form-data; name="proof"; filename="proof.pdf"
Content-Type: application/pdf

< ./proof.pdf
--TickeasyBoundary--

### Công nợ của tổ chức khác
# Mong đợi 404 ANALYTICS_DEBT_NOT_FOUND.
POST {{baseUrl}}/api/v1/organizations/current/debts/00000000-0000-4000-8000-000000000602/payments
Authorization: Bearer {{managerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="amount"

50000
--TickeasyBoundary
Content-Disposition: form-data; name="bankTransRef"

TEST-DEBT-NEW-0008
--TickeasyBoundary
Content-Disposition: form-data; name="paidAt"

2026-11-16T03:00:00Z
--TickeasyBoundary
Content-Disposition: form-data; name="proof"; filename="proof.pdf"
Content-Type: application/pdf

< ./proof.pdf
--TickeasyBoundary--

### Gửi JSON thay vì multipart
# Mong đợi 415 ERR_UNSUPPORTED_MEDIA_TYPE.
POST {{baseUrl}}/api/v1/organizations/current/debts/00000000-0000-4000-8000-000000000601/payments
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{"amount": 150000}

### Nhân viên quản lý sự kiện
# Mong đợi 403 ERR_FORBIDDEN.
POST {{baseUrl}}/api/v1/organizations/current/debts/00000000-0000-4000-8000-000000000601/payments
Authorization: Bearer {{eventManagerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="amount"

150000
--TickeasyBoundary--
