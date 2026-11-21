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
# Body phải liệt kê MỌI danh mục hiện có (cả đang tắt), mỗi id một lần. Dán dòng
# "Body for PUT /api/v1/admin/categories/order" mà fixture in ra (thứ tự hiện tại đảo ngược) thay
# cho body dưới đây; body mẫu chỉ đúng khi database chỉ có hai danh mục của fixture.
# Mong đợi 200, data là danh sách theo thứ tự mới, displayOrder = 1..n. GET lại cho cùng thứ tự.
# Gửi lại cùng body: vẫn 200, kết quả không đổi (idempotent).
PUT {{baseUrl}}/api/v1/admin/categories/order
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "categoryIds": ["507f1f77bcf86cd7994392a2", "507f1f77bcf86cd7994392a1"]
}

### Thiếu danh mục so với dữ liệu hiện có
# Chỉ gửi một danh mục fixture. Mong đợi 409 CATALOG_CATEGORY_ORDER_MISMATCH, thứ tự không đổi.
PUT {{baseUrl}}/api/v1/admin/categories/order
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "categoryIds": ["507f1f77bcf86cd7994392a1"]
}

### Có id không tồn tại
# Mong đợi 409 CATALOG_CATEGORY_ORDER_MISMATCH.
PUT {{baseUrl}}/api/v1/admin/categories/order
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "categoryIds": ["507f1f77bcf86cd7994392a2", "507f1f77bcf86cd7994392a1", "507f1f77bcf86cd7994392ff"]
}

### Id lặp lại
# So sánh không phân biệt hoa thường. Mong đợi 400 CATALOG_CATEGORY_ORDER_DUPLICATED.
PUT {{baseUrl}}/api/v1/admin/categories/order
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "categoryIds": ["507f1f77bcf86cd7994392a1", "507F1F77BCF86CD7994392A1"]
}

### Danh sách rỗng
# Mong đợi 400 CATALOG_CATEGORY_ORDER_REQUIRED.
PUT {{baseUrl}}/api/v1/admin/categories/order
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "categoryIds": []
}

### Thiếu categoryIds
# Mong đợi 400 CATALOG_CATEGORY_ORDER_REQUIRED.
PUT {{baseUrl}}/api/v1/admin/categories/order
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{}

### Phần tử null
# Mong đợi 400 CATALOG_CATEGORY_ORDER_ID_REQUIRED.
PUT {{baseUrl}}/api/v1/admin/categories/order
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "categoryIds": ["507f1f77bcf86cd7994392a1", null]
}

### Phần tử sai định dạng
# Mong đợi 400 CATALOG_CATEGORY_ID_INVALID.
PUT {{baseUrl}}/api/v1/admin/categories/order
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "categoryIds": ["507f1f77bcf86cd7994392a1", "abc"]
}

### Sai kiểu dữ liệu
# categoryIds phải là mảng. Mong đợi 400 ERR_REQUEST_BODY_INVALID.
PUT {{baseUrl}}/api/v1/admin/categories/order
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "categoryIds": "507f1f77bcf86cd7994392a1"
}

### Người mua gọi API admin
# Mong đợi 403 ERR_FORBIDDEN.
PUT {{baseUrl}}/api/v1/admin/categories/order
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "categoryIds": ["507f1f77bcf86cd7994392a2", "507f1f77bcf86cd7994392a1"]
}

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED (Gateway).
PUT {{baseUrl}}/api/v1/admin/categories/order
Content-Type: application/json

{
  "categoryIds": ["507f1f77bcf86cd7994392a2", "507f1f77bcf86cd7994392a1"]
}

# Giới hạn: cập nhật chạy trong một transaction MongoDB. Hai admin sắp xếp đồng thời có thể nhận
# 409 CATALOG_CATEGORY_CONCURRENT_UPDATE; một danh mục được tạo đúng lúc giữa bước kiểm tra và bước
# ghi không bị phát hiện (danh mục mới giữ displayOrder của nó). Không tái hiện được bằng một request.
