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
@eventId = 00000000-0000-4000-8000-000000000015
@assignedDeleteEventId = 00000000-0000-4000-8000-000000000016
@previouslyApprovedDraftId = 00000000-0000-4000-8000-000000000017
@readOnlyEventId = 00000000-0000-4000-8000-000000000012
@unassignedEventId = 00000000-0000-4000-8000-000000000013
@otherOrgEventId = 00000000-0000-4000-8000-000000000018
@missingEventId = 00000000-0000-4000-8000-000000000099
@categoryId = 507f1f77bcf86cd799439001
@seatMapId = 507f1f77bcf86cd799439023
@lockedSeatMapId = 507f1f77bcf86cd799439014
@otherOrgSeatMapId = 507f1f77bcf86cd799439015
@missingSeatMapId = 507f1f77bcf86cd799439099
# Dùng nháp chưa từng duyệt dành riêng cho xóa. Không nhầm DELETE với hủy sự kiện/hoàn tiền.
@approvedEventId = 00000000-0000-4000-8000-000000000014
# Concurrency không xác minh được bằng một request; compare-and-set thất bại trả 409 CATALOG_EVENT_CONCURRENT_UPDATE.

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

### Xóa mềm nháp
# Tác động: đặt deletedAt, giữ document và dữ liệu con để truy vết. Mong đợi 200 SUCCESS, không có data.
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}
Authorization: Bearer {{accessToken}}

### Gửi lại sau khi xóa
# Chạy sau request trên. Mong đợi 404 CATALOG_EVENT_NOT_FOUND, không tạo tác động thêm.
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}
Authorization: Bearer {{accessToken}}

### Event đã duyệt
# Mong đợi 409 CATALOG_EVENT_STATE_CONFLICT; không xóa hay hủy.
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{approvedEventId}}
Authorization: Bearer {{accessToken}}

### Nháp đã từng có approval
# Nháp riêng đã có firstApprovedAt/feeLockedAt; mong đợi 409 CATALOG_EVENT_STATE_CONFLICT.
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{previouslyApprovedDraftId}}
Authorization: Bearer {{accessToken}}

### Nhân viên được gán xóa nháp khác
# Nháp riêng đã gán cho EVENT_MANAGER; tác động: xóa mềm. Mong đợi 200 SUCCESS, không có data.
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{assignedDeleteEventId}}
Authorization: Bearer {{eventManagerToken}}

### Nhân viên chưa được gán
# Mong đợi 403 ERR_FORBIDDEN.
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{unassignedEventId}}
Authorization: Bearer {{eventManagerToken}}

### Soát vé không được xóa
# Mong đợi 403 ERR_FORBIDDEN.
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{readOnlyEventId}}
Authorization: Bearer {{checkerToken}}

### Khác tổ chức
# Mong đợi 404 CATALOG_EVENT_NOT_FOUND.
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{otherOrgEventId}}
Authorization: Bearer {{accessToken}}

### Sai ID
# Mong đợi 400 CATALOG_EVENT_ID_INVALID.
DELETE {{baseUrl}}/api/v1/organizations/current/events/not-a-uuid
Authorization: Bearer {{accessToken}}

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED.
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}
