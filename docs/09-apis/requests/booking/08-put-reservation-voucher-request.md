# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: phần CHUẨN BỊ DỮ LIỆU, "Chuẩn bị 1" trong 06-get-reservation-checkout-request.md (sự kiện c01,
# voucher CK*, đơn seed c51) và 4 request "Chuẩn bị" trong file 01 (sự kiện b01).
# Người mua chưa có phiên giữ chỗ trong c01 (nhả phiên ở file 06/07 hoặc đặt lại Redis theo mục 4 file 06).
# Phiên "Chuẩn bị" bên dưới: ghế A1, A2 + 3 vé đứng + 1 vé ban công; tạm tính 3300000, giảm nhóm 210000,
# tổng trước voucher 3090000 (xem file 06 ca 1).
# Giữ lượt voucher trên Redis bằng 1 Lua script nguyên tử:
#   voucher_holds:{voucherId}                    sorted set reservationId, score = expiresAt của phiên
#   voucher_account_holds:{voucherId}:{accountId} như trên, theo tài khoản
#   hash reservation:{reservationId} có voucherId, voucherCode
# Lượt còn = max_usage - used_count (PostgreSQL) - số phiên đang giữ (chưa hết hạn); hết lượt thì trả 409.
# Lượt giữ tự hết tác dụng khi phiên hết hạn; DELETE voucher (file 09) hoặc DELETE reservation trả lượt ngay.
@baseUrl = http://localhost:8080
@buyerEmail = user@tickeasy.test
@otherBuyerEmail = other-user@tickeasy.test
@password = P@ssw0rd
@buyerToken = {{loginBuyer.response.body.data.accessToken}}
@otherBuyerToken = {{loginOtherBuyer.response.body.data.accessToken}}
@sessionId = 00000000-0000-4000-8000-00000000c401
@reservationId = {{prepareHold.response.body.data.reservationId}}
@otherReservationId = {{prepareOtherHold.response.body.data.reservationId}}
@freeReservationId = {{prepareFreeHold.response.body.data.reservationId}}
@missingReservationId = 00000000-0000-4000-8000-000000000c99

### Đăng nhập người mua
# @name loginBuyer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{buyerEmail}}",
  "password": "{{password}}"
}

### Đăng nhập người mua khác
# @name loginOtherBuyer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{otherBuyerEmail}}",
  "password": "{{password}}"
}

### Chuẩn bị: người mua giữ ghế A1, A2, 3 vé đứng và 1 vé ban công
# @name prepareHold
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "seatIds": ["65c000000000000000000601", "65c000000000000000000602"],
  "gaItems": [
    { "ticketTypeId": "00000000-0000-4000-8000-00000000c302", "quantity": 3 },
    { "ticketTypeId": "00000000-0000-4000-8000-00000000c303", "quantity": 1 }
  ]
}

### 1. Happy case: voucher phần trăm có trần
# Mong đợi 200, message "Voucher applied", data.voucher = { code: CKPERCENT10, sponsorType: ORGANIZER,
# discountType: PERCENTAGE, discountValue: 10, maxDiscountAmount: 150000, applicable: true, discountAmount: 150000 },
# data.totalAmount = 2940000.
#   redis-cli ZCARD voucher_holds:00000000-0000-4000-8000-000000000d01                                   -> 1
#   redis-cli ZSCORE voucher_holds:00000000-0000-4000-8000-000000000d01 {{reservationId}}                -> expiresAt (ms)
#   redis-cli HGET reservation:{{reservationId}} voucherCode                                             -> CKPERCENT10
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "code": "CKPERCENT10"
}

### 2. Áp lại cùng mã (idempotent)
# Mong đợi 200, response như ca 1; ZCARD voucher_holds:...d01 vẫn = 1 (không giữ thêm lượt).
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "code": "CKPERCENT10"
}

