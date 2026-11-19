# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy file 10 trước (CHUẨN BỊ DỮ LIỆU và ca 1): người mua có đơn 2700000 của sự kiện e01.
# Trang kết quả thanh toán gọi endpoint này định kỳ cho tới khi đơn PAID hoặc CANCELLED (không tin redirect từ cổng).
@baseUrl = http://localhost:8080
@buyerEmail = user@tickeasy.test
@otherBuyerEmail = other-user@tickeasy.test
@password = P@ssw0rd
@buyerToken = {{loginBuyer.response.body.data.accessToken}}
@otherBuyerToken = {{loginOtherBuyer.response.body.data.accessToken}}
@orderId = {{latestOrder.response.body.$.data.content[0].orderId}}
@missingOrderId = 00000000-0000-4000-8000-000000000e98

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

### Chuẩn bị: lấy đơn mới nhất của người mua
# @name latestOrder
GET {{baseUrl}}/api/v1/orders?size=1
Authorization: Bearer {{buyerToken}}

### 1. Happy case: chi tiết đơn
# Mong đợi 200, header Cache-Control: no-store; data.orderId = {{orderId}}, data.status PENDING_PAYMENT,
# data.venueName = { vi: "Nhà hát Hòa Bình", en: "Hoa Binh Theatre" }, data.venueAddress = { vi: "240 Ba Tháng Hai, Quận 10", en: "240 Ba Thang Hai, District 10" }
# (null nếu Catalog không gửi venue; chưa có organizerName vì không có nguồn).
# data.sessionStartAt và data.sessionEndAt là giờ bắt đầu, kết thúc suất (ISO UTC); sessionEndAt null khi suất không còn trong read model.
# data.remainingSeconds > 0 khi còn hạn thanh toán (0 khi đã quá expiresAt hoặc đơn không còn chờ thanh toán),
# data.recipient { fullName "Nguyen Van A", email, phone }, data.voucherCode ORDPCT10,
# data.subtotalAmount 3000000, organizerDiscountAmount 300000, platformDiscountAmount 0, payableAmount 2700000,
# data.items 4 vé xếp theo hạng rồi tên ghế: VIP E1, E2 (paidPrice 884482), Vé đứng x2 (paidPrice 465518), status VALID.
# data.serverTime (ISO UTC) là giờ máy chủ lúc trả lời, dùng tính đếm ngược với expiresAt; mỗi item có quantity = 1.
# data.payment: null khi chưa mở phiên thanh toán (file 13) hoặc Payment không có giao dịch (status NONE). Sau khi mở phiên
# (file 13 ca 1) đơn PENDING_PAYMENT có payment { status "PENDING", methodCode "FAKE_WALLET" (hoặc mã đã gửi),
# methodName (payment_methods.display_name), providerTransId null, payUrl, expiresAt }.
# payment.status theo trạng thái Payment gộp mọi giao dịch của đơn: SUCCESS nếu có giao dịch thành công, nếu không PENDING
# nếu còn giao dịch chờ, nếu không là trạng thái giao dịch mới nhất (FAILED, CANCELLED hoặc EXPIRED). payUrl và expiresAt
# chỉ có khi status = PENDING; providerTransId chỉ có khi SUCCESS. Đơn đã CANCELLED vì thanh toán lỗi/hết hạn trả
# payment { status "FAILED" hoặc "EXPIRED", methodCode, methodName, providerTransId null, payUrl null, expiresAt null }
# (dùng file payment/00 ca thất bại để tạo giao dịch FAILED rồi gọi lại). Payment lỗi thì payment = null, response vẫn 200.
# Đơn CANCELLED vì hết hạn giữ chỗ khi chưa từng mở phiên thanh toán: payment null.
# Mỗi item có ticketId = null, ticketStatus = null khi đơn chưa PAID hoặc Ticketing chưa phát vé.
# Chưa có: organizerName/venueName/venueAddress (read model chưa lưu).
# Sau file 13 ca thanh toán thành công: status PAID, paidAt có giá trị, remainingSeconds 0, payment { status "SUCCESS",
# methodCode, methodName, providerTransId, payUrl null, expiresAt null }; khi Ticketing (gRPC cổng 9095) đã phát vé từ ORDER_PAID,
# mỗi item có ticketId + ticketStatus VALID (ghép theo orderItemId); chưa phát thì vẫn null (gọi lại sau vài giây).
GET {{baseUrl}}/api/v1/orders/{{orderId}}
Authorization: Bearer {{buyerToken}}

### 2. Đơn của tài khoản khác
# Mong đợi 404 BOOKING_ORDER_NOT_FOUND (không tiết lộ đơn tồn tại).
GET {{baseUrl}}/api/v1/orders/{{orderId}}
Authorization: Bearer {{otherBuyerToken}}

### 3. Không tồn tại
# Mong đợi 404 BOOKING_ORDER_NOT_FOUND.
GET {{baseUrl}}/api/v1/orders/{{missingOrderId}}
Authorization: Bearer {{buyerToken}}

### 4. orderId sai định dạng
# Mong đợi 400 BOOKING_ORDER_ID_INVALID.
GET {{baseUrl}}/api/v1/orders/not-a-uuid
Authorization: Bearer {{buyerToken}}

### 5. Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED (Gateway).
GET {{baseUrl}}/api/v1/orders/{{orderId}}
