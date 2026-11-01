# Chuyển language mode sang HTTP để dùng Send Request.
# Cần eventId nháp; hai request chuẩn bị tạo hạng vé và price tier để PATCH.
# Khoảng TIME là [startsAt, endsAt); PATCH so sánh với tier TIME khác cùng hạng, bỏ qua chính ID đang sửa.
@baseUrl = http://localhost:8080
@organizerEmail = org@tickeasy.test
@organizerPassword = P@ssw0rd
@eventId = 00000000-0000-4000-8000-000000000031
@ticketTypeId = {{createTicketType.response.body.data.id}}
@priceTierId = {{createPriceTier.response.body.data.id}}
@missingPriceTierId = 507f1f77bcf86cd799439099
@organizerToken = {{loginOrganizer.response.body.data.accessToken}}

### Đăng nhập ban tổ chức
# @name loginOrganizer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{"email":"{{organizerEmail}}","password":"{{organizerPassword}}"}

### 201: chuẩn bị hạng vé thử nghiệm
# @name createTicketType
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"name":{"vi":"Vé đứng để sửa ưu đãi","en":"Standing offer edit"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 201: chuẩn bị price tier loại QUANTITY
# @name createPriceTier
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types/{{ticketTypeId}}/price-tiers
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"QUANTITY","price":200000,"quantity":20}

### 200: cập nhật giá; gửi lặp giữ cùng nội dung
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types/{{ticketTypeId}}/price-tiers/{{priceTierId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"price":190000}

### 400 CATALOG_PRICE_TIER_QUANTITY_EXCEEDS_TOTAL: quantity vượt tổng vé
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types/{{ticketTypeId}}/price-tiers/{{priceTierId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"quantity":1000000}

### 400 CATALOG_PRICE_TIER_ID_INVALID
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types/{{ticketTypeId}}/price-tiers/bad-id
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"price":190000}

### 404 CATALOG_PRICE_TIER_NOT_FOUND
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types/{{ticketTypeId}}/price-tiers/{{missingPriceTierId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"price":190000}

### 200: đổi loại TIME/QUANTITY; điều kiện của loại cũ bị xóa, phải gửi đủ điều kiện của loại mới
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types/{{ticketTypeId}}/price-tiers/{{priceTierId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"QUANTITY","quantity":10}

### 201: chuẩn bị một TIME tier khác để kiểm tra xung đột
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types/{{ticketTypeId}}/price-tiers
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"TIME","price":210000,"startsAt":"2027-02-01T00:00:00Z","endsAt":"2027-03-01T00:00:00Z"}

### 409 CATALOG_PRICE_TIER_TIME_OVERLAP: đổi QUANTITY sang TIME giao khoảng vừa tạo
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types/{{ticketTypeId}}/price-tiers/{{priceTierId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"TIME","startsAt":"2027-02-15T00:00:00Z","endsAt":"2027-03-15T00:00:00Z"}

### 200: tiếp giáp tại 01/03 được chấp nhận; tier trước kết thúc đúng lúc tier sau bắt đầu
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types/{{ticketTypeId}}/price-tiers/{{priceTierId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"TIME","startsAt":"2027-03-01T00:00:00Z","endsAt":"2027-04-01T00:00:00Z"}

### 200: chỉ sửa giá TIME tier, không xung đột với chính mình
PATCH {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types/{{ticketTypeId}}/price-tiers/{{priceTierId}}
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"price":180000}
