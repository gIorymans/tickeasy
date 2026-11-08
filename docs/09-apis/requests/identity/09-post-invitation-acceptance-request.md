# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-test-data.sql (README.md mục 1); biến bên dưới trỏ vào dữ liệu seed.
@baseUrl = http://localhost:8080
@password = P@ssw0rd
@inviteeToken = {{loginInvitee.response.body.data.accessToken}}
@otherToken = {{loginOther.response.body.data.accessToken}}
@invitationToken = seed-invitee-pending
@expiredToken = seed-invitee-expired
@revokedToken = seed-invitee-revoked
@otherOrgToken = seed-invitee-other-org

### Đăng nhập: Người được mời (chưa thuộc tổ chức)
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginInvitee
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "invitee@tickeasy.test",
  "password": "{{password}}"
}

### Đăng nhập: Người dùng khác không được mời
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginOther
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "other-user@tickeasy.test",
  "password": "{{password}}"
}

### Sai email người được mời
# Mong đợi 403 ORG_INVITATION_EMAIL_MISMATCH.
POST {{baseUrl}}/api/v1/invitations/{{invitationToken}}/acceptance
Authorization: Bearer {{otherToken}}

### Lời mời hết hạn
# Mong đợi 410 ORG_INVITATION_EXPIRED.
POST {{baseUrl}}/api/v1/invitations/{{expiredToken}}/acceptance
Authorization: Bearer {{inviteeToken}}

### Lời mời đã thu hồi
# Mong đợi 410 ORG_INVITATION_REVOKED.
POST {{baseUrl}}/api/v1/invitations/{{revokedToken}}/acceptance
Authorization: Bearer {{inviteeToken}}

### Token không tồn tại
# Mong đợi 404 ORG_INVITATION_NOT_FOUND.
POST {{baseUrl}}/api/v1/invitations/this-token-does-not-exist/acceptance
Authorization: Bearer {{inviteeToken}}

### Người được mời chấp nhận
# Mong đợi 200, data.status = ACCEPTED, data.membershipId, data.roleCode, data.joinedAt.
# GET /api/v1/memberships/current của invitee trả tổ chức mới.
POST {{baseUrl}}/api/v1/invitations/{{invitationToken}}/acceptance
Authorization: Bearer {{inviteeToken}}

### Chấp nhận lại
# Mong đợi 409 ORG_INVITATION_ALREADY_RESPONDED.
POST {{baseUrl}}/api/v1/invitations/{{invitationToken}}/acceptance
Authorization: Bearer {{inviteeToken}}

### Đang thuộc tổ chức khác
# invitee vừa gia nhập ở trên. Mong đợi 409 ORG_INVITATION_ACCOUNT_IN_ORGANIZATION.
POST {{baseUrl}}/api/v1/invitations/{{otherOrgToken}}/acceptance
Authorization: Bearer {{inviteeToken}}

### Thiếu token đăng nhập
# Mong đợi 401 ERR_UNAUTHORIZED.
# Giới hạn: người có hồ sơ BTC đang xử lý nhận 409 ORG_INVITATION_ACCOUNT_HAS_APPLICATION;
# hai lần chấp nhận đồng thời của cùng tài khoản bị khóa hàng account nên chỉ một thành công.
POST {{baseUrl}}/api/v1/invitations/{{invitationToken}}/acceptance
