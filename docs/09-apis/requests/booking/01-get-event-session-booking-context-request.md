# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
#
# CHUẨN BỊ DỮ LIỆU (dùng chung cho file 01-05):
# 1. Booking chạy profile dev, migration V004-V008 đã áp dụng (khởi động service là đủ).
#    Suất diễn và hạng vé là UUID; ghế, sơ đồ, danh mục, price tier, group discount vẫn là ObjectId.
# 2. Gửi 4 request "Chuẩn bị" bên dưới (gọi thẳng cổng Booking 8083, xem file 00): dựng read model
#    catalog_* và tồn kho Redis cho các sự kiện test. Đợi vài giây cho consumer xử lý rồi kiểm tra:
#      redis-cli GET inventory_ga:00000000-0000-4000-8000-00000000b401:00000000-0000-4000-8000-00000000b302   -> "3"
#      redis-cli HLEN seat_state:00000000-0000-4000-8000-00000000b401                              -> 8
#      redis-cli GET inventory_total:00000000-0000-4000-8000-00000000b401                          -> "61"
# 3. Đơn hàng seed cho ca hạn mức tài khoản đã có trong DB booking (other-user@tickeasy.test,
#    sự kiện b01): PAID 2 vé, PENDING_PAYMENT 1 vé, CANCELLED 3 vé (không tính). Chạy lại nếu mất:
#      DELETE FROM order_items WHERE order_id IN ('00000000-0000-4000-8000-000000000b51','00000000-0000-4000-8000-000000000b52','00000000-0000-4000-8000-000000000b53');
#      DELETE FROM orders WHERE id IN ('00000000-0000-4000-8000-000000000b51','00000000-0000-4000-8000-000000000b52','00000000-0000-4000-8000-000000000b53');
#      rồi INSERT lại 3 order (buyer e2d6023b-d816-4702-b263-1bd56b750ef8, event ...0b01) và 3 order_items
#      với quantity 2/1/3, status item VALID/VALID/CANCELLED.
# 4. Đặt lại tồn kho sau một lượt test (chỉ xóa key của dữ liệu test), rồi gửi lại 4 request Chuẩn bị:
#      redis-cli --scan --pattern '*00000000-0000-4000-8000-00000000b4*' | xargs redis-cli DEL
#      redis-cli --scan --pattern 'reservation_active:00000000-0000-4000-8000-000000000b0*' | xargs redis-cli DEL
#      redis-cli --scan --pattern 'booking:*:v2:00000000-0000-4000-8000-00000000b*' | xargs redis-cli DEL
# Sơ đồ suất 401: hàng A có 6 ghế A1-A6 (cột 1-6), hàng B có B1-B2; vé đứng còn 3 vé, maxPerOrder 4;
# hạng "Vé muộn" mở bán từ 2026-12-01; hạn mức 4 vé/tài khoản.
@baseUrl = http://localhost:8080
@bookingUrl = http://localhost:8083
@buyerEmail = user@tickeasy.test
@limitedBuyerEmail = other-user@tickeasy.test
@password = P@ssw0rd
@buyerToken = {{loginBuyer.response.body.data.accessToken}}
@limitedBuyerToken = {{loginLimitedBuyer.response.body.data.accessToken}}
@eventId = 00000000-0000-4000-8000-000000000b01
@sessionId = 00000000-0000-4000-8000-00000000b401
@cancelledSessionId = 00000000-0000-4000-8000-00000000b402
@pausedSessionId = 00000000-0000-4000-8000-00000000b4b1
@endedSessionId = 00000000-0000-4000-8000-00000000b4c1
@notStartedSessionId = 00000000-0000-4000-8000-00000000b4d1
@missingSessionId = 00000000-0000-4000-8000-00000000b499
@gaTicketTypeId = 00000000-0000-4000-8000-00000000b302

### Chuẩn bị 1: sự kiện b01 đang bán (ghế số A1-A6, B1-B2, vé đứng 3 vé, vé muộn chưa mở bán)
# Mong đợi 200, data.topic = event-lifecycle-events.
POST {{bookingUrl}}/api/v1/internal/dev/event-approvals
Content-Type: application/json

