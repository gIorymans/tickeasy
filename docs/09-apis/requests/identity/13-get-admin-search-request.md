# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-admin-workspace-data.sql (README.md mục 1).
@baseUrl = http://localhost:8080
@password = P@ssw0rd
@adminToken = {{loginAdmin.response.body.data.accessToken}}
@buyerToken = {{loginBuyer.response.body.data.accessToken}}

### Đăng nhập: Quản lý nền tảng
# @name loginAdmin
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "platform-admin@tickeasy.test",
  "password": "{{password}}"
}

### Đăng nhập: Người mua vé
# @name loginBuyer
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "ws-buyer@tickeasy.test",
  "password": "{{password}}"
}

### Tìm theo email
# Mong đợi 200. users có ws-buyer@tickeasy.test (status ACTIVE); organizations, organizationChangeRequests rỗng.
GET {{baseUrl}}/api/v1/admin/search?q=ws-buyer
Authorization: Bearer {{adminToken}}

### Tìm theo tên tổ chức, không phân biệt hoa thường
# Mong đợi 200. organizations có ...0221 (legalName "Công ty TNHH Âm Thanh Seed", verificationStatus PENDING).
GET {{baseUrl}}/api/v1/admin/search?q=seed%20sound
Authorization: Bearer {{adminToken}}

### Tìm theo tiền tố mã số thuế
# Mong đợi 200. organizations gồm ...0221 và ...0224, không có DRAFT ...0223 dù cùng tiền tố 031999.
GET {{baseUrl}}/api/v1/admin/search?q=031999
Authorization: Bearer {{adminToken}}

### Tìm theo mã hồ sơ (UUID khớp chính xác)
# Mong đợi 200. organizations có đúng hồ sơ ...0222 (REVIEWING).
GET {{baseUrl}}/api/v1/admin/search?q=00000000-0000-4000-8000-000000000222
Authorization: Bearer {{adminToken}}

### Tìm theo mã yêu cầu thay đổi
# Mong đợi 200. organizationChangeRequests có ...0231, organizationId ...0224,
# organizationName "Công ty CP Sự Kiện Seed", requestType LEGAL_AND_BANK_CHANGE.
GET {{baseUrl}}/api/v1/admin/search?q=00000000-0000-4000-8000-000000000231
Authorization: Bearer {{adminToken}}

### Mã hồ sơ DRAFT không được trả về
# Mong đợi 200, cả ba nhóm rỗng.
GET {{baseUrl}}/api/v1/admin/search?q=00000000-0000-4000-8000-000000000223
Authorization: Bearer {{adminToken}}

### Giới hạn số kết quả mỗi nhóm
# Mong đợi 200, users có tối đa 1 phần tử (khớp "@tickeasy.test").
GET {{baseUrl}}/api/v1/admin/search?q=@tickeasy.test&limit=1
Authorization: Bearer {{adminToken}}

### Ký tự đại diện LIKE được hiểu theo nghĩa đen
# Mong đợi 200, cả ba nhóm rỗng (không khớp mọi email như khi % là ký tự đại diện).
GET {{baseUrl}}/api/v1/admin/search?q=%25%25
Authorization: Bearer {{adminToken}}

### Thiếu q
# Mong đợi 400, ADMIN_SEARCH_QUERY_INVALID.
GET {{baseUrl}}/api/v1/admin/search
Authorization: Bearer {{adminToken}}

### q chỉ có một ký tự sau khi bỏ khoảng trắng
# Mong đợi 400, ADMIN_SEARCH_QUERY_INVALID.
GET {{baseUrl}}/api/v1/admin/search?q=%20a%20
Authorization: Bearer {{adminToken}}

### q dài hơn 100 ký tự
# Mong đợi 400, ADMIN_SEARCH_QUERY_INVALID.
GET {{baseUrl}}/api/v1/admin/search?q=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
Authorization: Bearer {{adminToken}}

### limit ngoài khoảng 1-20
# Mong đợi 400, ADMIN_SEARCH_LIMIT_INVALID.
GET {{baseUrl}}/api/v1/admin/search?q=seed&limit=21
Authorization: Bearer {{adminToken}}

### limit không phải số
# Mong đợi 400, ERR_REQUEST_PARAMETER_TYPE_INVALID.
GET {{baseUrl}}/api/v1/admin/search?q=seed&limit=abc
Authorization: Bearer {{adminToken}}

### Tài khoản không có vai trò nền tảng
# Mong đợi 403, IDENTITY_PLATFORM_STAFF_REQUIRED.
GET {{baseUrl}}/api/v1/admin/search?q=seed
Authorization: Bearer {{buyerToken}}
