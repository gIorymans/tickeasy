# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: chạy seed-test-data.sql (ticketing) và seed-booking-orders.sql (booking), README.md mục 1.
# Cần Booking (gRPC 9093) và Catalog (gRPC GetSession, 9092) đang chạy: chủ vé lấy từ Booking,
# giờ suất diễn lấy từ Catalog theo session_id của vé.
@baseUrl = http://localhost:8080
@buyerEmail = user@tickeasy.test
@otherBuyerEmail = other-user@tickeasy.test
@password = P@ssw0rd
@buyerToken = {{loginBuyer.response.body.data.accessToken}}
@otherBuyerToken = {{loginOtherBuyer.response.body.data.accessToken}}

### Đăng nhập người mua sở hữu vé seed
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginBuyer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{buyerEmail}}",
  "password": "{{password}}"
}

### Đăng nhập người mua không có vé seed
# Mong đợi 200, data.accessToken.
# @name loginOtherBuyer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{otherBuyerEmail}}",
  "password": "{{password}}"
}

### Mặc định là tab Sắp tới
# Mong đợi 200, data.content theo thứ tự ...0705 (đang diễn), ...0701, ...0702, ...0706, ...0707,
# ...0704, ...0703 (sessionStartsAt tăng dần, cùng giờ thì theo id); không có ...0708 (đã qua),
# ...0709 (đơn ...0608 của tài khoản khác) và ...0710 (đơn ...0609 Booking không có).
# data.page = 0, data.size = 20, data.totalElements = 7. sessionStartsAt, sessionEndsAt lấy từ Catalog.
# Vé ...0706 (đơn CANCELLED) và ...0707 (đơn CANCELLATION_PENDING) vẫn hiện vì đơn đã từng thanh toán.
GET {{baseUrl}}/api/v1/accounts/me/tickets
Authorization: Bearer {{buyerToken}}

### Tab Sắp tới tường minh
# Mong đợi 200, cùng kết quả với trường hợp mặc định. Mỗi phần tử có id, orderId, eventId,
# sessionId, ticketClassName, seatLabel (null với vé GA), status, sessionStartsAt, sessionEndsAt,
# sessionStatus (SCHEDULED/CANCELLED/COMPLETED, từ Catalog GetSession), checkinOpensAt, checkinClosesAt
# (khung soát vé của suất, cùng giá trị với chi tiết vé; vé VALID quá checkinClosesAt hiện "Hết hạn"
# như qrState EXPIRED), issuedAt, checkedInAt; không có
# qrKey hay qrSecretHash. data có thêm serverTime (đồng hồ server, ISO-8601 UTC) cùng page, size,
# totalElements, totalPages. Mỗi phần tử có thêm thông tin sự kiện từ Catalog GetSession (cùng lần gọi lấy giờ suất):
# eventName {vi,en}, eventSlug, eventStatus (APPROVED/PUBLISHED), venueName {vi,en}, venueAddress {vi,en},
# venueLocation {lat,lng}, cityName {vi,en}. Trường Catalog chưa có giá trị trả null (en trống -> en = null);
# Catalog bản cũ chưa trả các field này thì tất cả là null. Chưa có nguồn nên không có: organizerName,
# zoneName, seatRow, seatNumber.
GET {{baseUrl}}/api/v1/accounts/me/tickets?timeframe=UPCOMING&page=0&size=20
Authorization: Bearer {{buyerToken}}

### Tab Đã qua
# Mong đợi 200, data.content chỉ gồm ...0708 (status VALID, suất đã kết thúc), totalElements = 1.
GET {{baseUrl}}/api/v1/accounts/me/tickets?timeframe=PAST
Authorization: Bearer {{buyerToken}}

### Phân trang trang đầu
# Mong đợi 200, data.content có 2 vé đầu của tab Sắp tới, data.totalElements = 7, data.totalPages = 4.
GET {{baseUrl}}/api/v1/accounts/me/tickets?timeframe=UPCOMING&page=0&size=2
Authorization: Bearer {{buyerToken}}

### Phân trang vượt số trang
# Mong đợi 200, data.content rỗng, data.totalElements = 7.
GET {{baseUrl}}/api/v1/accounts/me/tickets?timeframe=UPCOMING&page=10&size=2
Authorization: Bearer {{buyerToken}}

### Biên size lớn nhất
# Mong đợi 200, data.size = 100.
GET {{baseUrl}}/api/v1/accounts/me/tickets?size=100
Authorization: Bearer {{buyerToken}}

### Tài khoản chưa có vé
# other-user@tickeasy.test có đơn PAID trong Booking nhưng chưa có vé trong Ticketing: không gọi Catalog.
# Mong đợi 200, data.content rỗng, data.totalElements = 0 (giao diện hiện "Bạn chưa có vé nào").
GET {{baseUrl}}/api/v1/accounts/me/tickets
Authorization: Bearer {{otherBuyerToken}}

### timeframe không hợp lệ
# Mong đợi 400 TICKET_TIMEFRAME_INVALID.
GET {{baseUrl}}/api/v1/accounts/me/tickets?timeframe=ALL
Authorization: Bearer {{buyerToken}}

### timeframe sai chữ hoa chữ thường
# Giá trị phải viết hoa đúng tên. Mong đợi 400 TICKET_TIMEFRAME_INVALID.
GET {{baseUrl}}/api/v1/accounts/me/tickets?timeframe=upcoming
Authorization: Bearer {{buyerToken}}

### page âm
# Mong đợi 400 ERR_PAGE_INDEX.
GET {{baseUrl}}/api/v1/accounts/me/tickets?page=-1
Authorization: Bearer {{buyerToken}}

### size bằng 0
# Mong đợi 400 ERR_PAGE_SIZE.
GET {{baseUrl}}/api/v1/accounts/me/tickets?size=0
Authorization: Bearer {{buyerToken}}

### size vượt giới hạn
# Mong đợi 400 ERR_PAGE_SIZE.
GET {{baseUrl}}/api/v1/accounts/me/tickets?size=101
Authorization: Bearer {{buyerToken}}

### Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED.
GET {{baseUrl}}/api/v1/accounts/me/tickets

### Booking không phản hồi
# Không gửi được bằng request đơn lẻ: tạm dừng Booking (hoặc đặt BOOKING_GRPC_TARGET sai) rồi gửi lại
# request đầu tiên của file. Mong đợi 503 TICKET_BOOKING_UNAVAILABLE.

### Catalog không phản hồi
# Không gửi được bằng request đơn lẻ: tạm dừng Catalog (hoặc đặt CATALOG_GRPC_TARGET sai) rồi gửi lại
# request đầu tiên của file. Mong đợi 503 TICKET_CATALOG_UNAVAILABLE. Nếu Catalog chạy nhưng không có
# suất diễn của vé, mong đợi 404 TICKET_SESSION_NOT_FOUND.