{
  "catalogEventId": "{{eventId}}",
  "orgId": "00000000-0000-4000-8000-0000000000a1",
  "categoryId": "507f1f77bcf86cd799439001",
  "slug": "dem-nhac-giu-cho-2026",
  "name": { "vi": "Đêm nhạc giữ chỗ", "en": "Reservation Night" },
  "status": "APPROVED",
  "saleStartAt": "2026-11-01T00:00:00Z",
  "saleEndAt": "2026-12-20T00:00:00Z",
  "approvedAt": "2026-11-10T03:00:00Z",
  "revision": 1,
  "feeRateBp": 500,
  "feeSource": "PLATFORM_DEFAULT",
  "currency": "VND",
  "salesPaused": false,
  "venueName": { "vi": "Nhà hát Hòa Bình", "en": "Hoa Binh Theatre" },
  "venueAddress": { "vi": "240 Ba Tháng Hai, Quận 10", "en": "240 Ba Thang Hai, District 10" },
  "venueLocation": { "lat": 10.7769, "lng": 106.6678 },
  "cityName": { "vi": "TP. Hồ Chí Minh", "en": "Ho Chi Minh City" },
  "salesPolicy": { "maxTicketsPerAccount": 4, "waitingRoomEnabled": false, "recipientIdentityRequired": false },
  "refundPolicy": { "type": "NON_REFUNDABLE", "version": "refund-policy-v1", "configVersion": "platform-refund-v1", "tiers": [] },
  "ticketTypes": [
    {
      "ticketTypeId": "00000000-0000-4000-8000-00000000b301",
      "name": { "vi": "VIP", "en": "VIP" },
      "seatType": "NUMBERED",
      "price": 1500000,
      "totalQuantity": 8,
      "maxPerOrder": 4,
      "saleStartAt": "2026-11-01T00:00:00Z",
      "saleEndAt": "2026-12-20T00:00:00Z",
      "zoneIds": ["ZONE_VIP"],
      "priceTiers": [],
      "groupDiscounts": []
    },
    {
      "ticketTypeId": "{{gaTicketTypeId}}",
      "name": { "vi": "Vé đứng", "en": "Standing" },
      "seatType": "GA",
      "price": 500000,
      "totalQuantity": 3,
      "maxPerOrder": 4,
      "saleStartAt": "2026-11-01T00:00:00Z",
      "saleEndAt": "2026-12-20T00:00:00Z",
      "zoneIds": ["ZONE_GA"],
      "priceTiers": [
        { "priceTierId": "65b000000000000000000311", "type": "TIME", "price": 400000, "startsAt": "2026-11-01T00:00:00Z", "endsAt": "2026-11-30T00:00:00Z", "quantity": null }
      ],
      "groupDiscounts": []
    },
    {
      "ticketTypeId": "00000000-0000-4000-8000-00000000b303",
      "name": { "vi": "Vé muộn", "en": "Late" },
      "seatType": "GA",
      "price": 600000,
      "totalQuantity": 50,
      "maxPerOrder": 2,
      "saleStartAt": "2026-12-01T00:00:00Z",
      "saleEndAt": "2026-12-20T00:00:00Z",
      "zoneIds": ["ZONE_GA"],
      "priceTiers": [],
      "groupDiscounts": []
    }
  ],
  "sessions": [
    {
      "sessionId": "{{sessionId}}",
      "sessionNo": 1,
      "startsAt": "2026-12-24T12:00:00Z",
      "endsAt": "2026-12-24T15:00:00Z",
      "checkinOpensAt": "2026-12-24T10:00:00Z",
      "checkinClosesAt": "2026-12-24T14:00:00Z",
      "status": "SCHEDULED",
      "seatMapId": "65b000000000000000000501",
      "zones": [
        { "zoneId": "ZONE_VIP", "name": "VIP", "color": "#E11D48", "type": "SEATED", "capacity": null },
        { "zoneId": "ZONE_GA", "name": "Standing", "color": "#2563EB", "type": "GA", "capacity": 53 }
      ],
      "seats": [
        { "seatId": "65b000000000000000000601", "zoneId": "ZONE_VIP", "row": "A", "col": 1, "label": "A1", "x": 40, "y": 40 },
        { "seatId": "65b000000000000000000602", "zoneId": "ZONE_VIP", "row": "A", "col": 2, "label": "A2", "x": 80, "y": 40 },
        { "seatId": "65b000000000000000000603", "zoneId": "ZONE_VIP", "row": "A", "col": 3, "label": "A3", "x": 120, "y": 40 },
        { "seatId": "65b000000000000000000604", "zoneId": "ZONE_VIP", "row": "A", "col": 4, "label": "A4", "x": 160, "y": 40 },
        { "seatId": "65b000000000000000000605", "zoneId": "ZONE_VIP", "row": "A", "col": 5, "label": "A5", "x": 200, "y": 40 },
        { "seatId": "65b000000000000000000606", "zoneId": "ZONE_VIP", "row": "A", "col": 6, "label": "A6", "x": 240, "y": 40 },
        { "seatId": "65b000000000000000000607", "zoneId": "ZONE_VIP", "row": "B", "col": 1, "label": "B1", "x": 40, "y": 80 },
        { "seatId": "65b000000000000000000608", "zoneId": "ZONE_VIP", "row": "B", "col": 2, "label": "B2", "x": 80, "y": 80 }
      ]
    },
    {
      "sessionId": "{{cancelledSessionId}}",
      "sessionNo": 2,
      "startsAt": "2026-12-25T12:00:00Z",
      "endsAt": "2026-12-25T15:00:00Z",
      "status": "CANCELLED",
      "zones": [],
      "seats": []
    }
  ]
}

