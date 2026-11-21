# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-organization-change-requests-data.sql (README.md mục 1), cần migration V009.
@baseUrl = http://localhost:8080
@password = P@ssw0rd
@base = {{baseUrl}}/api/v1/admin/organization-change-requests
@adminToken = {{loginAdmin.response.body.data.accessToken}}
@buyerToken = {{loginBuyer.response.body.data.accessToken}}

### Đăng nhập: Quản lý nền tảng 1 (oc-admin, ...0411)
# @name loginAdmin
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "oc-admin@tickeasy.test",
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

### Chi tiết yêu cầu đổi tài khoản nhận tiền
# Mong đợi 200: current.bankAccountNo "*********4567", proposed.bankAccountNo "*********1098",
# proposed.taxCode bằng current.taxCode, các trường không đổi (legalName, address...) giống nhau ở hai cột,
# changeType PAYOUT_ACCOUNT, documentTypes ["SUPPORTING_DOCUMENT_1"], requester.representative = true, reason có nội dung.
GET {{base}}/00000000-0000-4000-8000-000000000431
Authorization: Bearer {{adminToken}}

### Chi tiết yêu cầu đổi người đại diện do cựu đại diện gửi
# Mong đợi 200: changeType REPRESENTATIVE, proposed.idCardNumber "********9999",
# documentTypes ["ID_CARD_FRONT", "ID_CARD_BACK"], requester.representative = false (duyệt sẽ bị chặn).
GET {{base}}/00000000-0000-4000-8000-000000000432
Authorization: Bearer {{adminToken}}

### Xem giấy tờ mới của yêu cầu (15-post-admin-document-views)
# Mong đợi 200, URL ký sẵn cho ID_CARD_FRONT và ID_CARD_BACK (trùng documentTypes ở trên); nhật ký có DOCUMENT_VIEWED.
POST {{baseUrl}}/api/v1/admin/document-views
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "recordType": "ORGANIZATION_CHANGE_REQUEST",
  "recordId": "00000000-0000-4000-8000-000000000432"
}

### Yêu cầu đóng tổ chức không thuộc nhóm API này
# Mong đợi 404, ADMIN_ORG_CHANGE_NOT_FOUND.
GET {{base}}/00000000-0000-4000-8000-000000000437
Authorization: Bearer {{adminToken}}

### Id không tồn tại
# Mong đợi 404, ADMIN_ORG_CHANGE_NOT_FOUND.
GET {{base}}/00000000-0000-4000-8000-000000000999
Authorization: Bearer {{adminToken}}

### Tài khoản không có vai trò nền tảng
# Mong đợi 403, IDENTITY_PLATFORM_STAFF_REQUIRED.
GET {{base}}/00000000-0000-4000-8000-000000000431
Authorization: Bearer {{buyerToken}}
