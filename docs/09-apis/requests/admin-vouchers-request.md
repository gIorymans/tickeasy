# Chuyển language mode của file sang HTTP để dùng Send Request nếu editor chưa tự nhận diện.
# Mọi request đi qua Gateway. Gateway lấy userId và vai trò từ JWT; không tự gửi X-User-*.
# Voucher sàn do Tickeasy tài trợ: BTC nhận đủ doanh thu theo giá niêm yết.
# Chưa kiểm tra categoryId/eventId trong targetIds có tồn tại ở Catalog (chưa có contract gRPC).
@baseUrl = http://localhost:8080
@adminEmail = admin@tickeasy.test
@adminPassword = change-me
@organizerEmail = org@tickeasy.test
@organizerPassword = change-me
@categoryId = 6650c2f1a1b2c3d4e5f6c001

### Đăng nhập bằng tài khoản quản trị (token cần role PLATFORM_ADMIN)
# @name loginAdmin
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{adminEmail}}",
  "password": "{{adminPassword}}"
}

@adminToken = {{loginAdmin.response.body.data.accessToken}}

### Đăng nhập bằng tài khoản ban tổ chức (dùng cho trường hợp sai quyền)
# @name loginOrganizer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{organizerEmail}}",
  "password": "{{organizerPassword}}"
}

@organizerToken = {{loginOrganizer.response.body.data.accessToken}}

### Tạo voucher phần trăm theo danh mục (tạo ra ở trạng thái DRAFT)
# Mong đợi: 201, data.status = DRAFT, data.sponsorType = PLATFORM, code viết hoa, data.budgetSpent = 0.
# Lỗi: 409 ERR_VOUCHER_CODE_TAKEN, 400 ERR_VOUCHER_CODE_INVALID, 400 ERR_VOUCHER_DISCOUNT_INVALID (thiếu maxDiscountAmount, % > 100),
# 400 ERR_VOUCHER_TARGET_INVALID, 400 ERR_VOUCHER_PERIOD_INVALID, 400 ERR_VOUCHER_LIMIT_INVALID (thiếu maxUsage), 400 ERR_REQUEST_BODY_INVALID.
# @name createVoucher
POST {{baseUrl}}/api/v1/admin/vouchers
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "code": "tet2027",
  "discountType": "PERCENTAGE",
  "discountValue": 10,
  "maxDiscountAmount": 50000,
  "targetType": "CATEGORY",
  "targetIds": ["{{categoryId}}"],
  "validFrom": "2026-11-01T00:00:00Z",
  "validUntil": "2027-02-28T23:59:59Z",
  "maxUsage": 1000,
  "perAccountLimit": 1,
  "minOrderAmount": 200000
}

@voucherId = {{createVoucher.response.body.data.id}}

### Tạo voucher toàn sàn với targetIds khác rỗng
# Mong đợi: 400 ERR_VOUCHER_TARGET_INVALID (targetType ALL không nhận targetIds).
POST {{baseUrl}}/api/v1/admin/vouchers
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "code": "ALLSITE50K",
  "discountType": "FIXED_AMOUNT",
  "discountValue": 50000,
  "targetType": "ALL",
  "targetIds": ["{{categoryId}}"],
  "validFrom": "2026-11-01T00:00:00Z",
  "validUntil": "2026-12-31T23:59:59Z",
  "maxUsage": 500
}

### Danh sách voucher sàn, trang đầu, mới nhất trước
# Mong đợi: 200, data gồm content, page, size, totalElements, totalPages.
# Lọc: status (DRAFT, ACTIVE, PAUSED, EXHAUSTED, EXPIRED), keyword (một phần mã), targetType (ALL, CATEGORY, EVENT).
# Sắp xếp: sortBy = createdAt | code | validFrom | validUntil | usedCount, sortDirection = ASC | DESC.
GET {{baseUrl}}/api/v1/admin/vouchers?status=DRAFT&keyword=tet&page=0&size=20&sortBy=validUntil&sortDirection=ASC
Authorization: Bearer {{adminToken}}

### Danh sách với tham số sai
# Mong đợi: 400 ERR_VOUCHER_STATUS_INVALID; lần lượt thử size=0 hoặc size=101 (ERR_PAGE_SIZE), page=-1 (ERR_PAGE_INDEX), sortBy=discountValue (ERR_PAGE_SORT).
GET {{baseUrl}}/api/v1/admin/vouchers?status=RUNNING
Authorization: Bearer {{adminToken}}

### Xem một voucher kèm tổng ngân sách đã chi (budgetSpent)
# Lỗi: 404 ERR_VOUCHER_NOT_FOUND (không tồn tại, sai định dạng id hoặc là voucher của BTC).
GET {{baseUrl}}/api/v1/admin/vouchers/{{voucherId}}
Authorization: Bearer {{adminToken}}

### Sửa một phần: đổi mã khi còn nháp và mở rộng ra toàn sàn
# Trường không gửi giữ nguyên; đổi sang ALL phải gửi kèm "targetIds": []; maxDiscountAmount tự bỏ khi là FIXED_AMOUNT.
# Lỗi: 409 ERR_VOUCHER_CODE_LOCKED khi đổi mã của voucher đã phát hành, 400 ERR_VOUCHER_LIMIT_INVALID khi maxUsage nhỏ hơn số lượt đã dùng.
PATCH {{baseUrl}}/api/v1/admin/vouchers/{{voucherId}}
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "code": "TET2027ALL",
  "targetType": "ALL",
  "targetIds": [],
  "maxUsage": 2000
}

### Kích hoạt (DRAFT hoặc PAUSED sang ACTIVE; đang ACTIVE thì không đổi)
# Lỗi: 409 ERR_VOUCHER_STATUS_TRANSITION_INVALID khi đã hết hạn hoặc hết lượt.
POST {{baseUrl}}/api/v1/admin/vouchers/{{voucherId}}/activate
Authorization: Bearer {{adminToken}}

### Đổi mã sau khi đã phát hành
# Mong đợi: 409 ERR_VOUCHER_CODE_LOCKED.
PATCH {{baseUrl}}/api/v1/admin/vouchers/{{voucherId}}
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "code": "TET2027NEW"
}

### Tạm dừng (ACTIVE sang PAUSED; đang PAUSED thì không đổi)
# Lỗi: 409 ERR_VOUCHER_STATUS_TRANSITION_INVALID với bản nháp hoặc voucher đã hết hạn.
POST {{baseUrl}}/api/v1/admin/vouchers/{{voucherId}}/pause
Authorization: Bearer {{adminToken}}

### Lịch sử sử dụng, mới nhất trước
# Mong đợi: 200, data.content gồm orderId, accountId, discountAmount, currency, sponsorType, usedAt.
# Sắp xếp: sortBy = usedAt (createdAt là bí danh, mặc định) | discountAmount.
GET {{baseUrl}}/api/v1/admin/vouchers/{{voucherId}}/usages?page=0&size=20
Authorization: Bearer {{adminToken}}

### Tài khoản không có vai trò quản trị
# Mong đợi: 403 ERR_FORBIDDEN.
GET {{baseUrl}}/api/v1/admin/vouchers
Authorization: Bearer {{organizerToken}}

### Không có access token
# Mong đợi: 401 ERR_UNAUTHORIZED tại Gateway.
GET {{baseUrl}}/api/v1/admin/vouchers
