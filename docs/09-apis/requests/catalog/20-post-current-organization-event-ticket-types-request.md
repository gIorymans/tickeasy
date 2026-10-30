# Chuyển language mode sang HTTP để dùng Send Request.
# Cần eventId là DRAFT/REJECTED của tổ chức; các POST hợp lệ tạo thêm hạng vé mới.
@baseUrl = http://localhost:8080
@organizerEmail = org@tickeasy.test
@organizerPassword = P@ssw0rd
@eventId = 00000000-0000-4000-8000-000000000031
@reviewedEventId = 00000000-0000-4000-8000-000000000014
@missingEventId = 00000000-0000-4000-8000-000000000099
@organizerToken = {{loginOrganizer.response.body.data.accessToken}}

### Đăng nhập ban tổ chức
# @name loginOrganizer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{"email":"{{organizerEmail}}","password":"{{organizerPassword}}"}

### 201: tạo hạng vé GA, header Location; POST lặp sẽ tạo ID khác
# @name createTicketType
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng kiểm tra","en":"Manual standing"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 400 CATALOG_TICKET_TYPE_MAX_PER_ORDER_REQUIRED: thiếu trường; báo lỗi của trường đầu tiên theo thứ tự chữ cái.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Thiếu giá","en":"No price"}}

### 400 CATALOG_TICKET_TYPE_NAME_REQUIRED
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"price":250000,"totalQuantity":100,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 400 CATALOG_LOCALIZED_EN_REQUIRED: thiếu bản dịch.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Chỉ tiếng Việt"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 400 CATALOG_TICKET_TYPE_PRICE_INVALID: giá âm.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng","en":"Standing"},"price":-1,"totalQuantity":100,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 400 CATALOG_TICKET_TYPE_QUANTITY_INVALID: số lượng bằng 0.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng","en":"Standing"},"price":250000,"totalQuantity":0,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 400 CATALOG_TICKET_TYPE_SEAT_TYPE_INVALID
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng","en":"Standing"},"price":250000,"totalQuantity":100,"seatType":"STANDING","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 400 CATALOG_TICKET_TYPE_ZONES_REQUIRED: danh sách khu vực rỗng.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng","en":"Standing"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":[],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 400 CATALOG_TICKET_TYPE_ZONE_INVALID: khu vực rỗng.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng","en":"Standing"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":[""],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 400 CATALOG_TICKET_TYPE_ZONES_DUPLICATED
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng","en":"Standing"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":["GA","GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 400 CATALOG_TICKET_TYPE_MAX_PER_ORDER_INVALID
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng","en":"Standing"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":["GA"],"maxPerOrder":0,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 400 CATALOG_TICKET_TYPE_MAX_PER_ORDER_EXCEEDS_QUANTITY
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng","en":"Standing"},"price":250000,"totalQuantity":2,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 400 CATALOG_TICKET_TYPE_SALE_WINDOW_INVALID: saleEndAt không sau saleStartAt.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng","en":"Standing"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-01-01T00:00:00Z"}

### 400 CATALOG_TICKET_TYPE_SALE_OUTSIDE_EVENT_WINDOW: cần sự kiện đã đặt saleStartAt/saleEndAt.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng","en":"Standing"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2000-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 400 CATALOG_TICKET_TYPE_ZONE_NOT_FOUND: cần sự kiện đã chọn sơ đồ ghế.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng","en":"Standing"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":["not-in-seat-map"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 400 CATALOG_TICKET_TYPE_QUANTITY_EXCEEDS_CAPACITY: cần sự kiện đã chọn sơ đồ ghế có khu vực GA.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng","en":"Standing"},"price":250000,"totalQuantity":1000000,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 400 ERR_REQUEST_BODY_INVALID: giá là chuỗi.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng","en":"Standing"},"price":"250000","totalQuantity":100,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 400 ERR_REQUEST_BODY_UNKNOWN_FIELD: price tier có API riêng.
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng","en":"Standing"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z","priceTiers":[]}

### 400 CATALOG_EVENT_ID_INVALID
POST {{baseUrl}}/api/v1/organizations/current/events/not-a-uuid/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng","en":"Standing"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 404 CATALOG_EVENT_NOT_FOUND
POST {{baseUrl}}/api/v1/organizations/current/events/{{missingEventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng","en":"Standing"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 401 ERR_UNAUTHORIZED: thiếu Bearer token
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Content-Type: application/json

{"name":{"vi":"Vé đứng","en":"Standing"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 409 CATALOG_EVENT_REVIEW_REQUIRED: sự kiện đã duyệt, không sửa cấu hình trực tiếp được nữa.
POST {{baseUrl}}/api/v1/organizations/current/events/{{reviewedEventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng","en":"Standing"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

# Một request đơn lẻ không xác minh được xung đột cập nhật đồng thời.