### Chuẩn bị 2: sự kiện b02 đang tạm dừng bán
POST {{bookingUrl}}/api/v1/internal/dev/event-approvals
Content-Type: application/json

{
  "catalogEventId": "00000000-0000-4000-8000-000000000b02",
  "orgId": "00000000-0000-4000-8000-0000000000a1",
  "slug": "su-kien-tam-dung-ban",
  "name": { "vi": "Sự kiện tạm dừng bán", "en": null },
  "status": "APPROVED",
  "saleStartAt": "2026-11-01T00:00:00Z",
  "saleEndAt": "2026-12-20T00:00:00Z",
  "approvedAt": "2026-11-10T03:00:00Z",
  "revision": 1,
  "feeRateBp": 500,
  "currency": "VND",
  "salesPaused": true,
  "salesPolicy": { "maxTicketsPerAccount": null, "waitingRoomEnabled": false, "recipientIdentityRequired": false },
  "refundPolicy": { "type": "NON_REFUNDABLE", "version": "refund-policy-v1", "configVersion": "platform-refund-v1", "tiers": [] },
  "ticketTypes": [
    { "ticketTypeId": "00000000-0000-4000-8000-00000000b3b1", "name": { "vi": "Vé đứng" }, "seatType": "GA", "price": 300000, "totalQuantity": 10, "maxPerOrder": 4, "saleStartAt": "2026-11-01T00:00:00Z", "saleEndAt": "2026-12-20T00:00:00Z", "zoneIds": [], "priceTiers": [], "groupDiscounts": [] }
  ],
  "sessions": [
    { "sessionId": "{{pausedSessionId}}", "sessionNo": 1, "startsAt": "2026-12-24T12:00:00Z", "endsAt": "2026-12-24T15:00:00Z", "status": "SCHEDULED", "zones": [], "seats": [] }
  ]
}

### Chuẩn bị 3: sự kiện b03 đã hết thời gian bán (saleEndAt trong quá khứ)
POST {{bookingUrl}}/api/v1/internal/dev/event-approvals
Content-Type: application/json

{
  "catalogEventId": "00000000-0000-4000-8000-000000000b03",
  "orgId": "00000000-0000-4000-8000-0000000000a1",
  "slug": "su-kien-het-gio-ban",
  "name": { "vi": "Sự kiện hết giờ bán" },
  "status": "APPROVED",
  "saleStartAt": "2026-10-01T00:00:00Z",
  "saleEndAt": "2026-11-01T00:00:00Z",
  "approvedAt": "2026-09-30T03:00:00Z",
  "revision": 1,
  "feeRateBp": 500,
  "currency": "VND",
  "salesPaused": false,
  "salesPolicy": { "maxTicketsPerAccount": 2, "waitingRoomEnabled": false, "recipientIdentityRequired": false },
  "refundPolicy": { "type": "NON_REFUNDABLE", "version": "refund-policy-v1", "configVersion": "platform-refund-v1", "tiers": [] },
  "ticketTypes": [
    { "ticketTypeId": "00000000-0000-4000-8000-00000000b3c1", "name": { "vi": "Vé đứng" }, "seatType": "GA", "price": 300000, "totalQuantity": 10, "maxPerOrder": 4, "saleStartAt": "2026-10-01T00:00:00Z", "saleEndAt": "2026-11-01T00:00:00Z", "zoneIds": [], "priceTiers": [], "groupDiscounts": [] }
  ],
  "sessions": [
    { "sessionId": "{{endedSessionId}}", "sessionNo": 1, "startsAt": "2026-12-24T12:00:00Z", "endsAt": "2026-12-24T15:00:00Z", "status": "SCHEDULED", "zones": [], "seats": [] }
  ]
}

### Chuẩn bị 4: sự kiện b04 chưa mở bán (saleStartAt trong tương lai)
POST {{bookingUrl}}/api/v1/internal/dev/event-approvals
Content-Type: application/json

