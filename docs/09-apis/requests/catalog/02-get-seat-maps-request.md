# Chuyển language mode của file sang HTTP để dùng Send Request nếu editor chưa tự nhận diện.
# Chuẩn bị dữ liệu qua REST theo README.md cùng thư mục; điền ID thực tế trước khi gửi.
# Mọi request đi qua Gateway. Gateway lấy userId, vai trò và tổ chức từ JWT; không tự gửi X-User-*, X-Organization-Id.
@baseUrl = http://localhost:8080
@organizerEmail = org@tickeasy.test
@organizerPassword = <ORGANIZER_PASSWORD>
@memberEmail = user@tickeasy.test
@memberPassword = <MEMBER_PASSWORD>
@organizerToken = {{loginOrganizer.response.body.data.accessToken}}
@memberToken = {{loginMember.response.body.data.accessToken}}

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


### Liệt kê sơ đồ ghế của tổ chức hiện tại
# Mong đợi: 200 SUCCESS; mỗi phần tử gồm zones và seats.
GET {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{organizerToken}}
Accept: application/json

### Tài khoản không thuộc tổ chức hoặc không có vai trò ban tổ chức
# Mong đợi: 403 ERR_FORBIDDEN.
GET {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{memberToken}}
Accept: application/json

### Không có access token
# Mong đợi: 401 ERR_UNAUTHORIZED tại Gateway.
GET {{baseUrl}}/api/v1/organizations/current/seat-maps
Accept: application/json

### Giả mạo X-Organization-Id của tổ chức khác
# Gateway xóa header này từ client và ghi đè bằng claim orgId trong JWT, nên header giả không có tác dụng.
# Mong đợi: 200 SUCCESS; danh sách không chứa otherOrgSeatMapId (...9015).
GET {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{organizerToken}}
X-Organization-Id: 00000000-0000-0000-0000-000000000099
Accept: application/json
