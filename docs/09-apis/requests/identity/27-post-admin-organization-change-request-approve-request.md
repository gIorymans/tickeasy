# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-organization-change-requests-data.sql (README.md mục 1), cần migration V009.
@baseUrl = http://localhost:8080
@password = P@ssw0rd
@base = {{baseUrl}}/api/v1/admin/organization-change-requests
@adminToken = {{loginAdmin.response.body.data.accessToken}}
@admin2Token = {{loginAdmin2.response.body.data.accessToken}}
@buyerToken = {{loginBuyer.response.body.data.accessToken}}

### Đăng nhập: Quản lý nền tảng 1 (oc-admin, ...0411)
# @name loginAdmin
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "oc-admin@tickeasy.test",
  "password": "{{password}}"
}

### Đăng nhập: Quản lý nền tảng 2 (oc-admin-2, ...0412, đang xử lý yêu cầu ...0433)
# @name loginAdmin2
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "oc-admin-2@tickeasy.test",
  "password": "{{password}}"
}

### Đăng nhập: Người mua vé
# @name loginBuyer
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "oc-buyer@tickeasy.test",
  "password": "{{password}}"
}

### Duyệt khi chưa nhận xử lý
# Mong đợi 409, ADMIN_ORG_CHANGE_INVALID_STATE.
POST {{base}}/00000000-0000-4000-8000-000000000431/approve
Authorization: Bearer {{adminToken}}

### Duyệt yêu cầu admin khác đang giữ
# Mong đợi 409, ADMIN_ORG_CHANGE_CLAIM_REQUIRED.
POST {{base}}/00000000-0000-4000-8000-000000000433/approve
Authorization: Bearer {{adminToken}}

### Duyệt yêu cầu của tổ chức đã đóng
# Mong đợi 409, ADMIN_ORG_CHANGE_ORGANIZATION_UNAVAILABLE; yêu cầu vẫn REVIEWING.
POST {{base}}/00000000-0000-4000-8000-000000000433/approve
Authorization: Bearer {{admin2Token}}

### Chuẩn bị: nhận yêu cầu do cựu đại diện gửi
POST {{base}}/00000000-0000-4000-8000-000000000432/claim
Authorization: Bearer {{adminToken}}

### Duyệt khi người gửi không còn là Người đại diện
# Mong đợi 409, ADMIN_ORG_CHANGE_REQUESTER_NOT_REPRESENTATIVE;
# tổ chức ...0402 giữ nguyên người đại diện pháp luật Trần Hữu Nam, yêu cầu vẫn REVIEWING.
POST {{base}}/00000000-0000-4000-8000-000000000432/approve
Authorization: Bearer {{adminToken}}

### Chuẩn bị: nhận yêu cầu đổi tài khoản nhận tiền
POST {{base}}/00000000-0000-4000-8000-000000000431/claim
Authorization: Bearer {{adminToken}}

### Duyệt đổi tài khoản nhận tiền
# Mong đợi 200, status APPROVED, assignee null, lastReviewer = Admin Pháp lý 1, changedFields 4 trường ngân hàng.
# Ghi cùng một transaction (kiểm tra bằng SQL bên dưới):
# - organizations ...0401: bank_code MB, bank_name và bank_account_holder mới, version tăng;
#   24-get chi tiết trả current.bankAccountNo "*********1098".
# - outbox_events có ORGANIZATION_LEGAL_CHANGE_APPROVED: payoutAccountChanged true,
#   managerEmails gồm oc-rep@tickeasy.test và oc-manager@tickeasy.test, không chứa số tài khoản.
# - admin_audit_logs có APPROVED, metadata changedFields và payoutAccountChanged.
POST {{base}}/00000000-0000-4000-8000-000000000431/approve
Authorization: Bearer {{adminToken}}

### Duyệt lại yêu cầu đã duyệt
# Mong đợi 409, ADMIN_ORG_CHANGE_INVALID_STATE.
POST {{base}}/00000000-0000-4000-8000-000000000431/approve
Authorization: Bearer {{adminToken}}

### Chi tiết sau khi duyệt
# Mong đợi 200: current và proposed trùng nhau, changedFields vẫn là 4 trường ngân hàng (lưu lúc duyệt).
GET {{base}}/00000000-0000-4000-8000-000000000431
Authorization: Bearer {{adminToken}}

### Tài khoản không có vai trò nền tảng
# Mong đợi 403, IDENTITY_PLATFORM_STAFF_REQUIRED.
POST {{base}}/00000000-0000-4000-8000-000000000435/approve
Authorization: Bearer {{buyerToken}}

# Kiểm tra dữ liệu sau khi duyệt (psql trên database identity):
#   SELECT bank_code, bank_name, bank_account_holder, version FROM organizations
#    WHERE id = '00000000-0000-4000-8000-000000000401';
#   SELECT event_type, payload FROM outbox_events
#    WHERE aggregate_id = '00000000-0000-4000-8000-000000000401' ORDER BY created_at DESC LIMIT 1;
#   SELECT action, note, metadata FROM admin_audit_logs
#    WHERE target_id = '00000000-0000-4000-8000-000000000431' ORDER BY created_at;