### 3. Áp mã khác thì thay mã cũ, mã nhập chữ thường vẫn nhận
# Mong đợi 200, data.voucher.code = CKFIXED50K, discountAmount = 50000, data.totalAmount = 3040000.
#   redis-cli ZCARD voucher_holds:00000000-0000-4000-8000-000000000d01 -> 0 (lượt CKPERCENT10 đã trả)
#   redis-cli ZCARD voucher_holds:00000000-0000-4000-8000-000000000d02 -> 1
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "code": "ckfixed50k"
}

### 4. Voucher nền tảng áp cho sự kiện (targetType EVENT)
# Mong đợi 200, data.voucher.sponsorType = PLATFORM, discountAmount = 30000, data.totalAmount = 3060000.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "code": "CKPLATFORM"
}

### 5. Voucher nền tảng theo danh mục (targetType CATEGORY, categoryId của c01)
# Mong đợi 200, discountAmount = 100000 (5% của 3090000 = 154500, chạm trần 100000), data.totalAmount = 2990000.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "code": "CKCATEGORY"
}

### 6. Voucher chỉ áp cho hạng VIP
# Mong đợi 200, discountAmount = 50000 (nền tính trên dòng VIP 2000000 - 100000), data.totalAmount = 3040000.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "code": "CKVIPONLY"
}

### 7. Chưa đạt giá trị đơn tối thiểu
# Mong đợi 400 BOOKING_VOUCHER_MIN_ORDER_NOT_MET (vé hợp lệ 3300000 < 5000000). Voucher đang áp (ca 6) giữ nguyên.
# error.details[0] = { validFrom, validUntil, minOrderAmount: 5000000 } để FE hiển thị số tiền còn thiếu.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "code": "CKMIN5M"
}

### 8. Không áp dụng cùng giá ưu đãi
# Mong đợi 400 BOOKING_VOUCHER_NOT_COMBINABLE (CKNOCOMBO chỉ cho Vé đứng, dòng này đang có tier và giảm nhóm).
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "code": "CKNOCOMBO"
}

### 9. Voucher của sự kiện khác
# Mong đợi 400 BOOKING_VOUCHER_EVENT_NOT_APPLICABLE.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "code": "CKOTHEREVENT"
}

### 10. Tài khoản đã dùng hết lượt của mình
# Mong đợi 400 BOOKING_VOUCHER_ACCOUNT_LIMIT_REACHED (voucher_usages seed d61, perAccountLimit = 1).
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "code": "CKUSED"
}

### 11. Voucher hết lượt theo PostgreSQL (used_count = max_usage = 5)
# Mong đợi 409 BOOKING_VOUCHER_EXHAUSTED.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "code": "CKSOLDOUT"
}

### 12. Voucher tạm dừng
# Mong đợi 409 BOOKING_VOUCHER_PAUSED.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "code": "CKPAUSED"
}

### 13. Voucher chưa đến ngày hiệu lực
# Mong đợi 409 BOOKING_VOUCHER_NOT_STARTED, error.details[0] = { validFrom (ngày bắt đầu hiệu lực), validUntil, minOrderAmount }.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "code": "CKFUTURE"
}

### 14. Voucher đã hết hạn
# Mong đợi 409 BOOKING_VOUCHER_EXPIRED, error.details[0] = { validFrom, validUntil (đã qua), minOrderAmount }.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "code": "CKEXPIRED"
}

### 15. Voucher nháp (chưa công bố)
# Mong đợi 404 BOOKING_VOUCHER_NOT_FOUND, giống mã không tồn tại.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "code": "CKDRAFT"
}

### 16. Mã không tồn tại
# Mong đợi 404 BOOKING_VOUCHER_NOT_FOUND.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "code": "NOSUCHCODE"
}

### 17. Mã sai định dạng (dưới 3 ký tự)
# Mong đợi 400 BOOKING_VOUCHER_CODE_INVALID. Thiếu code, quá 50 ký tự hoặc có ký tự ngoài chữ, số, - và _ cũng trả mã này.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "code": "ab"
}

