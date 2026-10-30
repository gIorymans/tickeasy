# Chuyển language mode sang HTTP để dùng Send Request.
# Cần eventId nháp (DRAFT/REJECTED) và FINANCE_DEFAULTS có buyerCancellationMaxRefundRateBp = 8000 (trần mặc định).
# reviewedEventId là event đã duyệt (cùng dữ liệu file 11, 18, 20): đổi chính sách hoàn vé phải qua duyệt lại.
# PUT thay toàn bộ chính sách và ghi dữ liệu. version luôn null ở bản nháp, được cấp khi duyệt.
@baseUrl = http://localhost:8080
@organizerEmail = org@tickeasy.test
@organizerPassword = P@ssw0rd
@checkerEmail = checker@tickeasy.test
@eventId = 00000000-0000-4000-8000-000000000031
@reviewedEventId = 00000000-0000-4000-8000-000000000014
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

### 200: không hoàn vé; tiers bỏ trống hoặc []; gửi lặp cho cùng kết quả (idempotent)
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"NON_REFUNDABLE","description":{"vi":"Không hoàn vé sau khi thanh toán","en":"No refunds after payment"}}

### 200: hoàn theo mốc thời gian; gửi tier lộn xộn, phản hồi sắp xếp từ xa đến gần giờ diễn
# 336 giờ = 14 ngày hoàn 70%, 168 giờ = 7 ngày hoàn 50%, 24 giờ hoàn 0%.
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"TIERED","description":{"vi":"Hoàn theo thời điểm hủy","en":"Refund by cancellation time"},"tiers":[{"minHoursBeforeSession":168,"refundRateBp":5000},{"minHoursBeforeSession":336,"refundRateBp":7000},{"minHoursBeforeSession":24,"refundRateBp":0}]}

### 200: biên trần hoàn 8000 bp và mốc 0 giờ
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"TIERED","description":{"vi":"Hoàn tối đa","en":"Maximum refund"},"tiers":[{"minHoursBeforeSession":72,"refundRateBp":8000},{"minHoursBeforeSession":0,"refundRateBp":8000}]}

### 400 CATALOG_REFUND_POLICY_RATE_INVALID: tỷ lệ 8001 vượt trần 8000
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"TIERED","description":{"vi":"Vượt trần","en":"Over cap"},"tiers":[{"minHoursBeforeSession":72,"refundRateBp":8001}]}

### 400 CATALOG_REFUND_POLICY_RATE_INVALID: tỷ lệ âm
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"TIERED","description":{"vi":"Âm","en":"Negative"},"tiers":[{"minHoursBeforeSession":72,"refundRateBp":-1}]}

### 400 CATALOG_REFUND_POLICY_HOURS_INVALID: số giờ âm
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"TIERED","description":{"vi":"Giờ âm","en":"Negative hours"},"tiers":[{"minHoursBeforeSession":-1,"refundRateBp":1000}]}

### 400 CATALOG_REFUND_POLICY_HOURS_DUPLICATED: hai tier trùng minHoursBeforeSession
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"TIERED","description":{"vi":"Trùng mốc","en":"Duplicate"},"tiers":[{"minHoursBeforeSession":72,"refundRateBp":5000},{"minHoursBeforeSession":72,"refundRateBp":3000}]}

### 400 CATALOG_REFUND_POLICY_RATE_ORDER_INVALID: càng gần giờ diễn tỷ lệ hoàn lại tăng
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"TIERED","description":{"vi":"Tăng dần","en":"Increasing"},"tiers":[{"minHoursBeforeSession":336,"refundRateBp":3000},{"minHoursBeforeSession":168,"refundRateBp":5000}]}

### 400 CATALOG_REFUND_POLICY_TIERS_INVALID: TIERED nhưng không có tier
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"TIERED","description":{"vi":"Thiếu tier","en":"No tiers"},"tiers":[]}

### 400 CATALOG_REFUND_POLICY_TIERS_INVALID: NON_REFUNDABLE nhưng có tier
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"NON_REFUNDABLE","description":{"vi":"Có tier","en":"With tiers"},"tiers":[{"minHoursBeforeSession":72,"refundRateBp":1000}]}

### 400 CATALOG_REFUND_POLICY_TYPE_INVALID: type không hợp lệ
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"FULL_REFUND","description":{"vi":"Sai loại","en":"Wrong type"}}

### 400 CATALOG_REFUND_POLICY_DESCRIPTION_REQUIRED: thiếu description
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"NON_REFUNDABLE"}

### 400 CATALOG_REFUND_POLICY_DESCRIPTION_INVALID: description thiếu bản tiếng Anh
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"NON_REFUNDABLE","description":{"vi":"Chỉ tiếng Việt"}}

### 400 ERR_REQUEST_BODY_UNKNOWN_FIELD: tier có trường lạ
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"TIERED","description":{"vi":"Trường lạ","en":"Extra"},"tiers":[{"minHoursBeforeSession":72,"refundRateBp":1000,"id":"x"}]}

### 400 ERR_REQUEST_BODY_INVALID: tiers không phải mảng
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"TIERED","description":{"vi":"Sai kiểu","en":"Wrong shape"},"tiers":"72"}

### 400 CATALOG_REFUND_POLICY_DESCRIPTION_REQUIRED: body rỗng
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{}

### 400 ERR_REQUEST_BODY_INVALID: JSON sai cú pháp
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":

### 404 CATALOG_EVENT_NOT_FOUND
PUT {{baseUrl}}/api/v1/organizations/current/events/{{missingEventId}}/refund-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"NON_REFUNDABLE","description":{"vi":"Không hoàn","en":"No refund"}}

### 400 CATALOG_EVENT_ID_INVALID
PUT {{baseUrl}}/api/v1/organizations/current/events/not-a-uuid/refund-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"NON_REFUNDABLE","description":{"vi":"Không hoàn","en":"No refund"}}

### 409 CATALOG_EVENT_REVIEW_REQUIRED: event đã duyệt không đổi trực tiếp chính sách hoàn vé
PUT {{baseUrl}}/api/v1/organizations/current/events/{{reviewedEventId}}/refund-policy
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{"type":"NON_REFUNDABLE","description":{"vi":"Không hoàn","en":"No refund"}}

### 403 ERR_FORBIDDEN: nhân viên soát vé không có quyền ghi
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-policy
Authorization: Bearer {{checkerToken}}
Content-Type: application/json

{"type":"NON_REFUNDABLE","description":{"vi":"Không hoàn","en":"No refund"}}

### 401 ERR_UNAUTHORIZED: thiếu token
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/refund-policy
Content-Type: application/json

{"type":"NON_REFUNDABLE","description":{"vi":"Không hoàn","en":"No refund"}}

# 503 CATALOG_FINANCE_CONFIG_UNAVAILABLE chỉ xảy ra khi FINANCE_DEFAULTS thiếu; không tái hiện được bằng request đơn lẻ.
# Một request đơn lẻ không xác minh được ghi đồng thời; xung đột revision trả 409 CATALOG_EVENT_CONCURRENT_UPDATE.
