# Chuyển language mode sang HTTP để dùng Send Request.
# Cần eventId nháp (DRAFT/REJECTED); reviewedEventId là event đã duyệt (cùng dữ liệu với file 11, 18, 20).
# Request chuẩn bị tạo hạng vé giá 250000, maxPerOrder 4. Mỗi hạng vé chỉ có tối đa một ưu đãi nhóm.
@baseUrl = http://localhost:8080
@organizerEmail = org@tickeasy.test
@organizerPassword = P@ssw0rd
@checkerEmail = checker@tickeasy.test
@eventId = 00000000-0000-4000-8000-000000000031
@reviewedEventId = 00000000-0000-4000-8000-000000000014
@missingEventId = 00000000-0000-4000-8000-000000000099
@missingTicketTypeId = 00000000-0000-4000-8000-000000000b99
@ticketTypeId = {{createTicketType.response.body.data.id}}
@secondTicketTypeId = {{createSecondTicketType.response.body.data.id}}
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

### 201: chuẩn bị hạng vé thứ nhất; ghi dữ liệu
# @name createTicketType
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng nhóm A","en":"Group standing A"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 201: chuẩn bị hạng vé thứ hai; ghi dữ liệu
# @name createSecondTicketType
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng nhóm B","en":"Group standing B"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 201: giảm theo phần trăm, mua từ 4 vé giảm 10% (1000 bp); ghi dữ liệu, header Location trỏ tới ưu đãi mới
# Phản hồi chỉ có discountRateBp; discountAmount là null.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"ticketTypeId":"{{ticketTypeId}}","minQuantity":4,"discountType":"PERCENTAGE","discountRateBp":1000}

### 409 CATALOG_GROUP_DISCOUNT_CONFLICT: hạng vé đã có ưu đãi nhóm (gửi sau request trên)
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"ticketTypeId":"{{ticketTypeId}}","minQuantity":3,"discountType":"PERCENTAGE","discountRateBp":500}

### 201: giảm số tiền cố định 100000 cho hạng vé thứ hai (nhỏ hơn 250000 x 4); ghi dữ liệu
# Phản hồi chỉ có discountAmount; discountRateBp là null. Số tiền trừ một lần cho mỗi đơn đủ điều kiện.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"ticketTypeId":"{{secondTicketTypeId}}","minQuantity":4,"discountType":"FIXED_AMOUNT","discountAmount":100000}

### 400 CATALOG_GROUP_DISCOUNT_MIN_QUANTITY_REQUIRED: thiếu minQuantity
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"ticketTypeId":"{{ticketTypeId}}","discountType":"PERCENTAGE","discountRateBp":1000}

### 400 CATALOG_GROUP_DISCOUNT_MIN_QUANTITY_INVALID: minQuantity = 1 (biên dưới là 2)
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"ticketTypeId":"{{ticketTypeId}}","minQuantity":1,"discountType":"PERCENTAGE","discountRateBp":1000}

### 400 CATALOG_GROUP_DISCOUNT_MIN_QUANTITY_EXCEEDS_ORDER_LIMIT: minQuantity vượt maxPerOrder của hạng vé (4)
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"ticketTypeId":"{{ticketTypeId}}","minQuantity":5,"discountType":"PERCENTAGE","discountRateBp":1000}

### 400 ERR_REQUEST_BODY_INVALID: minQuantity là chuỗi
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"ticketTypeId":"{{ticketTypeId}}","minQuantity":"4","discountType":"PERCENTAGE","discountRateBp":1000}

### 400 CATALOG_GROUP_DISCOUNT_RATE_INVALID: discountRateBp = 0
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"ticketTypeId":"{{ticketTypeId}}","minQuantity":4,"discountType":"PERCENTAGE","discountRateBp":0}