### 18. Voucher còn 1 lượt: người mua giữ lượt cuối
# Mong đợi 200, data.voucher.code = CKLAST1; redis-cli ZCARD voucher_holds:00000000-0000-4000-8000-000000000d10 -> 1.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "code": "CKLAST1"
}

### Chuẩn bị 2: người mua khác giữ 1 vé ban công của c01
# @name prepareOtherHold
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "gaItems": [{ "ticketTypeId": "00000000-0000-4000-8000-00000000c303", "quantity": 1 }]
}

### 19. Lượt cuối đang được phiên khác giữ
# Mong đợi 409 BOOKING_VOUCHER_EXHAUSTED (used_count 0 + 1 phiên đang giữ = max_usage 1).
# Áp đồng thời từ nhiều phiên: Lua script kiểm tra và giữ lượt trong 1 bước nên chỉ đúng số lượt còn lại thành công;
# không kiểm chứng được bằng 1 request đơn lẻ (cần chạy song song nhiều request, ví dụ script tải).
# Sau khi người mua gỡ mã (DELETE {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher, xem file 09) hoặc
# nhả phiên, gửi lại ca này: mong đợi 200, discountAmount = 20000.
PUT {{baseUrl}}/api/v1/reservations/{{otherReservationId}}/voucher
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json

{
  "code": "CKLAST1"
}

### 20. Voucher giới hạn hạng vé không có trong phiên
# Mong đợi 400 BOOKING_VOUCHER_TICKET_TYPE_NOT_APPLICABLE (CKVIPONLY, phiên chỉ có vé ban công).
PUT {{baseUrl}}/api/v1/reservations/{{otherReservationId}}/voucher
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json

{
  "code": "CKVIPONLY"
}

### 21. Reservation của tài khoản khác
# Mong đợi 404 BOOKING_RESERVATION_NOT_FOUND.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json

{
  "code": "CKFIXED50K"
}

### Chuẩn bị 3: nhả phiên của người mua khác rồi giữ 1 vé mời 0 đồng
DELETE {{baseUrl}}/api/v1/reservations/{{otherReservationId}}
Authorization: Bearer {{otherBuyerToken}}

### 22. Phiên đã nhả
# Mong đợi 409 BOOKING_RESERVATION_RELEASED.
PUT {{baseUrl}}/api/v1/reservations/{{otherReservationId}}/voucher
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json

{
  "code": "CKFIXED50K"
}

### Chuẩn bị 4: người mua khác giữ 1 vé mời 0 đồng
# @name prepareFreeHold
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "gaItems": [{ "ticketTypeId": "00000000-0000-4000-8000-00000000c304", "quantity": 1 }]
}

### 23. Đơn chỉ gồm vé 0 đồng
# Mong đợi 400 BOOKING_VOUCHER_FREE_ORDER.
PUT {{baseUrl}}/api/v1/reservations/{{freeReservationId}}/voucher
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json

{
  "code": "CKFIXED50K"
}

### 24. Không tồn tại
# Mong đợi 404 BOOKING_RESERVATION_NOT_FOUND.
PUT {{baseUrl}}/api/v1/reservations/{{missingReservationId}}/voucher
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "code": "CKFIXED50K"
}

### 25. reservationId sai định dạng
# Mong đợi 400 BOOKING_RESERVATION_ID_INVALID.
PUT {{baseUrl}}/api/v1/reservations/not-a-uuid/voucher
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "code": "CKFIXED50K"
}

### 26. Phiên đã hết hạn
# Không kiểm tra được trong 1 lần gửi với cấu hình mặc định 10 phút. Chạy Booking với RESERVATION_HOLD_TTL=30s,
# gửi lại "Chuẩn bị", đợi quá 30 giây rồi gửi: mong đợi 409 BOOKING_RESERVATION_EXPIRED. Lượt giữ của phiên hết hạn
# không còn được tính: tài khoản khác áp CKLAST1 sẽ thành công.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "code": "CKFIXED50K"
}

### 27. Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED (Gateway).
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Content-Type: application/json

{
  "code": "CKFIXED50K"
}
