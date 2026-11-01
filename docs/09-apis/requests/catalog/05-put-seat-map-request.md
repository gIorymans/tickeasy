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
@seatMapId = 507f1f77bcf86cd799439033
@lockedSeatMapId = 507f1f77bcf86cd799439014
@otherOrgSeatMapId = 507f1f77bcf86cd799439015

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
# Mong đợi: 400 CATALOG_SEAT_MAP_NAME_REQUIRED.
PUT {{baseUrl}}/api/v1/organizations/current/seat-maps/{{seatMapId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "name": "",
  "zones": []
}

### Sơ đồ đã khóa
# Chuẩn bị: lockedSeatMapId có isLocked = true. Tác động: không cập nhật.
# Mong đợi: 400 CATALOG_SEAT_MAP_LOCKED.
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
# Mong đợi: 400 CATALOG_SEAT_MAP_ID_INVALID.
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
# Mong đợi: 404 CATALOG_SEAT_MAP_NOT_FOUND; không truy cập được dữ liệu của tổ chức khác.
PUT {{baseUrl}}/api/v1/organizations/current/seat-maps/{{otherOrgSeatMapId}}
Authorization: Bearer {{organizerToken}}
X-Organization-Id: 00000000-0000-0000-0000-000000000099
Content-Type: application/json

{
  "name": "Kiểm tra quyền",
  "zones": [
    { "id": "ZONE_GA", "name": "GA", "color": "#4A90E2", "type": "GA", "capacity": 100 }
  ],
  "seats": []
}