{
  "catalogEventId": "00000000-0000-4000-8000-000000000b04",
  "orgId": "00000000-0000-4000-8000-0000000000a1",
  "slug": "su-kien-chua-mo-ban",
  "name": { "vi": "Sự kiện chưa mở bán" },
  "status": "APPROVED",
  "saleStartAt": "2027-01-01T00:00:00Z",
  "saleEndAt": "2027-02-01T00:00:00Z",
  "approvedAt": "2026-11-10T03:00:00Z",
  "revision": 1,
  "feeRateBp": 500,
  "currency": "VND",
  "salesPaused": false,
  "salesPolicy": { "maxTicketsPerAccount": 2, "waitingRoomEnabled": false, "recipientIdentityRequired": false },
  "refundPolicy": { "type": "NON_REFUNDABLE", "version": "refund-policy-v1", "configVersion": "platform-refund-v1", "tiers": [] },
  "ticketTypes": [
    { "ticketTypeId": "00000000-0000-4000-8000-00000000b3d1", "name": { "vi": "Vé đứng" }, "seatType": "GA", "price": 300000, "totalQuantity": 10, "maxPerOrder": 4, "saleStartAt": "2027-01-01T00:00:00Z", "saleEndAt": "2027-02-01T00:00:00Z", "zoneIds": [], "priceTiers": [], "groupDiscounts": [] }
  ],
  "sessions": [
    { "sessionId": "{{notStartedSessionId}}", "sessionNo": 1, "startsAt": "2027-02-14T12:00:00Z", "endsAt": "2027-02-14T15:00:00Z", "status": "SCHEDULED", "zones": [], "seats": [] }
  ]
}

### Đăng nhập người mua
# Mong đợi 200, data.accessToken. Gửi trước các trường hợp dùng token tương ứng.
# @name loginBuyer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{buyerEmail}}",
  "password": "{{password}}"
}

### Đăng nhập người mua đã có đơn PAID và PENDING_PAYMENT trong sự kiện b01
# @name loginLimitedBuyer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{limitedBuyerEmail}}",
  "password": "{{password}}"
}

### 1. Happy case: suất đang bán
# Mong đợi 200, header Cache-Control: no-store. data.onSale = true, data.unavailableCode vắng mặt;
# data.serverTime là giờ máy chủ UTC; data.event.id = eventId, data.event.name.vi = "Đêm nhạc giữ chỗ";
# data.session.id = sessionId, status SCHEDULED; data.ticketTypes có 3 phần tử:
#   VIP NUMBERED availableQuantity vắng mặt (đọc theo ghế ở file 02), onSale = true;
#   Vé đứng GA availableQuantity = 3, onSale = true, priceTiers có 1 tier TIME 400000;
#   Vé muộn GA availableQuantity = 50, onSale = false (mở bán 2026-12-01).
# data.account = { maxTicketsPerAccount: 4, purchasedTicketCount: 0, heldTicketCount: 0,
#   remainingTicketCount: 4 } và không có activeReservation khi chưa giữ chỗ.
# data.event.venueName = { vi: "Nhà hát Hòa Bình", en: "Hoa Binh Theatre" } (vắng mặt nếu Catalog không gửi venue).
# data.session.seatMap.zones (chỉ có id, name, color, type, capacity, availableCount; KHÔNG có width/height/stage/shape):
#   { id: ZONE_VIP, name: VIP, color: #E11D48, type: SEATED, availableCount: 8 } (ghế AVAILABLE, không tính ghế đã bán hoặc đang giữ);
#   { id: ZONE_GA, name: Standing, color: #2563EB, type: GA, capacity: 53, availableCount: 53 } (tổng vé còn của các hạng GA bán phân khu này: 3 + 50).
# Sự kiện chuẩn bị 2-4 không có zones: data.session.seatMap vắng mặt, data.event.venueName vắng mặt.
GET {{baseUrl}}/api/v1/event-sessions/{{sessionId}}/booking-context
Authorization: Bearer {{buyerToken}}

### 2. Hạn mức tài khoản tính cả đơn PAID và PENDING_PAYMENT
# Mong đợi 200, data.account.purchasedTicketCount = 3 (PAID 2 + PENDING_PAYMENT 1, đơn CANCELLED không tính),
# data.account.remainingTicketCount = 1.
GET {{baseUrl}}/api/v1/event-sessions/{{sessionId}}/booking-context
Authorization: Bearer {{limitedBuyerToken}}

### 3. Có phiên giữ chỗ đang hiệu lực
# Chuẩn bị: gửi ca 1 của file 03 bằng buyerToken (giữ A1 và 1 vé đứng).
# Mong đợi 200, data.account.activeReservation = { reservationId, sessionId, expiresAt },
# data.account.heldTicketCount = 2, remainingTicketCount = 2; Vé đứng availableQuantity giảm còn 2.
GET {{baseUrl}}/api/v1/event-sessions/{{sessionId}}/booking-context
Authorization: Bearer {{buyerToken}}

