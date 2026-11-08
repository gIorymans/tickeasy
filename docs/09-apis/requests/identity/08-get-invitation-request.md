# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-test-data.sql (README.md mục 1); biến bên dưới trỏ vào dữ liệu seed.
@baseUrl = http://localhost:8080
@password = P@ssw0rd
@invitationToken = seed-invitee-pending
@expiredToken = seed-invitee-expired
@revokedToken = seed-invitee-revoked

### Xem lời mời không cần đăng nhập
# Mong đợi 200, data.organizationName, data.roleCode, data.invitedByName, data.email,
# data.status = PENDING, data.expiresAt.
GET {{baseUrl}}/api/v1/invitations/{{invitationToken}}

### Lời mời hết hạn
# Mong đợi 200, data.status = EXPIRED để giao diện báo hết hạn.
GET {{baseUrl}}/api/v1/invitations/{{expiredToken}}

### Lời mời đã thu hồi
# Mong đợi 200, data.status = REVOKED.
GET {{baseUrl}}/api/v1/invitations/{{revokedToken}}

### Token không tồn tại hoặc đã thay bằng lần gửi lại
# Mong đợi 404 ORG_INVITATION_NOT_FOUND.
GET {{baseUrl}}/api/v1/invitations/this-token-does-not-exist
