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


### Settlement đã chi một phần
# Mong đợi 200: status = PARTIALLY_PAID, orgNetAmount = 9200000, paidAmount = 5000000,
# remainingPayoutAmount = 4200000, payouts có TEST-PAYOUT-0001 (không có số tài khoản), debt = null.
GET {{baseUrl}}/api/v1/organizations/current/settlements/00000000-0000-4000-8000-000000000501
Authorization: Bearer {{managerToken}}

### Settlement đang tạm giữ
# Mong đợi 200: status = ON_HOLD, activeHolds có một REFUND_REQUEST, referenceId ...0d01.
GET {{baseUrl}}/api/v1/organizations/current/settlements/00000000-0000-4000-8000-000000000502
Authorization: Bearer {{managerToken}}

### Settlement có công nợ
# Mong đợi 200: orgNetAmount = 0, debtAmount = 150000, debt.id ...0601, debt.status = UNPAID,
# debt.paidAmount = 0, debt.remainingAmount = 150000.
GET {{baseUrl}}/api/v1/organizations/current/settlements/00000000-0000-4000-8000-000000000503
Authorization: Bearer {{managerToken}}

### Settlement của tổ chức khác
# Mong đợi 404 ANALYTICS_SETTLEMENT_NOT_FOUND, không lộ settlement tồn tại.
GET {{baseUrl}}/api/v1/organizations/current/settlements/00000000-0000-4000-8000-000000000504
Authorization: Bearer {{managerToken}}

### Không tồn tại
# Mong đợi 404 ANALYTICS_SETTLEMENT_NOT_FOUND.
GET {{baseUrl}}/api/v1/organizations/current/settlements/00000000-0000-4000-8000-000000000599
Authorization: Bearer {{managerToken}}

### settlementId sai định dạng
# Mong đợi 400 ANALYTICS_SETTLEMENT_ID_INVALID.
GET {{baseUrl}}/api/v1/organizations/current/settlements/not-a-uuid
Authorization: Bearer {{managerToken}}

### Nhân viên quản lý sự kiện
# Mong đợi 403 ERR_FORBIDDEN.
GET {{baseUrl}}/api/v1/organizations/current/settlements/00000000-0000-4000-8000-000000000501
Authorization: Bearer {{eventManagerToken}}
