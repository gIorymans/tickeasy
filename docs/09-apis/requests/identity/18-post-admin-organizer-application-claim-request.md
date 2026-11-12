# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-organizer-applications-data.sql (README.md mục 1), cần migration V007.
@baseUrl = http://localhost:8080
@password = P@ssw0rd
@base = {{baseUrl}}/api/v1/admin/organizer-applications
@adminToken = {{loginAdmin.response.body.data.accessToken}}
@admin2Token = {{loginAdmin2.response.body.data.accessToken}}
@buyerToken = {{loginBuyer.response.body.data.accessToken}}

### Đăng nhập: Quản lý nền tảng 1 (oa-admin, ...0311)
# @name loginAdmin
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "oa-admin@tickeasy.test",
  "password": "{{password}}"
}

### Đăng nhập: Quản lý nền tảng 2 (oa-admin-2, ...0312, đang xử lý hồ sơ ...0303)
# @name loginAdmin2
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "oa-admin-2@tickeasy.test",
  "password": "{{password}}"
}

### Đăng nhập: Người mua vé
# @name loginBuyer
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "oa-buyer@tickeasy.test",
  "password": "{{password}}"
}

### Nhận xử lý hồ sơ chờ duyệt
# Mong đợi 200, status REVIEWING, assignee = Admin Duyệt 1, claimedAt mới.
# 14-get-admin-audit-logs với targetId ...0302 có mục CLAIMED.
POST {{base}}/00000000-0000-4000-8000-000000000302/claim
Authorization: Bearer {{adminToken}}

### Nhận lại hồ sơ mình đang giữ
# Mong đợi 200, không đổi gì, không ghi thêm nhật ký.
POST {{base}}/00000000-0000-4000-8000-000000000302/claim
Authorization: Bearer {{adminToken}}

### Admin 2 nhận hồ sơ admin 1 đang giữ
# Mong đợi 409, ADMIN_ORG_APP_ALREADY_CLAIMED.
POST {{base}}/00000000-0000-4000-8000-000000000302/claim
Authorization: Bearer {{admin2Token}}

### Hồ sơ đã kết thúc
# Mong đợi 409, ADMIN_ORG_APP_INVALID_STATE.
POST {{base}}/00000000-0000-4000-8000-000000000306/claim
Authorization: Bearer {{adminToken}}

### Hồ sơ DRAFT
# Mong đợi 404, ADMIN_ORG_APP_NOT_FOUND.
POST {{base}}/00000000-0000-4000-8000-000000000305/claim
Authorization: Bearer {{adminToken}}

### Tài khoản không có vai trò nền tảng
# Mong đợi 403, IDENTITY_PLATFORM_STAFF_REQUIRED.
POST {{base}}/00000000-0000-4000-8000-000000000301/claim
Authorization: Bearer {{buyerToken}}

### Tranh chấp claim (optimistic lock trên organizations.version)
# REST Client gửi tuần tự; dùng Git Bash với access token của hai admin ($T1, $T2):
#   for t in $T1 $T2 $T1 $T2 $T1 $T2; do curl -s -o /dev/null -w "%{http_code} " -X POST \
#     -H "Authorization: Bearer $t" \
#     http://localhost:8080/api/v1/admin/organizer-applications/00000000-0000-4000-8000-000000000301/claim & done; wait
# Mong đợi đúng một admin thắng: mọi request của admin kia trả 409 ADMIN_ORG_APP_ALREADY_CLAIMED và
# nhật ký chỉ có một mục CLAIMED. Request trùng của chính admin thắng nhận 200 nếu đọc sau khi claim
# commit, hoặc 409 nếu đọc trước đó. Chạy lại seed sau khi thử.
