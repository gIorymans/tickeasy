# Chuyển language mode sang HTTP để dùng Send Request.
# Cần eventId nháp; request chuẩn bị tạo hạng vé giá 250000 trước khi thêm price tier.
# Khoảng TIME là [startsAt, endsAt): được tiếp giáp, không được giao nhau trong cùng hạng vé.
@baseUrl = http://localhost:8080
@organizerEmail = org@tickeasy.test
@organizerPassword = P@ssw0rd
@eventId = 00000000-0000-4000-8000-000000000031
@ticketTypeId = {{createTicketType.response.body.data.id}}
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

{"name":{"vi":"Vé đứng thử ưu đãi","en":"Standing offer test"},"price":250000,"totalQuantity":100,"seatType":"GA","zones":["GA"],"maxPerOrder":4,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 201: thêm ưu đãi theo số lượng; POST lặp tạo ID khác
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types/{{ticketTypeId}}/price-tiers
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"QUANTITY","price":200000,"quantity":20}

### 201: thêm ưu đãi theo thời gian
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types/{{ticketTypeId}}/price-tiers
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"TIME","price":210000,"startsAt":"2027-02-01T00:00:00Z","endsAt":"2027-03-01T00:00:00Z"}

### 409 CATALOG_PRICE_TIER_TIME_OVERLAP: giao với khoảng TIME vừa tạo của cùng hạng vé
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types/{{ticketTypeId}}/price-tiers
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"TIME","price":200000,"startsAt":"2027-02-15T00:00:00Z","endsAt":"2027-03-15T00:00:00Z"}

### 400 CATALOG_PRICE_TIER_PRICE_NOT_DISCOUNTED: giá ưu đãi không thấp hơn giá niêm yết
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types/{{ticketTypeId}}/price-tiers
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"QUANTITY","price":250000,"quantity":20}

### 400 CATALOG_PRICE_TIER_CONFIGURATION_INVALID: thiếu quantity
POST {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/ticket-types/{{ticketTypeId}}/price-tiers
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"QUANTITY","price":200000}
