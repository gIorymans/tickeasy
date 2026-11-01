# Chuyển language mode sang HTTP để dùng Send Request.
# Cần eventId của tổ chức. PUT thay toàn bộ chính sách và ghi dữ liệu; phải gửi đủ cả ba trường.
# maxTicketsPerAccount là null (dùng mặc định nền tảng) hoặc số nguyên từ 2 đến 4.
# saleStartAt và saleEndAt là tùy chọn: bỏ cả hai thì giữ khung bán đang lưu; gửi thì phải đủ hai đầu và kết thúc sau khi mở (CATALOG_SALES_POLICY_SALE_WINDOW_INVALID).
# publishedEventId là event đã duyệt/mở bán (cùng dữ liệu file 11, 18, 20): chính sách bán vé vẫn sửa được, không cần duyệt lại.
@baseUrl = http://localhost:8080
@organizerEmail = org@tickeasy.test
@organizerPassword = P@ssw0rd
@checkerEmail = checker@tickeasy.test
@eventId = 00000000-0000-4000-8000-000000000031
@publishedEventId = 00000000-0000-4000-8000-000000000014
@missingEventId = 00000000-0000-4000-8000-000000000099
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

### 200: lưu chính sách đầy đủ; gửi lặp cho cùng kết quả (idempotent)
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sales-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"maxTicketsPerAccount":4,"waitingRoomEnabled":true,"recipientIdentityRequired":false}

### 200: lưu kèm khung bán của sự kiện
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sales-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"maxTicketsPerAccount":4,"waitingRoomEnabled":true,"recipientIdentityRequired":false,"saleStartAt":"2027-01-01T00:00:00Z","saleEndAt":"2027-11-30T00:00:00Z"}

### 400 CATALOG_SALES_POLICY_SALE_WINDOW_INVALID: chỉ gửi một đầu
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sales-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"maxTicketsPerAccount":4,"waitingRoomEnabled":true,"recipientIdentityRequired":false,"saleStartAt":"2027-01-01T00:00:00Z"}

### 200: biên dưới của giới hạn tài khoản (2)
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sales-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"maxTicketsPerAccount":2,"waitingRoomEnabled":false,"recipientIdentityRequired":true}

### 200: null = dùng giới hạn mặc định của nền tảng
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sales-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"maxTicketsPerAccount":null,"waitingRoomEnabled":false,"recipientIdentityRequired":false}

### 200: event đã duyệt/mở bán vẫn sửa được chính sách bán vé
# Ghi dữ liệu event 14. Nếu event ở trạng thái chờ duyệt, hoàn thành hoặc đã hủy thì trả 409 CATALOG_EVENT_STATE_CONFLICT.
PUT {{baseUrl}}/api/v1/organizations/current/events/{{publishedEventId}}/sales-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"maxTicketsPerAccount":4,"waitingRoomEnabled":false,"recipientIdentityRequired":false}

### 400 CATALOG_SALES_POLICY_MAX_TICKETS_INVALID: giới hạn 1 dưới biên (2)
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sales-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"maxTicketsPerAccount":1,"waitingRoomEnabled":false,"recipientIdentityRequired":false}

### 400 CATALOG_SALES_POLICY_MAX_TICKETS_INVALID: giới hạn 5 vượt biên (4)
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sales-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"maxTicketsPerAccount":5,"waitingRoomEnabled":false,"recipientIdentityRequired":false}

### 400 ERR_REQUEST_BODY_INVALID: giới hạn là chuỗi
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sales-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"maxTicketsPerAccount":"3","waitingRoomEnabled":false,"recipientIdentityRequired":false}

### 400 ERR_REQUEST_BODY_INVALID: giới hạn thập phân
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sales-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"maxTicketsPerAccount":2.5,"waitingRoomEnabled":false,"recipientIdentityRequired":false}

### 400 CATALOG_SALES_POLICY_RECIPIENT_IDENTITY_REQUIRED: thiếu trường (PUT thay toàn bộ)
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sales-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"maxTicketsPerAccount":4,"waitingRoomEnabled":true}

### 400 ERR_REQUEST_BODY_INVALID: cờ không phải boolean
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sales-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"maxTicketsPerAccount":4,"waitingRoomEnabled":"true","recipientIdentityRequired":false}

### 400 CATALOG_SALES_POLICY_WAITING_ROOM_REQUIRED: cờ là null
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sales-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"maxTicketsPerAccount":4,"waitingRoomEnabled":null,"recipientIdentityRequired":false}

### 400 ERR_REQUEST_BODY_UNKNOWN_FIELD: trường lạ
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sales-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"maxTicketsPerAccount":4,"waitingRoomEnabled":true,"recipientIdentityRequired":false,"extra":1}

### 400 CATALOG_SALES_POLICY_RECIPIENT_IDENTITY_REQUIRED: body rỗng
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sales-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{}

### 400 ERR_REQUEST_BODY_INVALID: JSON sai cú pháp
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sales-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"maxTicketsPerAccount":

### 404 CATALOG_EVENT_NOT_FOUND
PUT {{baseUrl}}/api/v1/organizations/current/events/{{missingEventId}}/sales-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"maxTicketsPerAccount":4,"waitingRoomEnabled":false,"recipientIdentityRequired":false}

### 400 CATALOG_EVENT_ID_INVALID
PUT {{baseUrl}}/api/v1/organizations/current/events/not-a-uuid/sales-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"maxTicketsPerAccount":4,"waitingRoomEnabled":false,"recipientIdentityRequired":false}

### 403 ERR_FORBIDDEN: nhân viên soát vé không có quyền ghi
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sales-policy
Authorization: Bearer {{checkerToken}}
Content-Type: application/json

{"maxTicketsPerAccount":4,"waitingRoomEnabled":false,"recipientIdentityRequired":false}

### 401 ERR_UNAUTHORIZED: thiếu token
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/sales-policy
Content-Type: application/json

{"maxTicketsPerAccount":4,"waitingRoomEnabled":false,"recipientIdentityRequired":false}

# Một request đơn lẻ không xác minh được ghi đồng thời; xung đột revision trả 409 CATALOG_EVENT_CONCURRENT_UPDATE.
