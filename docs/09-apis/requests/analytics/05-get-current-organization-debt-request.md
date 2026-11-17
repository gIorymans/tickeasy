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


### Công nợ có lần gửi bị từ chối
# Mong đợi 200: status = UNPAID, remainingAmount = 150000, payments có TEST-DEBT-REJECTED
# với status = REJECTED và rejectedReason.
GET {{baseUrl}}/api/v1/organizations/current/debts/00000000-0000-4000-8000-000000000601
Authorization: Bearer {{managerToken}}

### Công nợ đã trả
# Mong đợi 200: status = PAID, paidAmount = 30000, remainingAmount = 0, settledAt có giá trị.
GET {{baseUrl}}/api/v1/organizations/current/debts/00000000-0000-4000-8000-000000000603
Authorization: Bearer {{managerToken}}

### Công nợ của tổ chức khác
# Mong đợi 404 ANALYTICS_DEBT_NOT_FOUND.
GET {{baseUrl}}/api/v1/organizations/current/debts/00000000-0000-4000-8000-000000000602
Authorization: Bearer {{managerToken}}

### debtId sai định dạng
# Mong đợi 400 ANALYTICS_DEBT_ID_INVALID.
GET {{baseUrl}}/api/v1/organizations/current/debts/xyz
Authorization: Bearer {{managerToken}}

### Nhân viên quản lý sự kiện
# Mong đợi 403 ERR_FORBIDDEN.
GET {{baseUrl}}/api/v1/organizations/current/debts/00000000-0000-4000-8000-000000000601
Authorization: Bearer {{eventManagerToken}}
