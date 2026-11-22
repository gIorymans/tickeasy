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

### Hàng đợi mặc định: mọi yêu cầu thay đổi pháp lý, cũ nhất trước
# Mong đợi 200, có 6 dòng ...0431 đến ...0436, không có yêu cầu đóng tổ chức ...0437
# (có thể kèm yêu cầu của seed khác, ví dụ ...0231 của seed-admin-workspace-data.sql).
# ...0431: overdue = true, changeType PAYOUT_ACCOUNT, changedFields bankCode, bankName, bankAccountNo, bankAccountHolder.
# ...0432: changeType REPRESENTATIVE. ...0435: changeType LEGAL_INFO.
# ...0436 APPROVED: slaDueAt null, changedFields ["address"] lấy từ lúc duyệt.
GET {{base}}
Authorization: Bearer {{adminToken}}

### Lọc chờ duyệt, chưa ai nhận
# Mong đợi 200, chỉ ...0431, ...0432, ...0434, ...0435.
GET {{base}}?status=PENDING&assignee=UNASSIGNED
Authorization: Bearer {{adminToken}}

### Lọc yêu cầu admin 2 đang giữ
# Mong đợi 200, chỉ ...0433 với assignee = Admin Pháp lý 2.
GET {{base}}?assignee=MINE
Authorization: Bearer {{admin2Token}}

### Tìm theo tên tổ chức
# Mong đợi 200, ...0432 và ...0434 (tổ chức Ariyana).
GET {{base}}?q=ariyana
Authorization: Bearer {{adminToken}}

### Tìm theo tiền tố mã số thuế
# Mong đợi 200, các yêu cầu thay đổi pháp lý của tổ chức ...0401 (...0431, ...0435, ...0436).
GET {{base}}?q=03154
Authorization: Bearer {{adminToken}}

### Lọc theo tổ chức, mới nhất trước
# Mong đợi 200, ...0435, ...0431, ...0436 theo thứ tự đó.
GET {{base}}?organizationId=00000000-0000-4000-8000-000000000401&sort=-submittedAt
Authorization: Bearer {{adminToken}}

### Khoảng ngày gửi sai thứ tự
# Mong đợi 400, ADMIN_ORG_CHANGE_TIME_RANGE_INVALID.
GET {{base}}?submittedFrom=2026-11-10T00:00:00Z&submittedTo=2026-11-01T00:00:00Z
Authorization: Bearer {{adminToken}}

### Sắp xếp không hỗ trợ
# Mong đợi 400, ADMIN_ORG_CHANGE_SORT_INVALID.
GET {{base}}?sort=legalName
Authorization: Bearer {{adminToken}}

### Tài khoản không có vai trò nền tảng
# Mong đợi 403, IDENTITY_PLATFORM_STAFF_REQUIRED.
GET {{base}}
Authorization: Bearer {{buyerToken}}
