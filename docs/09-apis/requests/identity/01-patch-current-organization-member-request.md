# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-test-data.sql (README.md mục 1); biến bên dưới trỏ vào dữ liệu seed.
@baseUrl = http://localhost:8080
@password = P@ssw0rd
@repToken = {{loginRep.response.body.data.accessToken}}
@managerToken = {{loginManager.response.body.data.accessToken}}
@eventManagerToken = {{loginEventManager.response.body.data.accessToken}}
@checkerMemberId = 00000000-0000-4000-8000-0000000000c4
@eventManagerMemberId = 00000000-0000-4000-8000-0000000000c3
@managerMemberId = 00000000-0000-4000-8000-0000000000c2
@repMemberId = 00000000-0000-4000-8000-0000000000c1
@otherOrgMemberId = 00000000-0000-4000-8000-0000000000d1
@missingMemberId = 00000000-0000-4000-8000-000000000999

### Đăng nhập: Người đại diện (ORG_MANAGER)
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginRep
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "rep@tickeasy.test",
  "password": "{{password}}"
}

### Đăng nhập: Quản lý tổ chức không phải người đại diện
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginManager
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "manager@tickeasy.test",
  "password": "{{password}}"
}

### Đăng nhập: Nhân viên quản lý sự kiện
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginEventManager
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "event-manager@tickeasy.test",
  "password": "{{password}}"
}

### Đổi CHECKIN_STAFF thành EVENT_MANAGER
# Mong đợi 200, data.roleCode = EVENT_MANAGER, isRepresentative = false.
PATCH {{baseUrl}}/api/v1/organizations/current/members/{{checkerMemberId}}
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{ "roleCode": "EVENT_MANAGER" }

### Đổi lại về CHECKIN_STAFF
# Mong đợi 200, data.roleCode = CHECKIN_STAFF.
PATCH {{baseUrl}}/api/v1/organizations/current/members/{{checkerMemberId}}
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{ "roleCode": "CHECKIN_STAFF" }

### Gửi lại cùng vai trò
# Mong đợi 200, dữ liệu không đổi (idempotent).
PATCH {{baseUrl}}/api/v1/organizations/current/members/{{checkerMemberId}}
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{ "roleCode": "CHECKIN_STAFF" }

### Nâng EVENT_MANAGER thành ORG_MANAGER
# Mong đợi 200, data.roleCode = ORG_MANAGER; phân công sự kiện của thành viên bị xóa.
# Gửi request kế tiếp để hạ lại.
PATCH {{baseUrl}}/api/v1/organizations/current/members/{{eventManagerMemberId}}
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{ "roleCode": "ORG_MANAGER" }

### Người đại diện hạ ORG_MANAGER khác
# Mong đợi 200, data.roleCode = EVENT_MANAGER.
PATCH {{baseUrl}}/api/v1/organizations/current/members/{{eventManagerMemberId}}
Authorization: Bearer {{repToken}}
Content-Type: application/json

{ "roleCode": "EVENT_MANAGER" }

### Quản lý thường hạ ORG_MANAGER khác
# Chuẩn bị: nâng eventManagerMemberId lên ORG_MANAGER bằng request ở trên.
# Mong đợi 403 ORG_REPRESENTATIVE_REQUIRED. Sau đó dùng repToken hạ lại.
PATCH {{baseUrl}}/api/v1/organizations/current/members/{{eventManagerMemberId}}
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{ "roleCode": "CHECKIN_STAFF" }

### Đổi vai trò người đại diện
# Mong đợi 409 ORG_MEMBER_REPRESENTATIVE_PROTECTED.
PATCH {{baseUrl}}/api/v1/organizations/current/members/{{repMemberId}}
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{ "roleCode": "EVENT_MANAGER" }

### Tự đổi vai trò của mình
# Mong đợi 409 ORG_MEMBER_SELF_MANAGEMENT_FORBIDDEN.
PATCH {{baseUrl}}/api/v1/organizations/current/members/{{managerMemberId}}
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{ "roleCode": "EVENT_MANAGER" }

### Vai trò không hợp lệ
# Mong đợi 400 ORG_ROLE_CODE_INVALID.
PATCH {{baseUrl}}/api/v1/organizations/current/members/{{checkerMemberId}}
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{ "roleCode": "PLATFORM_ADMIN" }

### Thiếu roleCode
# Mong đợi 400 ORG_ROLE_CODE_INVALID.
PATCH {{baseUrl}}/api/v1/organizations/current/members/{{checkerMemberId}}
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{}

### Không phải ORG_MANAGER
# Mong đợi 403 ERR_FORBIDDEN.
PATCH {{baseUrl}}/api/v1/organizations/current/members/{{checkerMemberId}}
Authorization: Bearer {{eventManagerToken}}
Content-Type: application/json

{ "roleCode": "EVENT_MANAGER" }

### Thành viên tổ chức khác
# Mong đợi 404 ORG_MEMBER_NOT_FOUND, không tiết lộ dữ liệu tổ chức khác.
PATCH {{baseUrl}}/api/v1/organizations/current/members/{{otherOrgMemberId}}
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{ "roleCode": "EVENT_MANAGER" }

### Không tồn tại
# Mong đợi 404 ORG_MEMBER_NOT_FOUND.
PATCH {{baseUrl}}/api/v1/organizations/current/members/{{missingMemberId}}
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{ "roleCode": "EVENT_MANAGER" }

### Sai UUID
# Mong đợi 400 ERR_REQUEST_PARAMETER_TYPE_INVALID.
PATCH {{baseUrl}}/api/v1/organizations/current/members/not-a-uuid
Authorization: Bearer {{managerToken}}
Content-Type: application/json

{ "roleCode": "EVENT_MANAGER" }

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED.
PATCH {{baseUrl}}/api/v1/organizations/current/members/{{checkerMemberId}}
Content-Type: application/json

{ "roleCode": "EVENT_MANAGER" }