### 4. Sự kiện tạm dừng bán
# Mong đợi 200, data.onSale = false, data.unavailableCode = BOOKING_SALES_PAUSED, data.event.salesPaused = true;
# data.account.maxTicketsPerAccount = 4 (sales policy null dùng mặc định nền tảng
# tickeasy.booking.reservation.default-max-tickets-per-account).
GET {{baseUrl}}/api/v1/event-sessions/{{pausedSessionId}}/booking-context
Authorization: Bearer {{buyerToken}}

### 5. Đã hết thời gian bán
# Mong đợi 200, data.onSale = false, data.unavailableCode = BOOKING_SALE_ENDED.
GET {{baseUrl}}/api/v1/event-sessions/{{endedSessionId}}/booking-context
Authorization: Bearer {{buyerToken}}

### 6. Chưa mở bán
# Mong đợi 200, data.onSale = false, data.unavailableCode = BOOKING_SALE_NOT_STARTED.
GET {{baseUrl}}/api/v1/event-sessions/{{notStartedSessionId}}/booking-context
Authorization: Bearer {{buyerToken}}

### 7. Suất đã hủy
# Mong đợi 200, data.onSale = false, data.unavailableCode = BOOKING_SESSION_NOT_ON_SALE, data.session.status = CANCELLED,
# Vé đứng availableQuantity = 0 (suất không SCHEDULED không có tồn kho Redis); suất này không có zones nên seatMap vắng mặt.
GET {{baseUrl}}/api/v1/event-sessions/{{cancelledSessionId}}/booking-context
Authorization: Bearer {{buyerToken}}

### 8. UUID viết hoa được chấp nhận
# Mong đợi 200, data.session.id = sessionId (chữ thường).
GET {{baseUrl}}/api/v1/event-sessions/00000000-0000-4000-8000-00000000B401/booking-context
Authorization: Bearer {{buyerToken}}

### 9. Suất không tồn tại trong read model
# Mong đợi 404 BOOKING_SESSION_NOT_FOUND.
GET {{baseUrl}}/api/v1/event-sessions/{{missingSessionId}}/booking-context
Authorization: Bearer {{buyerToken}}

### 10. sessionId sai định dạng (ObjectId thay vì UUID)
# Mong đợi 400 BOOKING_SESSION_ID_INVALID.
GET {{baseUrl}}/api/v1/event-sessions/65b000000000000000000401/booking-context
Authorization: Bearer {{buyerToken}}

### 11. sessionId thiếu 1 ký tự
# Mong đợi 400 BOOKING_SESSION_ID_INVALID.
GET {{baseUrl}}/api/v1/event-sessions/00000000-0000-4000-8000-00000000b40/booking-context
Authorization: Bearer {{buyerToken}}

### 12. Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED (Gateway).
GET {{baseUrl}}/api/v1/event-sessions/{{sessionId}}/booking-context

### 13. Phòng chờ đang bật mà không có thẻ thông hành
# Chuẩn bị: admin bật phòng chờ cho sessionId (post-waiting-room-toggle-request.md, mode ON).
# Mong đợi 403 GATEWAY_ADMISSION_REQUIRED (Gateway chặn, Booking không nhận request).
# Có X-Queue-Pass hợp lệ (passId từ POST /api/v1/waiting-room-entries khi ADMITTED) thì mong đợi 200.
# Tắt lại phòng chờ (mode AUTO hoặc OFF) sau ca này.
GET {{baseUrl}}/api/v1/event-sessions/{{sessionId}}/booking-context
Authorization: Bearer {{buyerToken}}

### 14. Cache: dữ liệu tĩnh đọc từ Redis, tồn kho luôn đọc trực tiếp
# Sau ca 1: redis-cli TTL booking:context:v2:{{sessionId}} -> <= 30 (BOOKING_CONTEXT_CACHE_TTL).
# Đổi tồn kho trực tiếp: redis-cli SET inventory_ga:{{sessionId}}:{{gaTicketTypeId}} 1 rồi gửi lại:
# mong đợi Vé đứng availableQuantity = 1 ngay, không chờ cache hết hạn; zone ZONE_GA availableCount cũng đổi theo
# (1 + 50). Cache v1 cũ không còn được đọc (khóa đã tăng lên v2). Đặt lại về 3 sau ca này.
GET {{baseUrl}}/api/v1/event-sessions/{{sessionId}}/booking-context
Authorization: Bearer {{buyerToken}}