### 400 CATALOG_GROUP_DISCOUNT_RATE_INVALID: discountRateBp = 10000 (biên trên là 9999)
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"ticketTypeId":"{{ticketTypeId}}","minQuantity":4,"discountType":"PERCENTAGE","discountRateBp":10000}

### 400 CATALOG_GROUP_DISCOUNT_AMOUNT_EXCEEDS_ORDER_VALUE: số tiền giảm bằng giá niêm yết của 4 vé (250000 x 4)
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"ticketTypeId":"{{ticketTypeId}}","minQuantity":4,"discountType":"FIXED_AMOUNT","discountAmount":1000000}

### 400 CATALOG_GROUP_DISCOUNT_CONFIGURATION_INVALID: PERCENTAGE nhưng gửi discountAmount
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"ticketTypeId":"{{ticketTypeId}}","minQuantity":4,"discountType":"PERCENTAGE","discountAmount":100000}

### 400 CATALOG_GROUP_DISCOUNT_TYPE_INVALID: discountType không hợp lệ
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"ticketTypeId":"{{ticketTypeId}}","minQuantity":4,"discountType":"BUY_ONE_GET_ONE","discountRateBp":1000}

### 400 ERR_REQUEST_BODY_UNKNOWN_FIELD: trường lạ
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"ticketTypeId":"{{ticketTypeId}}","minQuantity":4,"discountType":"PERCENTAGE","discountRateBp":1000,"note":"x"}

### 400 CATALOG_GROUP_DISCOUNT_TICKET_TYPE_INVALID: ticketTypeId sai định dạng
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"ticketTypeId":"bad-id","minQuantity":4,"discountType":"PERCENTAGE","discountRateBp":1000}

### 400 CATALOG_GROUP_DISCOUNT_TYPE_REQUIRED: body rỗng
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{}

### 400 CATALOG_REQUEST_BODY_INVALID: JSON sai cú pháp
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"ticketTypeId":

### 404 CATALOG_TICKET_TYPE_NOT_FOUND: hạng vé không thuộc event
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"ticketTypeId":"{{missingTicketTypeId}}","minQuantity":4,"discountType":"PERCENTAGE","discountRateBp":1000}

### 404 CATALOG_EVENT_NOT_FOUND
POST {{baseUrl}}/api/v1/organizations/current/events/{{missingEventId}}/group-discounts
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"ticketTypeId":"{{missingTicketTypeId}}","minQuantity":4,"discountType":"PERCENTAGE","discountRateBp":1000}

### 400 CATALOG_EVENT_ID_INVALID
POST {{baseUrl}}/api/v1/organizations/current/events/not-a-uuid/group-discounts
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"ticketTypeId":"{{missingTicketTypeId}}","minQuantity":4,"discountType":"PERCENTAGE","discountRateBp":1000}

### 409 CATALOG_EVENT_REVIEW_REQUIRED: event đã duyệt không sửa trực tiếp
POST {{baseUrl}}/api/v1/organizations/current/events/{{reviewedEventId}}/group-discounts
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"ticketTypeId":"{{missingTicketTypeId}}","minQuantity":4,"discountType":"PERCENTAGE","discountRateBp":1000}

### 403 ERR_FORBIDDEN: nhân viên soát vé không có quyền ghi
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts
Authorization: Bearer {{checkerToken}}
Content-Type: application/json

{"ticketTypeId":"{{ticketTypeId}}","minQuantity":4,"discountType":"PERCENTAGE","discountRateBp":1000}

### 401 ERR_UNAUTHORIZED: thiếu token
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/group-discounts
Content-Type: application/json

{"ticketTypeId":"{{ticketTypeId}}","minQuantity":4,"discountType":"PERCENTAGE","discountRateBp":1000}

# POST lặp trên cùng hạng vé trả 409 (không tạo ưu đãi thứ hai). Một request đơn lẻ không xác minh được ghi đồng thời; xung đột revision trả 409 CATALOG_EVENT_CONCURRENT_UPDATE.
