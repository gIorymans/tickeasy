# Chuyển language mode của file sang HTTP để dùng Send Request nếu editor chưa tự nhận diện.
# Mọi request đi qua Gateway. Gateway lấy userId, vai trò và tổ chức từ JWT; không tự gửi X-User-*, X-Organization-Id.
@baseUrl = http://localhost:8080
@organizerEmail = organizer@example.com
@organizerPassword = change-me
@memberEmail = user-without-org@example.com
@memberPassword = change-me
@eventId = 507f1f77bcf86cd799439012
@missingEventId = 507f1f77bcf86cd799439099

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

### Tạo sơ đồ gồm khu có ghế và khu GA
# Chuẩn bị: eventId thuộc tổ chức trong JWT. Tác động: tạo seat-map và các seat.
# Mong đợi: 201 SUCCESS, header Location trỏ tới sơ đồ mới.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "eventId": "{{eventId}}",
  "name": "Sơ đồ nhà hát chính",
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
POST {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "eventId": "{{eventId}}",
  "zones": []
}

### Event không thuộc tổ chức hiện tại
# Mong đợi: 404 ERR_NOT_FOUND.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "eventId": "{{missingEventId}}",
  "name": "Sơ đồ kiểm tra",
  "zones": [
    { "id": "ZONE_GA", "name": "GA", "color": "#4A90E2", "type": "GA", "capacity": 100 }
  ],
  "seats": []
}

### Zone GA có ghế cụ thể
# Mong đợi: 400 ERR_BUSINESS.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "eventId": "{{eventId}}",
  "name": "Dữ liệu sai",
  "zones": [
    { "id": "ZONE_GA", "name": "GA", "color": "#4A90E2", "type": "GA", "capacity": 100 }
  ],
  "seats": [ { "zoneId": "ZONE_GA", "row": "A", "col": 1, "label": "A1" } ]
}

### Trùng nhãn ghế
# Mong đợi: 400 ERR_BUSINESS.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "eventId": "{{eventId}}",
  "name": "Dữ liệu sai",
  "zones": [ { "id": "ZONE_VIP", "name": "VIP", "color": "#D4AF37", "type": "SEATED" } ],
  "seats": [
    { "zoneId": "ZONE_VIP", "row": "A", "col": 1, "label": "A1" },
    { "zoneId": "ZONE_VIP", "row": "A", "col": 2, "label": "A1" }
  ]
}

### Tài khoản không thuộc tổ chức hoặc không có vai trò ban tổ chức
# Mong đợi: 403 ERR_FORBIDDEN.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{memberToken}}
Content-Type: application/json

{
  "eventId": "{{eventId}}",
  "name": "Kiểm tra quyền",
  "zones": [
    { "id": "ZONE_GA", "name": "GA", "color": "#4A90E2", "type": "GA", "capacity": 100 }
  ],
  "seats": []
}

### Không có access token
# Mong đợi: 401 ERR_UNAUTHORIZED tại Gateway.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps
Content-Type: application/json

{
  "eventId": "{{eventId}}",
  "name": "Kiểm tra quyền",
  "zones": [
    { "id": "ZONE_GA", "name": "GA", "color": "#4A90E2", "type": "GA", "capacity": 100 }
  ],
  "seats": []
}

### Giả mạo X-Organization-Id của tổ chức khác
# Gateway xóa header này từ client và ghi đè bằng claim orgId trong JWT, nên header giả không có tác dụng.
# Mong đợi: tạo sơ đồ cho event của tổ chức trong JWT; event của tổ chức khác trả 404 ERR_NOT_FOUND.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{organizerToken}}
X-Organization-Id: 507f1f77bcf86cd799439099
Content-Type: application/json

{
  "eventId": "{{eventId}}",
  "name": "Kiểm tra quyền",
  "zones": [
    { "id": "ZONE_GA", "name": "GA", "color": "#4A90E2", "type": "GA", "capacity": 100 }
  ],
  "seats": []
}
