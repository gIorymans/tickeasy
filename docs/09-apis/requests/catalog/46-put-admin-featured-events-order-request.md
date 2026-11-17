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

### Sắp lại đủ danh sách
# Body phải liệt kê MỌI sự kiện đang ghim, mỗi id một lần. Dán dòng
# "Body for PUT /api/v1/admin/featured-events/order" mà fixture in ra (thứ tự hiện tại đảo ngược)
# thay cho body dưới đây; body mẫu chỉ đúng khi database chỉ có bốn sự kiện ghim của fixture.
# Mong đợi 200, data là danh sách theo thứ tự mới, displayOrder = 1..n. GET lại cho cùng thứ tự.
# Gửi lại cùng body: vẫn 200, kết quả không đổi (idempotent).
# Chỉ thứ tự lưu trong featured_events thay đổi; thứ tự trang chủ công khai chưa dùng giá trị này.
PUT {{baseUrl}}/api/v1/admin/featured-events/order
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "eventIds": [
    "00000000-0000-4000-8000-000000000208",
    "00000000-0000-4000-8000-000000000203",
    "00000000-0000-4000-8000-000000000202",
    "00000000-0000-4000-8000-000000000201"
  ]
}

### Thiếu sự kiện đang ghim
# Mong đợi 409 CATALOG_FEATURED_EVENT_ORDER_MISMATCH, thứ tự không đổi.
PUT {{baseUrl}}/api/v1/admin/featured-events/order
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "eventIds": [
    "00000000-0000-4000-8000-000000000201",
    "00000000-0000-4000-8000-000000000202"
  ]
}

### Có sự kiện chưa được ghim
# ...0204 PUBLISHED nhưng chưa ghim. Mong đợi 409 CATALOG_FEATURED_EVENT_ORDER_MISMATCH.
PUT {{baseUrl}}/api/v1/admin/featured-events/order
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "eventIds": [
    "00000000-0000-4000-8000-000000000208",
    "00000000-0000-4000-8000-000000000203",
    "00000000-0000-4000-8000-000000000202",
    "00000000-0000-4000-8000-000000000201",
    "00000000-0000-4000-8000-000000000204"
  ]
}

### Id lặp lại
# So sánh không phân biệt hoa thường. Mong đợi 400 CATALOG_FEATURED_EVENT_ORDER_DUPLICATED.
PUT {{baseUrl}}/api/v1/admin/featured-events/order
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "eventIds": [
    "0000000a-0000-4000-8000-000000000201",
    "0000000A-0000-4000-8000-000000000201"
  ]
}

### Danh sách rỗng
# Mong đợi 400 CATALOG_FEATURED_EVENT_ORDER_REQUIRED.
PUT {{baseUrl}}/api/v1/admin/featured-events/order
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "eventIds": []
}

### Thiếu eventIds
# Mong đợi 400 CATALOG_FEATURED_EVENT_ORDER_REQUIRED.
PUT {{baseUrl}}/api/v1/admin/featured-events/order
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{}

### Phần tử null
# Mong đợi 400 CATALOG_FEATURED_EVENT_ORDER_ID_REQUIRED.
PUT {{baseUrl}}/api/v1/admin/featured-events/order
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "eventIds": ["00000000-0000-4000-8000-000000000201", null]
}

### Phần tử sai định dạng
# Mong đợi 400 CATALOG_EVENT_ID_INVALID.
PUT {{baseUrl}}/api/v1/admin/featured-events/order
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "eventIds": ["00000000-0000-4000-8000-000000000201", "507f1f77bcf86cd799439012"]
}

### Sai kiểu dữ liệu
# eventIds phải là mảng. Mong đợi 400 ERR_REQUEST_BODY_INVALID.
PUT {{baseUrl}}/api/v1/admin/featured-events/order
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "eventIds": {"first": "00000000-0000-4000-8000-000000000201"}
}

### Người mua gọi API admin
# Mong đợi 403 ERR_FORBIDDEN.
PUT {{baseUrl}}/api/v1/admin/featured-events/order
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "eventIds": ["00000000-0000-4000-8000-000000000201"]
}

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED (Gateway).
PUT {{baseUrl}}/api/v1/admin/featured-events/order
Content-Type: application/json

{
  "eventIds": ["00000000-0000-4000-8000-000000000201"]
}

# Giới hạn: cập nhật chạy trong một transaction MongoDB. Hai admin sắp xếp đồng thời có thể nhận
# 409 CATALOG_FEATURED_EVENT_CONCURRENT_UPDATE; một sự kiện được ghim đúng lúc giữa bước kiểm tra và
# bước ghi không bị phát hiện (nó giữ displayOrder của nó). Không tái hiện được bằng một request.
