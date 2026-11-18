# Chuyển language mode của file sang HTTP để dùng Send Request nếu editor chưa tự nhận diện.
# Mọi request đi qua Gateway. Gateway lấy userId, vai trò và tổ chức từ JWT; không tự gửi X-User-*, X-Organization-Id.
# Chỉ kiểm tra voucher thuộc tổ chức trong JWT; chưa kiểm tra eventId thuộc tổ chức (cần gRPC sang Catalog).
@baseUrl = http://localhost:8080
@organizerEmail = org@tickeasy.test
@organizerPassword = 123456789@
# eventId và ticketTypeIds là UUID; voucher cũ lưu ObjectId được V006 đổi thành 00000000-xxxx (thêm 8 số 0 đầu).
@eventId = 00000000-6650-c2f1-a1b2-c3d4e5f6a001

### Đăng nhập bằng tài khoản ban tổ chức (token cần role ORG_MANAGER hoặc EVENT_MANAGER và claim orgId)
# @name loginOrganizer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{organizerEmail}}",
  "password": "{{organizerPassword}}"
}

@token = {{loginOrganizer.response.body.data.accessToken}}

### Tạo voucher phần trăm (tạo ra ở trạng thái DRAFT)
# Mong đợi: 201, data.status = DRAFT, code viết hoa, scope = TICKET_TYPES.
# Lỗi: 409 ERR_VOUCHER_CODE_TAKEN (trùng mã), 400 ERR_VOUCHER_DISCOUNT_INVALID (thiếu maxDiscountAmount, % > 100),
# 400 ERR_VOUCHER_PERIOD_INVALID, 400 ERR_VOUCHER_CODE_INVALID, 400 ERR_VOUCHER_TICKET_TYPE_INVALID, 400 ERR_REQUEST_BODY_INVALID.
# @name createVoucher
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/vouchers
Authorization: Bearer {{token}}
Content-Type: application/json

{
  "code": "early10",
  "discountType": "PERCENTAGE",
  "discountValue": 10,
  "maxDiscountAmount": 50000,
  "validFrom": "2026-11-01T00:00:00Z",
  "validUntil": "2026-12-31T23:59:59Z",
  "maxUsage": 100,
  "perAccountLimit": 1,
  "minOrderAmount": 200000,
  "ticketTypeIds": ["00000000-6650-c2f1-a1b2-c3d4e5f6b001"],
  "excludeAutomaticOffers": true
}

@voucherId = {{createVoucher.response.body.data.id}}

### Danh sách voucher của sự kiện (mới nhất trước)
# Mong đợi: 200. status là DRAFT, ACTIVE, PAUSED, EXHAUSTED (hết lượt) hoặc EXPIRED (hết hạn).
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/vouchers
Authorization: Bearer {{token}}

### Xem một voucher
# Lỗi: 404 ERR_VOUCHER_NOT_FOUND (không tồn tại hoặc thuộc tổ chức khác).
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/vouchers/{{voucherId}}
Authorization: Bearer {{token}}

### Sửa một phần: chuyển sang giảm cố định và bỏ giới hạn tổng lượt
# Trường không gửi giữ nguyên; "maxUsage": null bỏ giới hạn; maxDiscountAmount tự bỏ khi là FIXED_AMOUNT.
# Lỗi: 400 ERR_VOUCHER_LIMIT_INVALID khi maxUsage nhỏ hơn số lượt đã dùng.
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/vouchers/{{voucherId}}
Authorization: Bearer {{token}}
Content-Type: application/json

{
  "discountType": "FIXED_AMOUNT",
  "discountValue": 30000,
  "maxUsage": null
}

### Kích hoạt (DRAFT hoặc PAUSED sang ACTIVE; đang ACTIVE thì không đổi)
# Lỗi: 409 ERR_VOUCHER_STATUS_TRANSITION_INVALID khi đã hết hạn hoặc hết lượt.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/vouchers/{{voucherId}}/activate
Authorization: Bearer {{token}}

### Tạm dừng (ACTIVE sang PAUSED; đang PAUSED thì không đổi)
# Lỗi: 409 ERR_VOUCHER_STATUS_TRANSITION_INVALID với bản nháp hoặc voucher đã hết hạn.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/vouchers/{{voucherId}}/pause
Authorization: Bearer {{token}}

### Không có access token
# Mong đợi: 401 ERR_UNAUTHORIZED tại Gateway.
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/vouchers
