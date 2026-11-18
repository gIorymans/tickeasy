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


### Bản kê theo thứ tự cố định
# Mong đợi 200: lines theo thứ tự TICKET_SALE (Thường, VIP theo tên hạng), ORGANIZER_FUNDED_DISCOUNT,
# PLATFORM_FEE, GATEWAY_PAYMENT_FEE; khoản trừ mang số âm.
# totals: settlementBalance = 9200000, orgNetAmount = 9200000, paidAmount = 5000000,
# remainingPayoutAmount = 4200000. payouts có một dòng.
GET {{baseUrl}}/api/v1/organizations/current/settlements/00000000-0000-4000-8000-000000000501/statement
Authorization: Bearer {{managerToken}}

### Bản kê có công nợ
# Mong đợi 200: lines rỗng (seed không có dòng), totals.settlementBalance = -150000,
# totals.debtAmount = 150000, debt.id ...0601.
GET {{baseUrl}}/api/v1/organizations/current/settlements/00000000-0000-4000-8000-000000000503/statement
Authorization: Bearer {{managerToken}}

### Settlement của tổ chức khác
# Mong đợi 404 ANALYTICS_SETTLEMENT_NOT_FOUND.
GET {{baseUrl}}/api/v1/organizations/current/settlements/00000000-0000-4000-8000-000000000504/statement
Authorization: Bearer {{managerToken}}

### settlementId sai định dạng
# Mong đợi 400 ANALYTICS_SETTLEMENT_ID_INVALID.
GET {{baseUrl}}/api/v1/organizations/current/settlements/123/statement
Authorization: Bearer {{managerToken}}

### Nhân viên quản lý sự kiện
# Mong đợi 403 ERR_FORBIDDEN.
GET {{baseUrl}}/api/v1/organizations/current/settlements/00000000-0000-4000-8000-000000000501/statement
Authorization: Bearer {{eventManagerToken}}
