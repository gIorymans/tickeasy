# Chuyển language mode của file sang HTTP để dùng Send Request nếu editor chưa tự nhận diện.
# Chuẩn bị dữ liệu qua REST theo README.md cùng thư mục; điền ID thực tế trước khi gửi.
# Mọi request đi qua Gateway. Gateway lấy userId, vai trò và tổ chức từ JWT; không tự gửi X-User-*, X-Organization-Id.
@baseUrl = http://localhost:8080
@organizerEmail = org@tickeasy.test
@organizerPassword = P@ssw0rd
@memberEmail = user@tickeasy.test
@memberPassword = P@ssw0rd
@organizerToken = {{loginOrganizer.response.body.data.accessToken}}
@memberToken = {{loginMember.response.body.data.accessToken}}
@seatMapId = 507f1f77bcf86cd799439023
@otherOrgSeatMapId = 507f1f77bcf86cd799439015
@unknownSeatMapId = 507f1f77bcf86cd799439099

### Đăng nhập bằng tài khoản ban tổ chức
# Chuẩn bị: tài khoản có membership ACTIVE với vai trò ORG_MANAGER; claim orgId là UUID của tổ chức trong Identity.
# Mong đợi: 200, data.accessToken.
# @name loginOrganizer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{organizerEmail}}",
  "password": "{{organizerPassword}}"
}


### Đăng nhập bằng tài khoản không thuộc tổ chức nào
# Dùng cho các trường hợp sai quyền.
# @name loginMember
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{memberEmail}}",
  "password": "{{memberPassword}}"
}


### Xem chi tiết sơ đồ ghế
# Chuẩn bị: seatMapId thuộc một event của tổ chức trong JWT.
# Mong đợi: 200 SUCCESS.
GET {{baseUrl}}/api/v1/organizations/current/seat-maps/{{seatMapId}}
Authorization: Bearer {{organizerToken}}
Accept: application/json

### Không tìm thấy
# Mong đợi: 404 CATALOG_SEAT_MAP_NOT_FOUND.
GET {{baseUrl}}/api/v1/organizations/current/seat-maps/{{unknownSeatMapId}}
Authorization: Bearer {{organizerToken}}
Accept: application/json

### Sơ đồ của tổ chức khác
# Chuẩn bị: otherOrgSeatMapId thuộc event của tổ chức khác.
# Mong đợi: 404 CATALOG_SEAT_MAP_NOT_FOUND (không lộ sự tồn tại).
GET {{baseUrl}}/api/v1/organizations/current/seat-maps/{{otherOrgSeatMapId}}
Authorization: Bearer {{organizerToken}}
Accept: application/json

### ID sai định dạng
# Mong đợi: 400 CATALOG_SEAT_MAP_ID_INVALID.
GET {{baseUrl}}/api/v1/organizations/current/seat-maps/not-an-object-id
Authorization: Bearer {{organizerToken}}
Accept: application/json

### Tài khoản không thuộc tổ chức hoặc không có vai trò ban tổ chức
# Mong đợi: 403 ERR_FORBIDDEN.
GET {{baseUrl}}/api/v1/organizations/current/seat-maps/{{otherOrgSeatMapId}}
Authorization: Bearer {{memberToken}}
Accept: application/json

### Không có access token
# Mong đợi: 401 ERR_UNAUTHORIZED tại Gateway.
GET {{baseUrl}}/api/v1/organizations/current/seat-maps/{{otherOrgSeatMapId}}
Accept: application/json

### Giả mạo X-Organization-Id của tổ chức khác
# Gateway xóa header này từ client và ghi đè bằng claim orgId trong JWT, nên header giả không có tác dụng.
# Mong đợi: 404 CATALOG_SEAT_MAP_NOT_FOUND; không truy cập được dữ liệu của tổ chức khác.
GET {{baseUrl}}/api/v1/organizations/current/seat-maps/{{otherOrgSeatMapId}}
Authorization: Bearer {{organizerToken}}
X-Organization-Id: 00000000-0000-0000-0000-000000000099
Accept: application/json
