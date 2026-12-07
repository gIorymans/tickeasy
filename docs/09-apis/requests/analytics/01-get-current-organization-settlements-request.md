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
# Mong đợi 200, data.content có 5 settlement của tổ chức A (501, 502, 503, 505, 506), mới nhất trước.
# Không có 504 của tổ chức B. 501 có paidAmount = 5000000.
GET {{baseUrl}}/api/v1/organizations/current/settlements
Authorization: Bearer {{managerToken}}

### Lọc theo trạng thái, không phân biệt hoa thường
# Mong đợi 200, chỉ 503, 505, 506.
GET {{baseUrl}}/api/v1/organizations/current/settlements?status=approved
Authorization: Bearer {{managerToken}}

### Lọc theo sự kiện
# Mong đợi 200, chỉ 502.
GET {{baseUrl}}/api/v1/organizations/current/settlements?eventId=00000000-0000-4000-8000-000000000e02
Authorization: Bearer {{managerToken}}

### Phân trang và sắp xếp
# Mong đợi 200, size = 2, totalElements = 5, sắp theo payoutDueAt tăng dần (505 đầu tiên).
GET {{baseUrl}}/api/v1/organizations/current/settlements?page=0&size=2&sortBy=payoutDueAt&sortDirection=ASC
Authorization: Bearer {{managerToken}}

### Sắp theo mốc D
# Mong đợi 200, mỗi dòng có lastSessionEndsAt (kết thúc suất cuối không bị hủy), sắp tăng dần.
# Dữ liệu seed không có mốc D nên lastSessionEndsAt = null cho tới khi scheduler điền từ Catalog.
GET {{baseUrl}}/api/v1/organizations/current/settlements?sortBy=lastSessionEndsAt&sortDirection=ASC
Authorization: Bearer {{managerToken}}

### Trạng thái không hợp lệ
# Mong đợi 400 ANALYTICS_SETTLEMENT_STATUS_INVALID.
GET {{baseUrl}}/api/v1/organizations/current/settlements?status=DONE
Authorization: Bearer {{managerToken}}

### eventId sai định dạng
# Mong đợi 400 ANALYTICS_EVENT_ID_INVALID.
GET {{baseUrl}}/api/v1/organizations/current/settlements?eventId=abc
Authorization: Bearer {{managerToken}}

### sortBy không hỗ trợ
# Mong đợi 400 ERR_PAGE_SORT.
GET {{baseUrl}}/api/v1/organizations/current/settlements?sortBy=grossAmount
Authorization: Bearer {{managerToken}}

### Kích thước trang vượt giới hạn
# Mong đợi 400 ERR_PAGE_SIZE.
GET {{baseUrl}}/api/v1/organizations/current/settlements?size=101
Authorization: Bearer {{managerToken}}

### Nhân viên quản lý sự kiện không được xem quyết toán
# Mong đợi 403 ERR_FORBIDDEN.
GET {{baseUrl}}/api/v1/organizations/current/settlements
Authorization: Bearer {{eventManagerToken}}

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED (Gateway).
GET {{baseUrl}}/api/v1/organizations/current/settlements
