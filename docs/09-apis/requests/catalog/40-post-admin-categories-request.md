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

### Tạo với slug tự sinh
# Mong đợi 201, header Location /api/v1/admin/categories/{id}. data.slug = "fixture-admin-kich-noi"
# (bỏ dấu tiếng Việt, chữ thường, nối bằng "-"), active=true, eventCount=0, displayOrder = lớn nhất + 1.
# Gửi lần hai: 409 CATALOG_CATEGORY_SLUG_CONFLICT (slug sinh ra trùng). Chạy lại fixture để làm lại.
POST {{baseUrl}}/api/v1/admin/categories
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "name": {
    "vi": "Fixture admin Kịch nói",
    "en": "Fixture admin stage play"
  }
}

### Tạo với slug chỉ định, đang tắt
# Mong đợi 201, data.slug = "fixture-admin-xiec", active=false. Tên được cắt khoảng trắng hai đầu.
POST {{baseUrl}}/api/v1/admin/categories
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "name": {
    "vi": "  Xiếc  ",
    "en": "Circus"
  },
  "slug": "fixture-admin-xiec",
  "active": false
}

### Chữ đ và ký tự đặc biệt khi tự sinh slug
# Mong đợi 201, data.slug = "fixture-admin-dan-ca-dan-toc" (đ thành d, "&" và khoảng trắng thành "-").
POST {{baseUrl}}/api/v1/admin/categories
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "name": {
    "vi": "Fixture admin: Đàn ca & dân tộc!",
    "en": "Folk music"
  }
}

### Biên: tên đúng 100 ký tự
# Mong đợi 201. Slug sinh ra bị cắt còn tối đa 64 ký tự và không kết thúc bằng "-".
POST {{baseUrl}}/api/v1/admin/categories
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "name": {
    "vi": "fixture admin aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "en": "Boundary name"
  }
}

### Tên vượt 100 ký tự
# Mong đợi 400 CATALOG_CATEGORY_NAME_TOO_LONG.
POST {{baseUrl}}/api/v1/admin/categories
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "name": {
    "vi": "fixture admin aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "en": "Too long"
  }
}

### Thiếu name
# Mong đợi 400 CATALOG_CATEGORY_NAME_REQUIRED.
POST {{baseUrl}}/api/v1/admin/categories
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "slug": "fixture-admin-thieu-ten"
}

### Tên tiếng Việt rỗng
# Mong đợi 400 CATALOG_CATEGORY_NAME_VI_REQUIRED.
POST {{baseUrl}}/api/v1/admin/categories
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "name": {
    "vi": "   ",
    "en": "Blank Vietnamese"
  }
}

### Thiếu tên tiếng Anh
# Mong đợi 400 CATALOG_CATEGORY_NAME_EN_REQUIRED.
POST {{baseUrl}}/api/v1/admin/categories
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "name": {
    "vi": "Thiếu tiếng Anh"
  }
}

### Slug sai định dạng (chữ hoa, gạch kép)
# Mong đợi 400 CATALOG_CATEGORY_SLUG_INVALID.
POST {{baseUrl}}/api/v1/admin/categories
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "name": {
    "vi": "Sai slug",
    "en": "Bad slug"
  },
  "slug": "Fixture--Admin"
}

### Slug dài 65 ký tự
# Mong đợi 400 CATALOG_CATEGORY_SLUG_INVALID.
POST {{baseUrl}}/api/v1/admin/categories
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "name": {
    "vi": "Slug quá dài",
    "en": "Slug too long"
  },
  "slug": "fixture-admin-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
}

### Không sinh được slug từ tên
# Tên tiếng Việt chỉ gồm ký hiệu. Mong đợi 400 CATALOG_CATEGORY_SLUG_UNAVAILABLE.
POST {{baseUrl}}/api/v1/admin/categories
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "name": {
    "vi": "!!! ???",
    "en": "Symbols"
  }
}

### Slug trùng danh mục có sẵn
# fixture-admin-kich thuộc fixture. Mong đợi 409 CATALOG_CATEGORY_SLUG_CONFLICT.
POST {{baseUrl}}/api/v1/admin/categories
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "name": {
    "vi": "Kịch trùng",
    "en": "Duplicate drama"
  },
  "slug": "fixture-admin-kich"
}

### Trường không được phép
# displayOrder chỉ đổi qua PUT /order. Mong đợi 400 ERR_REQUEST_BODY_UNKNOWN_FIELD.
POST {{baseUrl}}/api/v1/admin/categories
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "name": {
    "vi": "Có displayOrder",
    "en": "With display order"
  },
  "displayOrder": 1
}

### Sai kiểu dữ liệu
# active phải là boolean. Mong đợi 400 ERR_REQUEST_BODY_INVALID.
POST {{baseUrl}}/api/v1/admin/categories
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "name": {
    "vi": "Sai kiểu",
    "en": "Wrong type"
  },
  "active": "yes"
}

### Quản lý tổ chức gọi API admin
# Mong đợi 403 ERR_FORBIDDEN, không tạo dữ liệu.
POST {{baseUrl}}/api/v1/admin/categories
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "name": {
    "vi": "Không có quyền",
    "en": "Forbidden"
  },
  "slug": "fixture-admin-forbidden"
}

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED (Gateway).
POST {{baseUrl}}/api/v1/admin/categories
Content-Type: application/json

{
  "name": {
    "vi": "Không token",
    "en": "No token"
  }
}

# Giới hạn: hai lệnh tạo đồng thời có thể nhận cùng displayOrder (không khóa thứ tự); PUT /order
# đánh số lại. Hai lệnh tạo cùng slug đồng thời: một lệnh nhận 409 nhờ index unique của V007.
