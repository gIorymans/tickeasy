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


### Danh sách mặc định
# Mong đợi 200: content có 601, 603, 604 (không có 602 của tổ chức B), mới nhất trước.
# unpaidTotalAmount = 240000 (601 + 604). 603 có paidAmount = 30000, remainingAmount = 0.
GET {{baseUrl}}/api/v1/organizations/current/debts
Authorization: Bearer {{managerToken}}

### Lọc UNPAID
# Mong đợi 200: 601 và 604; unpaidTotalAmount vẫn là 240000.
GET {{baseUrl}}/api/v1/organizations/current/debts?status=UNPAID
Authorization: Bearer {{managerToken}}

### Lọc PAID, sắp theo số tiền tăng dần
# Mong đợi 200: chỉ 603; unpaidTotalAmount = 240000 (không phụ thuộc bộ lọc).
GET {{baseUrl}}/api/v1/organizations/current/debts?status=paid&sortBy=amount&sortDirection=ASC
Authorization: Bearer {{managerToken}}

### Trạng thái không hợp lệ
# Mong đợi 400 ANALYTICS_DEBT_STATUS_INVALID.
GET {{baseUrl}}/api/v1/organizations/current/debts?status=OVERDUE
Authorization: Bearer {{managerToken}}

### sortBy không hỗ trợ
# Mong đợi 400 ERR_PAGE_SORT.
GET {{baseUrl}}/api/v1/organizations/current/debts?sortBy=reason
Authorization: Bearer {{managerToken}}

### Nhân viên quản lý sự kiện
# Mong đợi 403 ERR_FORBIDDEN.
GET {{baseUrl}}/api/v1/organizations/current/debts
Authorization: Bearer {{eventManagerToken}}

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED (Gateway).
GET {{baseUrl}}/api/v1/organizations/current/debts
