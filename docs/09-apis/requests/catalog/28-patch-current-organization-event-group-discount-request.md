# Chuyển language mode sang HTTP để dùng Send Request.
# Cần eventId nháp (DRAFT/REJECTED); reviewedEventId là event đã duyệt (cùng dữ liệu với file 11, 18, 20).
# Request chuẩn bị tạo hạng vé giá 250000, maxPerOrder 4 và một ưu đãi nhóm để PATCH. Hạng vé của ưu đãi không đổi được.
@baseUrl = http://localhost:8080
@organizerEmail = org@tickeasy.test
@organizerPassword = P@ssw0rd
@checkerEmail = checker@tickeasy.test
@eventId = 00000000-0000-4000-8000-000000000031
@reviewedEventId = 00000000-0000-4000-8000-000000000014
@missingGroupDiscountId = 507f1f77bcf86cd799439099
@ticketTypeId = {{createTicketType.response.body.data.id}}
@groupDiscountId = {{createGroupDiscount.response.body.data.id}}
@organizerToken = {{loginOrganizer.response.body.data.accessToken}}
@checkerToken = {{loginChecker.response.body.data.accessToken}}

### Đăng nhập ban tổ chức
# @name loginOrganizer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{"email":"{{organizerEmail}}","password":"{{organizerPassword}}"}

### Đăng nhập nhân viên soát vé
# @name loginChecker
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{"email":"{{checkerEmail}}","password":"{{organizerPassword}}"}

### 201: chuẩn bị hạng vé; ghi dữ liệu
# @name createTicketType
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng để sửa ưu đãi","en":"Standing to edit offer"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 201: chuẩn bị ưu đãi nhóm 10% từ 4 vé; ghi dữ liệu
# @name createGroupDiscount
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"ticketTypeId":"{{ticketTypeId}}","minQuantity":4,"discountType":"PERCENTAGE","discountRateBp":1000}

### 200: đổi số lượng tối thiểu; gửi lặp cho cùng kết quả (idempotent)
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts/{{groupDiscountId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"minQuantity":3}

### 200: đổi tỷ lệ về biên 1 bp
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts/{{groupDiscountId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"discountRateBp":1}

### 200: chuyển sang giảm số tiền cố định; bắt buộc gửi discountAmount, discountRateBp trở thành null
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts/{{groupDiscountId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"discountType":"FIXED_AMOUNT","discountAmount":50000}

### 400 CATALOG_GROUP_DISCOUNT_CONFIGURATION_INVALID: gửi discountRateBp khi loại hiện tại là FIXED_AMOUNT
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts/{{groupDiscountId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"discountRateBp":500}

### 400 CATALOG_GROUP_DISCOUNT_CONFIGURATION_INVALID: đổi lại PERCENTAGE nhưng không gửi discountRateBp
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts/{{groupDiscountId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"discountType":"PERCENTAGE"}

### 400 CATALOG_GROUP_DISCOUNT_AMOUNT_EXCEEDS_ORDER_VALUE: số tiền giảm không nhỏ hơn giá niêm yết của số lượng tối thiểu (3 x 250000 = 750000)
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts/{{groupDiscountId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"discountAmount":750000}

### 400 CATALOG_GROUP_DISCOUNT_MIN_QUANTITY_EXCEEDS_ORDER_LIMIT: minQuantity vượt maxPerOrder (4)
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts/{{groupDiscountId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"minQuantity":5}

### 400 ERR_REQUEST_BODY_UNKNOWN_FIELD: không được đổi ticketTypeId
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts/{{groupDiscountId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"ticketTypeId":"{{ticketTypeId}}"}

### 400 CATALOG_GROUP_DISCOUNT_PATCH_INVALID: body rỗng
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts/{{groupDiscountId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{}

### 400 CATALOG_GROUP_DISCOUNT_PATCH_INVALID: giá trị null
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts/{{groupDiscountId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"minQuantity":null}

### 400 CATALOG_GROUP_DISCOUNT_ID_INVALID
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts/bad-id
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"minQuantity":3}

### 404 CATALOG_GROUP_DISCOUNT_NOT_FOUND
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts/{{missingGroupDiscountId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"minQuantity":3}

### 409 CATALOG_EVENT_REVIEW_REQUIRED: event đã duyệt không sửa trực tiếp
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{reviewedEventId}}/group-discounts/{{missingGroupDiscountId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"minQuantity":3}

### 403 ERR_FORBIDDEN: nhân viên soát vé không có quyền ghi
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts/{{groupDiscountId}}
Authorization: Bearer {{checkerToken}}
Content-Type: application/json

{"minQuantity":3}

### 401 ERR_UNAUTHORIZED: thiếu token
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts/{{groupDiscountId}}
Content-Type: application/json

{"minQuantity":3}

# Một request đơn lẻ không xác minh được ghi đồng thời; xung đột revision trả 409 CATALOG_EVENT_CONCURRENT_UPDATE.

### 200: chuyển ưu đãi sang hạng vé khác; 409 CATALOG_GROUP_DISCOUNT_CONFLICT nếu hạng đích đã có ưu đãi nhóm
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts/{{groupDiscountId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"ticketTypeId":"{{ticketTypeId}}"}
