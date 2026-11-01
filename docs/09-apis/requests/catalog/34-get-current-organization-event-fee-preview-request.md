# Chuyển language mode sang HTTP để dùng Send Request.
# Chỉ quản lý tổ chức xem được; nhân viên quản lý sự kiện và nhân viên soát vé nhận 403.
# Cần FINANCE_DEFAULTS có defaultFeeRateBp và gatewayPaymentFeeRateBp. Event chưa duyệt dùng phí mặc định nền tảng (platformFeeLocked=false).
# Ví dụ với phí nền tảng 500 bp và phí cổng 200 bp, giá 250000: platformFee 12500, gatewayFee 5000, netAmount 232500. Số thực tế theo cấu hình.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
@baseUrl = http://localhost:8080
@organizerEmail = org@tickeasy.test
@organizerPassword = P@ssw0rd
@eventManagerEmail = event-manager@tickeasy.test
@checkerEmail = checker@tickeasy.test
@eventId = 00000000-0000-4000-8000-000000000031
@missingEventId = 00000000-0000-4000-8000-000000000099
@ticketTypeId = {{createTicketType.response.body.data.id}}
@organizerToken = {{loginOrganizer.response.body.data.accessToken}}
@eventManagerToken = {{loginEventManager.response.body.data.accessToken}}
@checkerToken = {{loginChecker.response.body.data.accessToken}}

### Đăng nhập quản lý tổ chức
# @name loginOrganizer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{"email":"{{organizerEmail}}","password":"{{organizerPassword}}"}

### Đăng nhập nhân viên quản lý sự kiện
# @name loginEventManager
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{"email":"{{eventManagerEmail}}","password":"{{organizerPassword}}"}

### Đăng nhập nhân viên soát vé
# @name loginChecker
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{"email":"{{checkerEmail}}","password":"{{organizerPassword}}"}

### 201: chuẩn bị hạng vé giá 250000; ghi dữ liệu, tạo thêm một hạng vé trong event
# @name createTicketType
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng xem phí","en":"Standing fee preview"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 201: chuẩn bị mức giá ưu đãi 200000 theo số lượng; ghi dữ liệu
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types/{{ticketTypeId}}/price-tiers
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"QUANTITY","price":200000,"quantity":20}

### 200: xem trước phí
# data: currency, platformFeeRateBp, platformFeeSource, platformFeeLocked, gatewayPaymentFeeRateBp, financeConfigVersion, ticketTypes[].listPrice và priceTiers[].price (price, platformFee, gatewayFee, netAmount).
# Phí làm tròn half-up theo đồng. Ưu đãi nhóm và giảm giá của BTC không nằm trong ước tính này.
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/fee-preview
Authorization: Bearer {{organizerToken}}

### 403 ERR_FORBIDDEN: nhân viên quản lý sự kiện không được xem phí
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/fee-preview
Authorization: Bearer {{eventManagerToken}}

### 403 ERR_FORBIDDEN: nhân viên soát vé không được xem phí
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/fee-preview
Authorization: Bearer {{checkerToken}}

### 404 CATALOG_EVENT_NOT_FOUND
GET {{baseUrl}}/api/v1/organizations/current/events/{{missingEventId}}/fee-preview
Authorization: Bearer {{organizerToken}}

### 400 CATALOG_EVENT_ID_INVALID
GET {{baseUrl}}/api/v1/organizations/current/events/not-a-uuid/fee-preview
Authorization: Bearer {{organizerToken}}

### 401 ERR_UNAUTHORIZED: thiếu token
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/fee-preview

### 401 ERR_UNAUTHORIZED: token sai cố ý
GET {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/fee-preview
Authorization: Bearer invalid-token

# 503 CATALOG_FINANCE_CONFIG_UNAVAILABLE chỉ xảy ra khi FINANCE_DEFAULTS thiếu hoặc thiếu tỷ lệ phí; không tái hiện được bằng request đơn lẻ.
