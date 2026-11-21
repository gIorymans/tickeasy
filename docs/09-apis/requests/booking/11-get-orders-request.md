# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy file 10 trước (CHUẨN BỊ DỮ LIỆU và ca 1, 14): người mua có 1 đơn PENDING_PAYMENT
# 2700000 của sự kiện e01, người mua khác có 1 đơn PENDING_PAYMENT 450000. Sau file 13 đơn của người mua là PAID và
# đơn của người mua khác là CANCELLED; kết quả lọc theo trạng thái thay đổi tương ứng.
# Danh sách chỉ gồm đơn của tài khoản gọi, mới nhất trước (created_at giảm dần), phân trang ?page=0&size=20.
# eventName, venueName, venueAddress, sessionNo đọc từ read model; null nếu sự kiện không còn trong read model
# (venueName/venueAddress còn null khi Catalog không gửi venue). Chưa có organizerName vì không có nguồn.
@baseUrl = http://localhost:8080
@buyerEmail = user@tickeasy.test
@otherBuyerEmail = other-user@tickeasy.test
@password = P@ssw0rd
@buyerToken = {{loginBuyer.response.body.data.accessToken}}
@otherBuyerToken = {{loginOtherBuyer.response.body.data.accessToken}}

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

### 1. Happy case: trang đầu, kích thước mặc định
# Mong đợi 200, header Cache-Control: no-store; data.page 0, data.size 20, data.totalElements >= 1;
# data.content[0]: status PENDING_PAYMENT (hoặc PAID sau file 13), eventName.vi "Đêm nhạc đặt vé", venueName.vi "Nhà hát Hòa Bình", venueAddress.vi "240 Ba Tháng Hai, Quận 10", sessionNo 1,
# sessionStartAt 2026-12-24T12:00:00Z, ticketCount 4, payableAmount 2700000, currency VND, createdAt, expiresAt;
# paidAt null khi chưa thanh toán; serverTime (ISO UTC) có ở mọi phần tử, cùng giá trị trong một trang. Không có đơn của người mua khác.
GET {{baseUrl}}/api/v1/orders
Authorization: Bearer {{buyerToken}}

### 2. Phân trang: mỗi trang 1 đơn, trang thứ 2
# Mong đợi 200, data.size 1, data.page 1; data.content rỗng nếu người mua chỉ có 1 đơn, totalPages = totalElements.
GET {{baseUrl}}/api/v1/orders?page=1&size=1
Authorization: Bearer {{buyerToken}}

### 3. Biên kích thước trang: size = 100
# Mong đợi 200, data.size 100.
GET {{baseUrl}}/api/v1/orders?page=0&size=100
Authorization: Bearer {{buyerToken}}

### 4. Lọc theo trạng thái PENDING_PAYMENT
# Mong đợi 200, mọi phần tử có status PENDING_PAYMENT.
GET {{baseUrl}}/api/v1/orders?status=PENDING_PAYMENT
Authorization: Bearer {{buyerToken}}

### 5. Lọc theo trạng thái CANCELLED của người mua khác
# Mong đợi 200; trước file 13 content rỗng, sau ca thanh toán thất bại của file 13 có đơn 450000.
GET {{baseUrl}}/api/v1/orders?status=CANCELLED
Authorization: Bearer {{otherBuyerToken}}

### 6. Người mua khác chỉ thấy đơn của mình
# Mong đợi 200, content chỉ có đơn payableAmount 450000, ticketCount 1.
GET {{baseUrl}}/api/v1/orders
Authorization: Bearer {{otherBuyerToken}}

### 7. Trạng thái không hợp lệ
# Mong đợi 400 BOOKING_ORDER_STATUS_INVALID.
GET {{baseUrl}}/api/v1/orders?status=REFUNDED
Authorization: Bearer {{buyerToken}}

### 8. page âm
# Mong đợi 400 ERR_PAGE_INDEX.
GET {{baseUrl}}/api/v1/orders?page=-1
Authorization: Bearer {{buyerToken}}

### 9. size = 0
# Mong đợi 400 ERR_PAGE_SIZE.
GET {{baseUrl}}/api/v1/orders?size=0
Authorization: Bearer {{buyerToken}}

### 10. size vượt 100
# Mong đợi 400 ERR_PAGE_SIZE.
GET {{baseUrl}}/api/v1/orders?size=101
Authorization: Bearer {{buyerToken}}

### 11. Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED (Gateway).
GET {{baseUrl}}/api/v1/orders
