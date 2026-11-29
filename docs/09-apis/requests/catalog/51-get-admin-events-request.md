# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# API: GET /api/v1/admin/events - danh sách sự kiện đã duyệt cho quản lý nền tảng.
#   saleState = ON_SALE (mặc định): status PUBLISHED và isSalePaused = false.
#   saleState = SALE_PAUSED: status PUBLISHED và isSalePaused = true.
#   saleState = UPCOMING: status APPROVED (đã duyệt, chưa đến saleStartAt; EventSaleOpeningScheduler
#     chuyển sang PUBLISHED khi đến giờ mở bán).
#   Sắp xếp: UPCOMING theo saleStartAt tăng dần (sắp mở bán lên đầu), hai trạng thái còn lại theo
#   saleEndAt tăng dần (sắp đóng bán lên đầu). Không có số vé bán: số liệu đó thuộc Booking/Analytics.
# Dữ liệu chuẩn bị:
#   1. Identity: seed-test-data.sql (docs/09-apis/requests/identity/README.md mục 1) cho admin@tickeasy.test,
#      rep@tickeasy.test và tổ chức A ...a1.
#   2. Catalog: ít nhất một sự kiện PUBLISHED đang bán, một sự kiện PUBLISHED tạm dừng bán (bật qua
#      POST /api/v1/organizations/current/events/{eventId}/sales-pause) và một sự kiện đã duyệt có
#      saleStartAt trong tương lai (status APPROVED).
@baseUrl = http://localhost:8080
@password = P@ssw0rd
@orgId = 00000000-0000-4000-8000-0000000000a1
@adminToken = {{loginAdmin.response.body.data.accessToken}}
@organizerToken = {{loginOrganizer.response.body.data.accessToken}}

### Đăng nhập: Quản lý nền tảng
# @name loginAdmin
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "admin@tickeasy.test",
  "password": "{{password}}"
}

### Đăng nhập: Quản lý tổ chức (không phải admin)
# @name loginOrganizer
POST {{baseUrl}}/api/v1/sessions
Content-Type: application/json

{
  "email": "rep@tickeasy.test",
  "password": "{{password}}"
}

### 1. Happy case: sự kiện đang bán, trang đầu
# Mong đợi 200, data.content[] mỗi phần tử có saleState = ON_SALE, pausedAt = null, currency = VND,
#   nextSessionStartsAt và upcomingSessionCount tính từ suất SCHEDULED chưa kết thúc;
#   data.totalElements = số sự kiện PUBLISHED chưa tạm dừng.
GET {{baseUrl}}/api/v1/admin/events?page=0&size=20
Authorization: Bearer {{adminToken}}

### 2. Sự kiện tạm dừng bán
# Mong đợi 200, mọi phần tử saleState = SALE_PAUSED, có pausedAt; pauseReason nếu BTC nhập lý do.
GET {{baseUrl}}/api/v1/admin/events?saleState=SALE_PAUSED&page=0&size=20
Authorization: Bearer {{adminToken}}

### 2b. Sự kiện chuẩn bị bán
# Mong đợi 200, mọi phần tử saleState = UPCOMING, saleStartAt sau thời điểm gọi, sắp theo saleStartAt tăng dần.
GET {{baseUrl}}/api/v1/admin/events?saleState=UPCOMING&page=0&size=20
Authorization: Bearer {{adminToken}}

### 3. Tìm theo tên hoặc slug (không phân biệt hoa thường)
# Mong đợi 200, chỉ các sự kiện có name.vi, name.en hoặc slug chứa từ khóa.
GET {{baseUrl}}/api/v1/admin/events?q=concert
Authorization: Bearer {{adminToken}}

### 4. Lọc theo tổ chức
# Mong đợi 200, mọi phần tử orgId = {{orgId}}.
GET {{baseUrl}}/api/v1/admin/events?orgId={{orgId}}
Authorization: Bearer {{adminToken}}

### 5. saleState không hợp lệ
# Mong đợi 400 CATALOG_EVENT_SEARCH_FILTER_INVALID.
GET {{baseUrl}}/api/v1/admin/events?saleState=SOLD_OUT
Authorization: Bearer {{adminToken}}

### 6. orgId không phải UUID
# Mong đợi 400 CATALOG_EVENT_SEARCH_FILTER_INVALID.
GET {{baseUrl}}/api/v1/admin/events?orgId=abc
Authorization: Bearer {{adminToken}}

### 7. Từ khóa quá 100 ký tự
# Mong đợi 400 CATALOG_EVENT_SEARCH_KEYWORD_INVALID.
GET {{baseUrl}}/api/v1/admin/events?q=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
Authorization: Bearer {{adminToken}}

### 8. size vượt 100
# Mong đợi 400 INVALID_PAGE_SIZE.
GET {{baseUrl}}/api/v1/admin/events?size=101
Authorization: Bearer {{adminToken}}

### 9. Tài khoản không phải PLATFORM_ADMIN
# Mong đợi 403.
GET {{baseUrl}}/api/v1/admin/events
Authorization: Bearer {{organizerToken}}

### 10. Không có token
# Mong đợi 401 ERR_UNAUTHORIZED tại Gateway.
GET {{baseUrl}}/api/v1/admin/events
