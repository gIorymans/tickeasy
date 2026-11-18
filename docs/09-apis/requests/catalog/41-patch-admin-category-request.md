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
@categoryId = 507f1f77bcf86cd7994392a1
@inactiveCategoryId = 507f1f77bcf86cd7994392a2
@missingCategoryId = 507f1f77bcf86cd7994392ff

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

### Tắt danh mục
# Mong đợi 200, data.active=false, eventCount=6. Sự kiện cũ vẫn giữ danh mục và vẫn hiển thị công khai;
# chỉ chặn BTC chọn danh mục này khi tạo hoặc sửa sự kiện (CATALOG_CATEGORY_INVALID).
# Cache chi tiết công khai của các sự kiện thuộc danh mục bị xóa sau commit (xem Redis
# catalog:event:detail:v2:fixture-admin-event-1 biến mất nếu đã có).
PATCH {{baseUrl}}/api/v1/admin/categories/{{categoryId}}
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "active": false
}

### Bật lại danh mục
# Mong đợi 200, data.active=true. Gửi lại cùng body: vẫn 200, dữ liệu không đổi (idempotent).
PATCH {{baseUrl}}/api/v1/admin/categories/{{categoryId}}
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "active": true
}

### Đổi tên, slug giữ nguyên
# Mong đợi 200, name đổi cả hai ngôn ngữ, slug vẫn "fixture-admin-kich" (đổi tên không tự đổi slug).
PATCH {{baseUrl}}/api/v1/admin/categories/{{categoryId}}
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "name": {
    "vi": "Kịch và sân khấu (fixture)",
    "en": "Theatre (fixture)"
  }
}

### Đổi slug
# Mong đợi 200, data.slug = "fixture-admin-san-khau". GET api/v1/events/fixture-admin-event-1 trả
# category.slug mới ngay (cache chi tiết đã bị xóa).
PATCH {{baseUrl}}/api/v1/admin/categories/{{categoryId}}
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "slug": "fixture-admin-san-khau"
}

### Giữ nguyên slug của chính nó
# Đặt lại slug đang dùng của chính danh mục không bị coi là trùng. Mong đợi 200.
PATCH {{baseUrl}}/api/v1/admin/categories/{{categoryId}}
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "slug": "fixture-admin-san-khau"
}

### Slug trùng danh mục khác
# fixture-admin-hoi-thao thuộc danh mục ...2a2. Mong đợi 409 CATALOG_CATEGORY_SLUG_CONFLICT.
PATCH {{baseUrl}}/api/v1/admin/categories/{{categoryId}}
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "slug": "fixture-admin-hoi-thao"
}

### Patch rỗng
# Mong đợi 400 CATALOG_CATEGORY_PATCH_EMPTY.
PATCH {{baseUrl}}/api/v1/admin/categories/{{categoryId}}
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{}

### Chỉ gửi null
# Trường null giữ nguyên giá trị, nên tương đương patch rỗng. Mong đợi 400 CATALOG_CATEGORY_PATCH_EMPTY.
PATCH {{baseUrl}}/api/v1/admin/categories/{{categoryId}}
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "name": null,
  "slug": null,
  "active": null
}

### name thiếu tiếng Anh
# name thay cả hai ngôn ngữ. Mong đợi 400 CATALOG_CATEGORY_NAME_EN_REQUIRED.
PATCH {{baseUrl}}/api/v1/admin/categories/{{categoryId}}
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "name": {
    "vi": "Chỉ tiếng Việt"
  }
}

### name tiếng Việt rỗng
# Mong đợi 400 CATALOG_CATEGORY_NAME_VI_REQUIRED.
PATCH {{baseUrl}}/api/v1/admin/categories/{{categoryId}}
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "name": {
    "vi": "",
    "en": "Empty Vietnamese"
  }
}

### Tên vượt 100 ký tự
# Mong đợi 400 CATALOG_CATEGORY_NAME_TOO_LONG.
PATCH {{baseUrl}}/api/v1/admin/categories/{{categoryId}}
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "name": {
    "vi": "Kịch",
    "en": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  }
}

### Slug sai định dạng
# Mong đợi 400 CATALOG_CATEGORY_SLUG_INVALID.
PATCH {{baseUrl}}/api/v1/admin/categories/{{categoryId}}
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "slug": "-kich-"
}

### Trường không được phép
# displayOrder chỉ đổi qua PUT /order. Mong đợi 400 ERR_REQUEST_BODY_UNKNOWN_FIELD.
PATCH {{baseUrl}}/api/v1/admin/categories/{{categoryId}}
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "displayOrder": 1
}

### Danh mục không tồn tại
# Mong đợi 404 CATALOG_CATEGORY_NOT_FOUND.
PATCH {{baseUrl}}/api/v1/admin/categories/{{missingCategoryId}}
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "active": true
}

### Sai định dạng categoryId
# Mong đợi 400 CATALOG_CATEGORY_ID_INVALID.
PATCH {{baseUrl}}/api/v1/admin/categories/not-an-object-id
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "active": true
}

### Quản lý tổ chức gọi API admin
# Mong đợi 403 ERR_FORBIDDEN, danh mục không đổi.
PATCH {{baseUrl}}/api/v1/admin/categories/{{inactiveCategoryId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "active": true
}

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED (Gateway).
PATCH {{baseUrl}}/api/v1/admin/categories/{{categoryId}}
Content-Type: application/json

{
  "active": true
}

# Giới hạn: hai admin sửa cùng danh mục đồng thời có thể nhận 409 CATALOG_CATEGORY_CONCURRENT_UPDATE
# (xung đột ghi của transaction MongoDB); không tái hiện được bằng một request đơn lẻ.
