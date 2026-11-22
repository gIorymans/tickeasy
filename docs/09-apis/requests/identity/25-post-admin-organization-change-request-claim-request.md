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

### Nhận xử lý yêu cầu chờ duyệt
# Mong đợi 200, status REVIEWING, assignee = Admin Pháp lý 1, claimedAt mới.
# 14-get-admin-audit-logs với targetId ...0431 có mục CLAIMED.
POST {{base}}/00000000-0000-4000-8000-000000000431/claim
Authorization: Bearer {{adminToken}}

### Nhận lại yêu cầu mình đang giữ
# Mong đợi 200, không đổi gì, không ghi thêm nhật ký.
POST {{base}}/00000000-0000-4000-8000-000000000431/claim
Authorization: Bearer {{adminToken}}

### Admin 2 nhận yêu cầu admin 1 đang giữ
# Mong đợi 409, ADMIN_ORG_CHANGE_ALREADY_CLAIMED.
POST {{base}}/00000000-0000-4000-8000-000000000431/claim
Authorization: Bearer {{admin2Token}}

### Yêu cầu đã kết thúc
# Mong đợi 409, ADMIN_ORG_CHANGE_INVALID_STATE.
POST {{base}}/00000000-0000-4000-8000-000000000436/claim
Authorization: Bearer {{adminToken}}

### Yêu cầu đóng tổ chức
# Mong đợi 404, ADMIN_ORG_CHANGE_NOT_FOUND.
POST {{base}}/00000000-0000-4000-8000-000000000437/claim
Authorization: Bearer {{adminToken}}

### Tài khoản không có vai trò nền tảng
# Mong đợi 403, IDENTITY_PLATFORM_STAFF_REQUIRED.
POST {{base}}/00000000-0000-4000-8000-000000000434/claim
Authorization: Bearer {{buyerToken}}

### Tranh chấp claim (optimistic lock trên organization_change_requests.version)
# REST Client gửi tuần tự; dùng Git Bash với access token của hai admin ($T1, $T2):
#   for t in $T1 $T2 $T1 $T2 $T1 $T2; do curl -s -o /dev/null -w "%{http_code} " -X POST \
#     -H "Authorization: Bearer $t" \
#     http://localhost:8080/api/v1/admin/organization-change-requests/00000000-0000-4000-8000-000000000434/claim & done; wait
# Mong đợi đúng một admin thắng: mọi request của admin kia trả 409 ADMIN_ORG_CHANGE_ALREADY_CLAIMED và
# nhật ký chỉ có một mục CLAIMED. Request trùng của chính admin thắng (bấm đúp) luôn nhận 200.
# Chạy lại seed sau khi thử.
