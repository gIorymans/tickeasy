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
@seatMapId = 507f1f77bcf86cd799439013
@lockedSeatMapId = 507f1f77bcf86cd799439014
@usedSeatMapId = 507f1f77bcf86cd799439016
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





### Xóa sơ đồ chưa khóa và chưa được suất diễn sử dụng
# Tác động: xóa seat-map và toàn bộ seats. Tạo lại dữ liệu qua REST trước khi lặp lại; lần xóa sau trả 404.
# Mong đợi: 200 SUCCESS, message "Seat map deleted", không có data.
DELETE {{baseUrl}}/api/v1/organizations/current/seat-maps/{{seatMapId}}
Authorization: Bearer {{organizerToken}}




### Xóa sơ đồ đã khóa
# Tác động: không xóa dữ liệu.
# Mong đợi: 400 CATALOG_SEAT_MAP_LOCKED.
DELETE {{baseUrl}}/api/v1/organizations/current/seat-maps/{{lockedSeatMapId}}
Authorization: Bearer {{organizerToken}}





### Không tìm thấy sơ đồ
# Mong đợi: 404 CATALOG_SEAT_MAP_NOT_FOUND.
DELETE {{baseUrl}}/api/v1/organizations/current/seat-maps/{{unknownSeatMapId}}
Authorization: Bearer {{organizerToken}}

### Xóa sơ đồ chưa khóa nhưng đang được suất diễn sử dụng
# Mong đợi: 400 CATALOG_SEAT_MAP_IN_USE; không xóa sơ đồ hoặc seats.
DELETE {{baseUrl}}/api/v1/organizations/current/seat-maps/{{usedSeatMapId}}
Authorization: Bearer {{organizerToken}}

### Sơ đồ có tồn tại nhưng thuộc tổ chức khác
# Mong đợi: 404 CATALOG_SEAT_MAP_NOT_FOUND; không xóa dữ liệu.
DELETE {{baseUrl}}/api/v1/organizations/current/seat-maps/{{otherOrgSeatMapId}}
Authorization: Bearer {{organizerToken}}




### Tài khoản không thuộc tổ chức hoặc không có vai trò ban tổ chức
# Mong đợi: 403 ERR_FORBIDDEN.
DELETE {{baseUrl}}/api/v1/organizations/current/seat-maps/{{lockedSeatMapId}}
Authorization: Bearer {{memberToken}}




### Không có access token
# Mong đợi: 401 ERR_UNAUTHORIZED tại Gateway.
DELETE {{baseUrl}}/api/v1/organizations/current/seat-maps/{{lockedSeatMapId}}





### Giả mạo X-Organization-Id của tổ chức khác
# Gateway xóa header này từ client và ghi đè bằng claim orgId trong JWT, nên header giả không có tác dụng.
# Mong đợi: 404 CATALOG_SEAT_MAP_NOT_FOUND; không xóa được dữ liệu của tổ chức khác.
DELETE {{baseUrl}}/api/v1/organizations/current/seat-maps/{{otherOrgSeatMapId}}
Authorization: Bearer {{organizerToken}}
X-Organization-Id: 00000000-0000-0000-0000-000000000099
