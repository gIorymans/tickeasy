# Chuyển language mode sang HTTP để dùng Send Request.
# Cần eventId nháp; request chuẩn bị tạo hạng vé trước khi PATCH.
@baseUrl = http://localhost:8080
@organizerEmail = org@tickeasy.test
@organizerPassword = P@ssw0rd
@eventId = 00000000-0000-4000-8000-000000000031
@ticketTypeId = {{createTicketType.response.body.data.id}}
@missingTicketTypeId = 00000000-0000-4000-8000-000000000b99
@organizerToken = {{loginOrganizer.response.body.data.accessToken}}

### Đăng nhập ban tổ chức
# @name loginOrganizer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{"email":"{{organizerEmail}}","password":"{{organizerPassword}}"}

### 201: chuẩn bị hạng vé thử nghiệm; tạo thêm một hạng vé trong event
# @name createTicketType
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng để sửa","en":"Standing to edit"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 200: đổi tên; gửi lặp giữ cùng nội dung
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types/{{ticketTypeId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng cập nhật","en":"Updated standing"}}

### 400 CATALOG_TICKET_TYPE_MAX_PER_ORDER_EXCEEDS_QUANTITY: maxPerOrder vượt totalQuantity
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types/{{ticketTypeId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"maxPerOrder":1000000}

### 400 CATALOG_TICKET_TYPE_ID_INVALID
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types/bad-id
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"price":200000}

### 404 CATALOG_TICKET_TYPE_NOT_FOUND
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types/{{missingTicketTypeId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"price":200000}

# Một request đơn lẻ không xác minh được xung đột cập nhật đồng thời.
