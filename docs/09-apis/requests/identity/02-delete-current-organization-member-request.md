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

### Không phải ORG_MANAGER
# Mong đợi 403 ERR_FORBIDDEN.
DELETE {{baseUrl}}/api/v1/organizations/current/members/{{checkerMemberId}}
Authorization: Bearer {{eventManagerToken}}

### Gỡ người đại diện
# Mong đợi 409 ORG_MEMBER_REPRESENTATIVE_PROTECTED.
DELETE {{baseUrl}}/api/v1/organizations/current/members/{{repMemberId}}
Authorization: Bearer {{managerToken}}

### Tự gỡ chính mình
# Mong đợi 409 ORG_MEMBER_SELF_MANAGEMENT_FORBIDDEN; tự rời dùng DELETE /api/v1/memberships/current.
DELETE {{baseUrl}}/api/v1/organizations/current/members/{{managerMemberId}}
Authorization: Bearer {{managerToken}}

### Quản lý thường gỡ ORG_MANAGER khác
# Chuẩn bị: nâng eventManagerMemberId lên ORG_MANAGER (file 01).
# Mong đợi 403 ORG_REPRESENTATIVE_REQUIRED.
DELETE {{baseUrl}}/api/v1/organizations/current/members/{{eventManagerMemberId}}
Authorization: Bearer {{managerToken}}

### Gỡ nhân viên soát vé
# Mong đợi 200, data.membershipId và data.leftAt. Membership chuyển IN_ACTIVE, phân công sự kiện bị xóa.
DELETE {{baseUrl}}/api/v1/organizations/current/members/{{checkerMemberId}}
Authorization: Bearer {{managerToken}}

### Gỡ lại thành viên đã gỡ
# Mong đợi 404 ORG_MEMBER_NOT_FOUND.
DELETE {{baseUrl}}/api/v1/organizations/current/members/{{checkerMemberId}}
Authorization: Bearer {{managerToken}}

### Người đại diện gỡ ORG_MANAGER khác
# Mong đợi 200. Gửi sau cùng vì manager mất quyền; chạy lại seed trong README để khôi phục.
DELETE {{baseUrl}}/api/v1/organizations/current/members/{{managerMemberId}}
Authorization: Bearer {{repToken}}

### Thành viên tổ chức khác
# Mong đợi 404 ORG_MEMBER_NOT_FOUND.
DELETE {{baseUrl}}/api/v1/organizations/current/members/{{otherOrgMemberId}}
Authorization: Bearer {{repToken}}

### Không tồn tại
# Mong đợi 404 ORG_MEMBER_NOT_FOUND.
DELETE {{baseUrl}}/api/v1/organizations/current/members/{{missingMemberId}}
Authorization: Bearer {{repToken}}

### Sai UUID
# Mong đợi 400 ERR_REQUEST_PARAMETER_TYPE_INVALID.
DELETE {{baseUrl}}/api/v1/organizations/current/members/not-a-uuid
Authorization: Bearer {{repToken}}

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED.
DELETE {{baseUrl}}/api/v1/organizations/current/members/{{checkerMemberId}}
