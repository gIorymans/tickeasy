# Chuyển language mode sang HTTP để dùng Send Request.
# Cần eventId nháp; hai request chuẩn bị tạo hạng vé và price tier để DELETE.
@baseUrl = http://localhost:8080
@organizerEmail = org@tickeasy.test
@organizerPassword = P@ssw0rd
@eventId = 00000000-0000-4000-8000-000000000031
@ticketTypeId = {{createTicketType.response.body.data.id}}
@priceTierId = {{createPriceTier.response.body.data.id}}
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

{"name":{"vi":"Vé đứng để xóa ưu đãi","en":"Standing offer delete"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 201: chuẩn bị price tier loại QUANTITY
# @name createPriceTier
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types/{{ticketTypeId}}/price-tiers
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"QUANTITY","price":200000,"quantity":20}

### 200: xóa price tier thử nghiệm; body là ApiResponse không có data; chỉ gửi sau khi đã kiểm tra các API khác
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types/{{ticketTypeId}}/price-tiers/{{priceTierId}}
Authorization: Bearer {{organizerToken}}

### 404 CATALOG_PRICE_TIER_NOT_FOUND khi gửi lại sau request trên
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types/{{ticketTypeId}}/price-tiers/{{priceTierId}}
Authorization: Bearer {{organizerToken}}

### 400 CATALOG_PRICE_TIER_ID_INVALID
DELETE {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types/{{ticketTypeId}}/price-tiers/bad-id
Authorization: Bearer {{organizerToken}}
