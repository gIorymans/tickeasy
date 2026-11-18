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
@featuredEventId = 00000000-0000-4000-8000-000000000201
@cancelledFeaturedEventId = 00000000-0000-4000-8000-000000000203
@notFeaturedEventId = 00000000-0000-4000-8000-000000000204
@deletedEventId = 00000000-0000-4000-8000-000000000206
@missingEventId = 00000000-0000-4000-8000-0000000002ee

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

### Gỡ sự kiện khỏi danh sách nổi bật
# Mong đợi 200, message "Featured event removed", không có data. GET danh sách không còn ...0201;
# các mục khác giữ nguyên displayOrder (cho phép khoảng trống). events.isFeatured của ...0201 thành
# false; cache chi tiết công khai bị xóa sau commit.
DELETE {{baseUrl}}/api/v1/admin/featured-events/{{featuredEventId}}
Authorization: Bearer {{adminToken}}

### Gỡ lặp lại
# Gửi sau ca trên. Mong đợi 404 CATALOG_FEATURED_EVENT_NOT_FOUND, không thay đổi dữ liệu.
DELETE {{baseUrl}}/api/v1/admin/featured-events/{{featuredEventId}}
Authorization: Bearer {{adminToken}}

### Gỡ sự kiện đã hủy đang được ghim
# Gỡ được ở mọi trạng thái. Mong đợi 200.
DELETE {{baseUrl}}/api/v1/admin/featured-events/{{cancelledFeaturedEventId}}
Authorization: Bearer {{adminToken}}

### Sự kiện tồn tại nhưng chưa được ghim
# Mong đợi 404 CATALOG_FEATURED_EVENT_NOT_FOUND.
DELETE {{baseUrl}}/api/v1/admin/featured-events/{{notFeaturedEventId}}
Authorization: Bearer {{adminToken}}

### Sự kiện đã xóa mềm
# Mong đợi 404 CATALOG_EVENT_NOT_FOUND.
DELETE {{baseUrl}}/api/v1/admin/featured-events/{{deletedEventId}}
Authorization: Bearer {{adminToken}}

### Sự kiện không tồn tại
# Mong đợi 404 CATALOG_EVENT_NOT_FOUND.
DELETE {{baseUrl}}/api/v1/admin/featured-events/{{missingEventId}}
Authorization: Bearer {{adminToken}}

### Sai định dạng eventId
# Mong đợi 400 CATALOG_EVENT_ID_INVALID.
DELETE {{baseUrl}}/api/v1/admin/featured-events/not-a-uuid
Authorization: Bearer {{adminToken}}

### Quản lý tổ chức gọi API admin
# Mong đợi 403 ERR_FORBIDDEN, sự kiện vẫn được ghim.
DELETE {{baseUrl}}/api/v1/admin/featured-events/00000000-0000-4000-8000-000000000202
Authorization: Bearer {{organizerToken}}

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED (Gateway).
DELETE {{baseUrl}}/api/v1/admin/featured-events/00000000-0000-4000-8000-000000000202

# Giới hạn: hai admin gỡ cùng sự kiện đồng thời: một lệnh 200, lệnh còn lại 404
# CATALOG_FEATURED_EVENT_NOT_FOUND hoặc 409 CATALOG_FEATURED_EVENT_CONCURRENT_UPDATE tùy thời điểm.
# Không tái hiện được bằng một request.
