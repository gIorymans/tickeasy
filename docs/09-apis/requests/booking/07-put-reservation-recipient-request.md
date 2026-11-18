# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: làm theo phần CHUẨN BỊ DỮ LIỆU và "Chuẩn bị 1" trong 06-get-reservation-checkout-request.md
# (sự kiện c01, bắt buộc CCCD) và 4 request "Chuẩn bị" trong file 01 (sự kiện b01, không bắt buộc CCCD).
# Người nhận chỉ lưu trong hash reservation:{reservationId} trên Redis; PUT thay toàn bộ người nhận cũ.
# Response là tóm tắt thanh toán như GET .../checkout (file 06).
@baseUrl = http://localhost:8080
@buyerEmail = user@tickeasy.test
@otherBuyerEmail = other-user@tickeasy.test
@password = P@ssw0rd
@buyerToken = {{loginBuyer.response.body.data.accessToken}}
@otherBuyerToken = {{loginOtherBuyer.response.body.data.accessToken}}
@reservationId = {{prepareHold.response.body.data.reservationId}}
@plainReservationId = {{preparePlainHold.response.body.data.reservationId}}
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

### Chuẩn bị: người mua giữ 1 vé ban công của sự kiện c01 (bắt buộc CCCD)
# Mong đợi 201. Nếu 409 BOOKING_RESERVATION_ALREADY_ACTIVE: dùng lại phiên ở file 06 (gán @reservationId) hoặc nhả nó.
# @name prepareHold
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "00000000-0000-4000-8000-00000000c401",
  "gaItems": [{ "ticketTypeId": "00000000-0000-4000-8000-00000000c303", "quantity": 1 }]
}

### 1. Happy case: có CCCD cho sự kiện bắt buộc kiểm soát danh tính
# Mong đợi 200, message "Recipient updated", data.recipient = { fullName: "Nguyễn Văn A", email: "nguyenvana@example.com",
# phone: "0901234567", identityNumber: "079123456789" } (họ tên bỏ khoảng trắng đầu cuối, email về chữ thường).
# redis-cli HGET reservation:{{reservationId}} recipient -> JSON người nhận.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/recipient
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "fullName": "  Nguyễn Văn A ",
  "email": "NguyenVanA@Example.com",
  "phone": "0901234567",
  "identityNumber": "079123456789"
}

### 2. Thay người nhận, số điện thoại dạng +84
# Mong đợi 200, data.recipient.fullName = "Trần Thị B", data.recipient.phone = "+84912345678".
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/recipient
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "fullName": "Trần Thị B",
  "email": "tranthib@example.com",
  "phone": "+84912345678",
  "identityNumber": "001234567890"
}

### 3. Thiếu CCCD khi sự kiện bắt buộc
# Mong đợi 400 BOOKING_RECIPIENT_IDENTITY_REQUIRED; người nhận ở ca 2 giữ nguyên.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/recipient
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "fullName": "Trần Thị B",
  "email": "tranthib@example.com",
  "phone": "0912345678"
}

### 4. CCCD sai định dạng (11 chữ số)
# Mong đợi 400 BOOKING_RECIPIENT_IDENTITY_INVALID.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/recipient
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "fullName": "Trần Thị B",
  "email": "tranthib@example.com",
  "phone": "0912345678",
  "identityNumber": "07912345678"
}

### 5. Họ tên rỗng (cho phép)
# Họ tên là tuỳ chọn: chuỗi trắng, rỗng hoặc bỏ field đều được. Mong đợi 200, data.recipient.fullName = null
# (Booking chưa có nguồn tên từ tài khoản nên giữ null); email, phone vẫn bắt buộc.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/recipient
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "fullName": "   ",
  "email": "tranthib@example.com",
  "phone": "0912345678",
  "identityNumber": "001234567890"
}

### 6. Họ tên vượt giới hạn (256 ký tự, tối đa 255)
# Mong đợi 400 BOOKING_RECIPIENT_NAME_INVALID.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/recipient
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "fullName": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "email": "tranthib@example.com",
  "phone": "0912345678",
  "identityNumber": "001234567890"
}

