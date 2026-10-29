# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
@baseUrl = http://localhost:8080
@organizerEmail = org@tickeasy.test
@organizerPassword = P@ssw0rd
@eventManagerEmail = event-manager@tickeasy.test
@checkerEmail = checker@tickeasy.test
@memberEmail = user@tickeasy.test
@memberPassword = P@ssw0rd
@accessToken = {{loginOrganizer.response.body.data.accessToken}}
@eventManagerToken = {{loginEventManager.response.body.data.accessToken}}
@checkerToken = {{loginChecker.response.body.data.accessToken}}
@otherRoleToken = {{loginMember.response.body.data.accessToken}}
@eventId = 00000000-0000-4000-8000-000000000012
@unassignedEventId = 00000000-0000-4000-8000-000000000013
@otherOrgEventId = 00000000-0000-4000-8000-000000000018
@missingEventId = 00000000-0000-4000-8000-000000000099
@categoryId = 507f1f77bcf86cd799439001
@seatMapId = 507f1f77bcf86cd799439023
@lockedSeatMapId = 507f1f77bcf86cd799439014
@otherOrgSeatMapId = 507f1f77bcf86cd799439015
@missingSeatMapId = 507f1f77bcf86cd799439099
# eventId dùng cho sửa phải là dữ liệu thủ công. Đặt approvedEventId là event đã duyệt thật.
@approvedEventId = 00000000-0000-4000-8000-000000000014
# Request đơn lẻ không chứng minh concurrency; 409 CATALOG_EVENT_CONCURRENT_UPDATE chỉ khi snapshot thay đổi giữa đọc và ghi.

### Đăng nhập quản lý tổ chức
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginOrganizer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{organizerEmail}}",
  "password": "{{organizerPassword}}"
}

### Đăng nhập nhân viên quản lý sự kiện
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginEventManager
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{eventManagerEmail}}",
  "password": "{{organizerPassword}}"
}

### Đăng nhập nhân viên soát vé
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginChecker
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{checkerEmail}}",
  "password": "{{organizerPassword}}"
}

### Đăng nhập người mua vé không thuộc tổ chức
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginMember
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{memberEmail}}",
  "password": "{{memberPassword}}"
}

### Sửa mô tả và xóa danh sách FAQ
# Tác động: thay description và faqs. Mong đợi 200. Field không gửi được giữ nguyên.
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "description": {
    "vi": "Mô tả đã sửa",
    "en": "Updated description"
  },
  "faqs": []
}

### Sửa nháp được gán
# EVENT_MANAGER được gán eventId; tác động: đổi tên nháp chưa duyệt. Mong đợi 200.
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}
Authorization: Bearer {{eventManagerToken}}
Content-Type: application/json

{
  "name": {
    "vi": "Tên nháp mới",
    "en": "New draft name"
  }
}

### Sửa tên đã duyệt
# approvedEventId đã được duyệt; mong đợi 409 CATALOG_EVENT_REVIEW_REQUIRED, không đổi dữ liệu.
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{approvedEventId}}
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "name": {
    "vi": "Tên cần duyệt lại",
    "en": "Name requiring review"
  }
}

### Sửa nội dung đã duyệt
# Tác động: description/FAQ hiệu lực ngay trên event APPROVED hoặc PUBLISHED. Mong đợi 200.
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{approvedEventId}}
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "description": {
    "vi": "Mô tả đã sửa",
    "en": "Updated description"
  },
  "faqs": []
}

### Body rỗng
# Mong đợi 400 CATALOG_EVENT_INPUT_INVALID.
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{}

### Null không phải xóa field
# Mong đợi 400 CATALOG_EVENT_INPUT_INVALID.
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "description": null
}

### Sai kiểu FAQ
# Mong đợi 400 CATALOG_EVENT_INPUT_INVALID.
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "faqs": {}
}

### Thiếu bản dịch
# Mong đợi 400 CATALOG_EVENT_INPUT_INVALID.
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "description": {
    "vi": "Thiếu en"
  }
}

### Field thuộc API khác
# Mong đợi 400 CATALOG_EVENT_FIELD_NOT_ALLOWED.
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "saleStartAt": "2026-11-01T00:00:00Z"
}

### Không được gán
# unassignedEventId cùng org, chưa gán. Mong đợi 403 ERR_FORBIDDEN.
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{unassignedEventId}}
Authorization: Bearer {{eventManagerToken}}
Content-Type: application/json

{
  "description": {
    "vi": "Mô tả đã sửa",
    "en": "Updated description"
  },
  "faqs": []
}

### Soát vé chỉ đọc
# Mong đợi 403 ERR_FORBIDDEN.
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}
Authorization: Bearer {{checkerToken}}
Content-Type: application/json

{
  "description": {
    "vi": "Mô tả đã sửa",
    "en": "Updated description"
  },
  "faqs": []
}

### Không tồn tại
# Mong đợi 404 CATALOG_EVENT_NOT_FOUND.
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{missingEventId}}
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "description": {
    "vi": "Mô tả đã sửa",
    "en": "Updated description"
  },
  "faqs": []
}

### Sai ID
# Mong đợi 400 CATALOG_EVENT_ID_INVALID.
PATCH {{baseUrl}}/api/v1/organizations/current/events/invalid
Authorization: Bearer {{accessToken}}
Content-Type: application/json

{
  "description": {
    "vi": "Mô tả đã sửa",
    "en": "Updated description"
  },
  "faqs": []
}

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED.
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}
Content-Type: application/json

{
  "description": {
    "vi": "Mô tả đã sửa",
    "en": "Updated description"
  },
  "faqs": []
}
