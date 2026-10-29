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
@eventId = 00000000-0000-4000-8000-000000000012
@missingEventId = 00000000-0000-4000-8000-000000000099
@otherOrgEventId = 00000000-0000-4000-8000-000000000018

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
# Mong đợi: 400 CATALOG_SEAT_MAP_NAME_REQUIRED.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "eventId": "{{eventId}}",
  "zones": []
}

### Event không tồn tại
# Mong đợi: 404 CATALOG_EVENT_NOT_FOUND.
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
# Mong đợi: 400 CATALOG_SEAT_ZONE_INVALID.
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
# Mong đợi: 400 CATALOG_SEAT_LABEL_DUPLICATED.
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
# Mong đợi: 404 CATALOG_EVENT_NOT_FOUND; header giả không cho phép tạo sơ đồ trên event khác tổ chức.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{organizerToken}}
X-Organization-Id: 00000000-0000-0000-0000-000000000099
Content-Type: application/json

{
  "eventId": "{{otherOrgEventId}}",
  "name": "Kiểm tra quyền",
  "zones": [
    { "id": "ZONE_GA", "name": "GA", "color": "#4A90E2", "type": "GA", "capacity": 100 }
  ],
  "seats": []
}

### Event ID sai định dạng
# Mong đợi: 400 CATALOG_EVENT_ID_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "eventId": "not-a-uuid",
  "name": "Test",
  "zones": [
    {
      "id": "ZONE_GA",
      "name": "GA",
      "color": "#4A90E2",
      "type": "GA",
      "capacity": 100
    }
  ],
  "seats": []
}

### Thiếu event ID
# Mong đợi: 400 CATALOG_EVENT_ID_REQUIRED.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "name": "Test",
  "zones": [
    {
      "id": "ZONE_GA",
      "name": "GA",
      "color": "#4A90E2",
      "type": "GA",
      "capacity": 100
    }
  ],
  "seats": []
}

### Danh sách zone rỗng
# Mong đợi: 400 CATALOG_ZONES_REQUIRED.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "eventId": "{{eventId}}",
  "name": "Test",
  "zones": [],
  "seats": []
}

### Zone null
# Mong đợi: 400 CATALOG_ZONE_REQUIRED.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "eventId": "{{eventId}}",
  "name": "Test",
  "zones": [
    null
  ],
  "seats": []
}

### Zone ID sai định dạng
# Mong đợi: 400 CATALOG_ZONE_ID_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "eventId": "{{eventId}}",
  "name": "Test",
  "zones": [
    {
      "id": "ZONE GA",
      "name": "GA",
      "color": "#4A90E2",
      "type": "GA",
      "capacity": 100
    }
  ],
  "seats": []
}

### Trùng ID zone
# Mong đợi: 400 CATALOG_ZONE_ID_DUPLICATED.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "eventId": "{{eventId}}",
  "name": "Test",
  "zones": [
    {
      "id": "ZONE_GA",
      "name": "GA",
      "color": "#4A90E2",
      "type": "GA",
      "capacity": 100
    },
    {
      "id": "ZONE_GA",
      "name": "GA",
      "color": "#4A90E2",
      "type": "GA",
      "capacity": 100
    }
  ],
  "seats": []
}

### Màu zone không hợp lệ
# Mong đợi: 400 CATALOG_ZONE_COLOR_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "eventId": "{{eventId}}",
  "name": "Test",
  "zones": [
    {
      "id": "ZONE_GA",
      "name": "GA",
      "color": "#ZZZZZZ",
      "type": "GA",
      "capacity": 100
    }
  ],
  "seats": []
}

### Loại zone không hợp lệ
# Mong đợi: 400 CATALOG_ZONE_TYPE_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "eventId": "{{eventId}}",
  "name": "Test",
  "zones": [
    {
      "id": "ZONE_GA",
      "name": "GA",
      "color": "#4A90E2",
      "type": "VIP",
      "capacity": 100
    }
  ],
  "seats": []
}

### Capacity GA không hợp lệ
# Mong đợi: 400 CATALOG_GA_CAPACITY_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "eventId": "{{eventId}}",
  "name": "Test",
  "zones": [
    {
      "id": "ZONE_GA",
      "name": "GA",
      "color": "#4A90E2",
      "type": "GA",
      "capacity": 0
    }
  ],
  "seats": []
}

### Zone SEATED không được khai báo capacity
# Mong đợi: 400 CATALOG_SEATED_CAPACITY_NOT_ALLOWED.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "eventId": "{{eventId}}",
  "name": "Test",
  "zones": [
    {
      "id": "ZONE_VIP",
      "name": "VIP",
      "color": "#D4AF37",
      "type": "SEATED",
      "capacity": 1
    }
  ],
  "seats": [
    {
      "zoneId": "ZONE_VIP",
      "row": "A",
      "col": 1,
      "label": "A1"
    }
  ]
}

### Zone SEATED không có ghế
# Mong đợi: 400 CATALOG_SEATED_ZONE_EMPTY.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "eventId": "{{eventId}}",
  "name": "Test",
  "zones": [
    {
      "id": "ZONE_VIP",
      "name": "VIP",
      "color": "#D4AF37",
      "type": "SEATED"
    }
  ],
  "seats": []
}

### Ghế null
# Mong đợi: 400 CATALOG_SEAT_REQUIRED.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "eventId": "{{eventId}}",
  "name": "Test",
  "zones": [
    {
      "id": "ZONE_VIP",
      "name": "VIP",
      "color": "#D4AF37",
      "type": "SEATED"
    }
  ],
  "seats": [
    null
  ]
}

### Cột ghế không hợp lệ
# Mong đợi: 400 CATALOG_SEAT_COLUMN_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "eventId": "{{eventId}}",
  "name": "Test",
  "zones": [
    {
      "id": "ZONE_VIP",
      "name": "VIP",
      "color": "#D4AF37",
      "type": "SEATED"
    }
  ],
  "seats": [
    {
      "zoneId": "ZONE_VIP",
      "row": "A",
      "col": 0,
      "label": "A1"
    }
  ]
}

### Trùng vị trí ghế
# Mong đợi: 400 CATALOG_SEAT_POSITION_DUPLICATED.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "eventId": "{{eventId}}",
  "name": "Test",
  "zones": [
    {
      "id": "ZONE_VIP",
      "name": "VIP",
      "color": "#D4AF37",
      "type": "SEATED"
    }
  ],
  "seats": [
    {
      "zoneId": "ZONE_VIP",
      "row": "A",
      "col": 1,
      "label": "A1"
    },
    {
      "zoneId": "ZONE_VIP",
      "row": "A",
      "col": 1,
      "label": "A2"
    }
  ]
}

### Body sai kiểu dữ liệu
# Mong đợi: 400 CATALOG_REQUEST_BODY_INVALID.
POST {{baseUrl}}/api/v1/organizations/current/seat-maps
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{
  "eventId": "{{eventId}}",
  "name": "Test",
  "zones": [
    {
      "id": "ZONE_VIP",
      "name": "VIP",
      "color": "#D4AF37",
      "type": "SEATED"
    }
  ],
  "seats": [
    {
      "zoneId": "ZONE_VIP",
      "row": "A",
      "col": "not-a-number",
      "label": "A1"
    }
  ]
}
