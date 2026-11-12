# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-organizer-applications-data.sql (README.md mục 1), cần migration V007.
# Danh sách tính trên toàn bộ database; hồ sơ ngoài seed cũng xuất hiện.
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

### Toàn bộ hồ sơ đã nộp, cũ nhất trước
# Mong đợi 200, PageResponse. Không có hồ sơ DRAFT ...0305.
# ...0301 PENDING overdue=true (nộp 6 ngày trước), slaDueAt = submittedAt + 2 ngày làm việc.
# ...0303 REVIEWING, assignee = Admin Duyệt 2. Hồ sơ APPROVED/REJECTED có slaDueAt null.
GET {{base}}?page=0&size=20
Authorization: Bearer {{adminToken}}

### Lọc hồ sơ chờ nhận
# Mong đợi có ...0301, ...0302, ...0304, không có ...0303.
GET {{base}}?status=PENDING&assignee=UNASSIGNED
Authorization: Bearer {{adminToken}}

### Hồ sơ admin 2 đang xử lý
# Mong đợi chỉ ...0303.
GET {{base}}?assignee=MINE
Authorization: Bearer {{admin2Token}}

### Tìm theo tiền tố mã số thuế, sắp xếp tên giảm dần
# Mong đợi ...0303 rồi ...0301 (MST bắt đầu 0310, doanh nghiệp, tổ chức ...0307 APPROVED cũng khớp).
# q còn khớp chuỗi con của tên pháp lý, tên hiển thị và email liên hệ.
GET {{base}}?q=0310&orgType=BUSINESS&status=PENDING&sort=-legalName
Authorization: Bearer {{adminToken}}

### Khoảng thời gian nộp
# Mong đợi hồ sơ có submittedAt trong [submittedFrom, submittedTo).
GET {{base}}?submittedFrom=2026-01-01T00:00:00Z&submittedTo=2099-01-01T00:00:00Z
Authorization: Bearer {{adminToken}}

### submittedFrom sau submittedTo
# Mong đợi 400, ADMIN_ORG_APP_TIME_RANGE_INVALID.
GET {{base}}?submittedFrom=2026-02-01T00:00:00Z&submittedTo=2026-01-01T00:00:00Z
Authorization: Bearer {{adminToken}}

### sort không hợp lệ
# Mong đợi 400, ADMIN_ORG_APP_SORT_INVALID.
GET {{base}}?sort=slaDueAt
Authorization: Bearer {{adminToken}}

### status không hợp lệ
# Mong đợi 400, lỗi kiểu tham số.
GET {{base}}?status=SUBMITTED
Authorization: Bearer {{adminToken}}

### Tài khoản không có vai trò nền tảng
# Mong đợi 403, IDENTITY_PLATFORM_STAFF_REQUIRED.
GET {{base}}
Authorization: Bearer {{buyerToken}}

### Thiếu token
# Mong đợi 401.
GET {{base}}
