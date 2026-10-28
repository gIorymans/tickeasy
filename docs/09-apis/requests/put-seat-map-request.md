# Chuyển language mode của file sang HTTP để dùng Send Request nếu editor chưa tự nhận diện.
# Mọi request đi qua Gateway. Gateway lấy userId, vai trò và tổ chức từ JWT; không tự gửi X-User-*, X-Organization-Id.
@baseUrl = http://localhost:8080
@organizerEmail = organizer@example.com
@organizerPassword = change-me
@memberEmail = user-without-org@example.com
@memberPassword = change-me
@seatMapId = 507f1f77bcf86cd799439013
@lockedSeatMapId = 507f1f77bcf86cd799439014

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

### Thay thế toàn bộ nội dung sơ đồ chưa khóa
# Tác động: cập nhật name, zones và thay toàn bộ seats.
# Mong đợi: 200 SUCCESS.
PUT {{baseUrl}}/api/v1/organizations/current/seat-maps/{{seatMapId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "name": "Sơ đồ nhà hát chính - cập nhật",
  "zones": [
    { "id": "ZONE_VIP", "name": "VIP", "color": "#D4AF37", "type": "SEATED" },
    { "id": "ZONE_GA", "name": "Standing", "color": "#4A90E2", "type": "GA", "capacity": 500 }
  ],
  "seats": [
    { "zoneId": "ZONE_VIP", "row": "A", "col": 1, "label": "A1" },
    { "zoneId": "ZONE_VIP", "row": "A", "col": 2, "label": "A2" }
  ]
}

### Thiếu trường bắt buộc
# Mong đợi: 400 ERR_VALIDATION.
PUT {{baseUrl}}/api/v1/organizations/current/seat-maps/{{seatMapId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "name": "",
  "zones": []
}

### Sơ đồ đã khóa
# Chuẩn bị: lockedSeatMapId có locked = true. Tác động: không cập nhật.
# Mong đợi: 400 ERR_BUSINESS.
PUT {{baseUrl}}/api/v1/organizations/current/seat-maps/{{lockedSeatMapId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "name": "Không được sửa",
  "zones": [
    { "id": "ZONE_GA", "name": "GA", "color": "#4A90E2", "type": "GA", "capacity": 100 }
  ],
  "seats": []
}

### ID sai định dạng
# Mong đợi: 400 ERR_BUSINESS.
PUT {{baseUrl}}/api/v1/organizations/current/seat-maps/not-an-object-id
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "name": "Sơ đồ kiểm tra",
  "zones": [
    { "id": "ZONE_GA", "name": "GA", "color": "#4A90E2", "type": "GA", "capacity": 100 }
  ],
  "seats": []
}

### Tài khoản không thuộc tổ chức hoặc không có vai trò ban tổ chức
# Mong đợi: 403 ERR_FORBIDDEN.
PUT {{baseUrl}}/api/v1/organizations/current/seat-maps/{{seatMapId}}
Authorization: Bearer {{memberToken}}
Content-Type: application/json

{
  "name": "Kiểm tra quyền",
  "zones": [
    { "id": "ZONE_GA", "name": "GA", "color": "#4A90E2", "type": "GA", "capacity": 100 }
  ],
  "seats": []
}

### Không có access token
# Mong đợi: 401 ERR_UNAUTHORIZED tại Gateway.
PUT {{baseUrl}}/api/v1/organizations/current/seat-maps/{{seatMapId}}
Content-Type: application/json

{
  "name": "Kiểm tra quyền",
  "zones": [
    { "id": "ZONE_GA", "name": "GA", "color": "#4A90E2", "type": "GA", "capacity": 100 }
  ],
  "seats": []
}

### Giả mạo X-Organization-Id của tổ chức khác
# Gateway xóa header này từ client và ghi đè bằng claim orgId trong JWT, nên header giả không có tác dụng.
# Mong đợi: không truy cập được dữ liệu của tổ chức khác; id của tổ chức khác trả 404 ERR_NOT_FOUND.
PUT {{baseUrl}}/api/v1/organizations/current/seat-maps/{{seatMapId}}
Authorization: Bearer {{organizerToken}}
X-Organization-Id: 507f1f77bcf86cd799439099
Content-Type: application/json

{
  "name": "Kiểm tra quyền",
  "zones": [
    { "id": "ZONE_GA", "name": "GA", "color": "#4A90E2", "type": "GA", "capacity": 100 }
  ],
  "seats": []
}