### 7. Email sai định dạng
# Mong đợi 400 BOOKING_RECIPIENT_EMAIL_INVALID. Thiếu email cũng trả mã này.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/recipient
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "fullName": "Trần Thị B",
  "email": "tranthib-at-example.com",
  "phone": "0912345678",
  "identityNumber": "001234567890"
}

### 8. Số điện thoại sai định dạng
# Mong đợi 400 BOOKING_RECIPIENT_PHONE_INVALID. Chỉ nhận số di động 0 hoặc +84 rồi đầu số 3, 5, 7, 8, 9 và 8 chữ số.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/recipient
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "fullName": "Trần Thị B",
  "email": "tranthib@example.com",
  "phone": "12345",
  "identityNumber": "001234567890"
}

### 9. Body không phải JSON hợp lệ
# Mong đợi 400 ERR_MALFORMED_REQUEST.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/recipient
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{ "fullName": "Trần Thị B",

### 10. Reservation của tài khoản khác
# Mong đợi 404 BOOKING_RESERVATION_NOT_FOUND.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/recipient
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json

{
  "fullName": "Người lạ",
  "email": "stranger@example.com",
  "phone": "0912345678",
  "identityNumber": "001234567890"
}

### 11. Không tồn tại
# Mong đợi 404 BOOKING_RESERVATION_NOT_FOUND.
PUT {{baseUrl}}/api/v1/reservations/{{missingReservationId}}/recipient
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "fullName": "Trần Thị B",
  "email": "tranthib@example.com",
  "phone": "0912345678",
  "identityNumber": "001234567890"
}

### 12. reservationId sai định dạng
# Mong đợi 400 BOOKING_RESERVATION_ID_INVALID.
PUT {{baseUrl}}/api/v1/reservations/not-a-uuid/recipient
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "fullName": "Trần Thị B",
  "email": "tranthib@example.com",
  "phone": "0912345678",
  "identityNumber": "001234567890"
}

### Chuẩn bị 2: người mua khác giữ 1 ghế B2 của sự kiện b01 (không bắt buộc CCCD)
# Mong đợi 201. Nếu 409 BOOKING_SEAT_UNAVAILABLE: đặt lại Redis theo file 01.
# @name preparePlainHold
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json

{
  "sessionId": "00000000-0000-4000-8000-00000000b401",
  "seatIds": ["65b000000000000000000608"]
}

### 13. Sự kiện không bắt buộc CCCD: CCCD gửi lên bị bỏ qua
# Mong đợi 200, data.recipientIdentityRequired = false, data.recipient.identityNumber = null.
PUT {{baseUrl}}/api/v1/reservations/{{plainReservationId}}/recipient
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json

{
  "fullName": "Lê Văn C",
  "email": "levanc@example.com",
  "phone": "0987654321",
  "identityNumber": "001234567890"
}

### Chuẩn bị 3: nhả phiên ở Chuẩn bị 2
DELETE {{baseUrl}}/api/v1/reservations/{{plainReservationId}}
Authorization: Bearer {{otherBuyerToken}}

### 14. Phiên đã nhả
# Mong đợi 409 BOOKING_RESERVATION_RELEASED.
PUT {{baseUrl}}/api/v1/reservations/{{plainReservationId}}/recipient
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json

{
  "fullName": "Lê Văn C",
  "email": "levanc@example.com",
  "phone": "0987654321"
}

### 15. Phiên đã hết hạn
# Không kiểm tra được trong 1 lần gửi với cấu hình mặc định 10 phút. Chạy Booking với RESERVATION_HOLD_TTL=30s,
# gửi lại "Chuẩn bị", đợi quá 30 giây rồi gửi: mong đợi 409 BOOKING_RESERVATION_EXPIRED; hash không bị ghi thêm.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/recipient
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "fullName": "Trần Thị B",
  "email": "tranthib@example.com",
  "phone": "0912345678",
  "identityNumber": "001234567890"
}

### 16. Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED (Gateway).
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/recipient
Content-Type: application/json

{
  "fullName": "Trần Thị B",
  "email": "tranthib@example.com",
  "phone": "0912345678",
  "identityNumber": "001234567890"
}
