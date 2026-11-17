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
@publishedEventId = 00000000-0000-4000-8000-000000000204
@unknownOrgEventId = 00000000-0000-4000-8000-000000000207
@featuredEventId = 00000000-0000-4000-8000-000000000201
@approvedEventId = 00000000-0000-4000-8000-000000000205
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

### Ghim sự kiện PUBLISHED
# Mong đợi 201, header Location /api/v1/admin/featured-events/{eventId}, data.displayOrder = lớn nhất + 1,
# featuredAt là thời điểm hiện tại, organization.name = "Tickeasy Test Org".
# events.isFeatured của ...0204 thành true (revision và updatedAt không đổi); GET api/v1/events?featured=true
# có ...0204 sau lượt đồng bộ Elasticsearch kế tiếp (khoảng 30 giây) và khi cache danh sách hết hạn.
POST {{baseUrl}}/api/v1/admin/featured-events
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "eventId": "{{publishedEventId}}"
}

### Ghim lặp lại cùng sự kiện
# Gửi sau ca trên. Mong đợi 409 CATALOG_FEATURED_EVENT_ALREADY_EXISTS, không tạo bản ghi thứ hai.
POST {{baseUrl}}/api/v1/admin/featured-events
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "eventId": "{{publishedEventId}}"
}

### Sự kiện đã ghim sẵn
# Mong đợi 409 CATALOG_FEATURED_EVENT_ALREADY_EXISTS.
POST {{baseUrl}}/api/v1/admin/featured-events
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "eventId": "{{featuredEventId}}"
}

### Tổ chức không có trong Identity
# Mong đợi 201, organization.id = ...02ff, organization.name = null.
POST {{baseUrl}}/api/v1/admin/featured-events
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "eventId": "{{unknownOrgEventId}}"
}

### Sự kiện đã duyệt nhưng chưa mở bán
# Chỉ ghim được PUBLISHED. Mong đợi 409 CATALOG_FEATURED_EVENT_NOT_PUBLISHED.
POST {{baseUrl}}/api/v1/admin/featured-events
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "eventId": "{{approvedEventId}}"
}

### Sự kiện đã hủy
# ...0203 CANCELLED (đang được ghim từ trước). Mong đợi 409 CATALOG_FEATURED_EVENT_NOT_PUBLISHED,
# vì trạng thái được kiểm tra trước khi kiểm tra trùng.
POST {{baseUrl}}/api/v1/admin/featured-events
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "eventId": "00000000-0000-4000-8000-000000000203"
}

### Sự kiện đã xóa mềm
# Mong đợi 404 CATALOG_EVENT_NOT_FOUND.
POST {{baseUrl}}/api/v1/admin/featured-events
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "eventId": "{{deletedEventId}}"
}

### Sự kiện không tồn tại
# Mong đợi 404 CATALOG_EVENT_NOT_FOUND.
POST {{baseUrl}}/api/v1/admin/featured-events
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "eventId": "{{missingEventId}}"
}

### Thiếu eventId
# Mong đợi 400 CATALOG_EVENT_ID_REQUIRED.
POST {{baseUrl}}/api/v1/admin/featured-events
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{}

### eventId rỗng
# Mong đợi 400 CATALOG_EVENT_ID_REQUIRED.
POST {{baseUrl}}/api/v1/admin/featured-events
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "eventId": ""
}

### eventId sai định dạng
# ObjectId cũ không còn là mã sự kiện. Mong đợi 400 CATALOG_EVENT_ID_INVALID.
POST {{baseUrl}}/api/v1/admin/featured-events
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "eventId": "507f1f77bcf86cd799439012"
}

### Trường không được phép
# Thứ tự chỉ đổi qua PUT /order. Mong đợi 400 ERR_REQUEST_BODY_UNKNOWN_FIELD.
POST {{baseUrl}}/api/v1/admin/featured-events
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "eventId": "{{publishedEventId}}",
  "displayOrder": 1
}

### Quản lý tổ chức gọi API admin
# Mong đợi 403 ERR_FORBIDDEN.
POST {{baseUrl}}/api/v1/admin/featured-events
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "eventId": "{{publishedEventId}}"
}

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED (Gateway).
POST {{baseUrl}}/api/v1/admin/featured-events
Content-Type: application/json

{
  "eventId": "{{publishedEventId}}"
}

# Không giới hạn số sự kiện nổi bật.
# Giới hạn: hai admin ghim cùng sự kiện đồng thời: một lệnh nhận 409 CATALOG_FEATURED_EVENT_ALREADY_EXISTS
# nhờ index unique eventId của V007. Nếu BTC hủy sự kiện đúng lúc admin ghim, lệnh ghim nhận 409
# CATALOG_FEATURED_EVENT_CONCURRENT_UPDATE và không ghi gì. Không tái hiện được bằng một request.
