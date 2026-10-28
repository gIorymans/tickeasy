# Chuyển language mode của file sang HTTP để dùng Send Request nếu editor chưa tự nhận diện.
# Mọi request đi qua Gateway. Gateway lấy userId, vai trò và tổ chức từ JWT; không tự gửi X-User-*, X-Organization-Id.
@baseUrl = http://localhost:8080
@organizerEmail = org@tickeasy.test
@organizerPassword = P@ssw0rd
@memberEmail = user@tickeasy.test
@memberPassword = P@ssw0rd
@seatMapId = 507f1f77bcf86cd799439013
@lockedSeatMapId = 507f1f77bcf86cd799439014
@unknownSeatMapId = 507f1f77bcf86cd799439099



### Đăng nhập bằng tài khoản ban tổ chức
# Chuẩn bị: tài khoản có membership ACTIVE trong một tổ chức và vai trò ROLE_ORGANIZER; claim orgId nằm trong token.
# Mong đợi: 200, data.accessToken.
# @name loginOrganizer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{organizerEmail}}",
  "password": "{{organizerPassword}}"
}

@organizerToken = {{loginOrganizer.response.body.data.accessToken}}




### Đăng nhập bằng tài khoản không thuộc tổ chức nào
# Dùng cho các trường hợp sai quyền.
# @name loginMember
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{memberEmail}}",
  "password": "{{memberPassword}}"
}

@memberToken = {{loginMember.response.body.data.accessToken}}




### Xóa sơ đồ chưa khóa và chưa được suất diễn sử dụng
# Tác động: xóa seat-map và toàn bộ seats; dùng dữ liệu dành riêng cho kiểm tra.
# Mong đợi: 204 No Content.
DELETE {{baseUrl}}/api/v1/organizations/current/seat-maps/{{seatMapId}}
Authorization: Bearer {{organizerToken}}




### Xóa sơ đồ đã khóa hoặc đang được suất diễn sử dụng
# Tác động: không xóa dữ liệu.
# Mong đợi: 400 ERR_BUSINESS.
DELETE {{baseUrl}}/api/v1/organizations/current/seat-maps/{{lockedSeatMapId}}
Authorization: Bearer {{organizerToken}}





### Không tìm thấy hoặc không thuộc tổ chức hiện tại
# Mong đợi: 404 ERR_NOT_FOUND.
DELETE {{baseUrl}}/api/v1/organizations/current/seat-maps/{{unknownSeatMapId}}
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
# Mong đợi: không xóa được dữ liệu của tổ chức khác.
DELETE {{baseUrl}}/api/v1/organizations/current/seat-maps/{{lockedSeatMapId}}
Authorization: Bearer {{organizerToken}}
X-Organization-Id: 507f1f77bcf86cd799439099
