# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị (chạy lại trước mỗi lượt kiểm thử, đưa dữ liệu về trạng thái ban đầu):
#   1. Identity: seed-test-data.sql (docs/09-apis/requests/identity/README.md mục 1) cho tài khoản
#      admin@tickeasy.test, rep@tickeasy.test, other-user@tickeasy.test và tổ chức A ...a1, B ...b1.
#   2. Catalog (MongoDB): migration V007 rồi fixture
#      mongosh "$CATALOG_MONGO_URI" --file services/catalog/src/main/resources/db/fixtures/admin-catalog-content.js
#      Fixture in ra body sẵn cho hai API sắp thứ tự, dựng từ dữ liệu hiện có của database.
@baseUrl = http://localhost:8080
@password = P@ssw0rd
@adminToken = {{loginAdmin.response.body.data.accessToken}}
@organizerToken = {{loginOrganizer.response.body.data.accessToken}}
@buyerToken = {{loginBuyer.response.body.data.accessToken}}

### Đăng nhập: Quản lý nền tảng
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng adminToken.
# @name loginAdmin
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "admin@tickeasy.test",
  "password": "{{password}}"
}

### Đăng nhập: Quản lý tổ chức (không phải admin)
# @name loginOrganizer
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "rep@tickeasy.test",
  "password": "{{password}}"
}

### Đăng nhập: Người mua vé
# @name loginBuyer
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "other-user@tickeasy.test",
  "password": "{{password}}"
}

### Danh sách đầy đủ
# Mong đợi 200, data là mảng sắp theo displayOrder tăng dần, gồm cả danh mục đang tắt.
# Trong fixture: fixture-admin-kich (active=true, eventCount=6: sự kiện 201, 202, 203, 205, 207,
# 208 ở mọi trạng thái; 206 đã xóa mềm không được đếm) và fixture-admin-hoi-thao (active=false,
# eventCount=1: sự kiện 204).
# Mỗi phần tử có id, slug, name{vi,en}, displayOrder, active, eventCount. Không có phân trang.
GET {{baseUrl}}/api/v1/admin/categories
Authorization: Bearer {{adminToken}}

### Tham số thừa bị bỏ qua
# API không nhận tham số; page/size không có tác dụng. Mong đợi 200 giống ca trên.
GET {{baseUrl}}/api/v1/admin/categories?page=5&size=1
Authorization: Bearer {{adminToken}}

### Quản lý tổ chức gọi API admin
# Mong đợi 403 ERR_FORBIDDEN.
GET {{baseUrl}}/api/v1/admin/categories
Authorization: Bearer {{organizerToken}}

### Người mua gọi API admin
# Mong đợi 403 ERR_FORBIDDEN.
GET {{baseUrl}}/api/v1/admin/categories
Authorization: Bearer {{buyerToken}}

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED (Gateway).
GET {{baseUrl}}/api/v1/admin/categories
