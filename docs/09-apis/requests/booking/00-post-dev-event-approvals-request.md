# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Producer giả EVENT_APPROVED, chỉ có ở profile dev/local của Booking và không đi qua Gateway:
# gọi thẳng cổng Booking. Endpoint không cần token. Không gọi trên môi trường dùng chung khi chưa thống nhất.
# Luồng: request ghi outbox_events -> relay đẩy lên topic event-lifecycle-events ->
# EventLifecycleEventsConsumer (inbox) dựng read model catalog_* và tồn kho Redis.
# Kết quả consumer kiểm tra bằng SQL (DB booking) và redis-cli ghi trong comment từng ca.
# Payload theo libs/tickeasy-contracts/event-contracts/schemas/event-lifecycle/event-approved.v1.schema.json.
@bookingUrl = http://localhost:8083
@catalogEventId = 00000000-0000-4000-8000-000000000201
@orgId = 00000000-0000-4000-8000-000000000101
@sessionId = 00000000-0000-4000-8000-00000000a401
@cancelledSessionId = 00000000-0000-4000-8000-00000000a402
@vipTicketTypeId = 00000000-0000-4000-8000-00000000a301
@gaTicketTypeId = 00000000-0000-4000-8000-00000000a302

### 1. Happy case: sự kiện có 1 hạng ghế số (4 ghế) và 1 hạng vé đứng (100 vé)
# Mong đợi 200, code SUCCESS, data.eventId (event_id của envelope), data.topic = event-lifecycle-events.
# Vài giây sau consumer xử lý xong:
#   SELECT catalog_revision FROM catalog_events WHERE id = '{{catalogEventId}}';            -> 7
#   SELECT count(*) FROM catalog_session_seats WHERE session_id = '{{sessionId}}';            -> 4
#   SELECT status FROM outbox_events ORDER BY created_at DESC LIMIT 1;                         -> PUBLISHED
#   SELECT count(*) FROM inbox_events WHERE consumer = 'booking.event-lifecycle-events';
#   redis-cli GET inventory_ga:{{sessionId}}:{{gaTicketTypeId}}                              -> "100"
#   redis-cli HGETALL seat_state:{{sessionId}}                                                -> 4 ghế AVAILABLE
#   redis-cli GET inventory_total:{{sessionId}}                                               -> "104"
# Trường hiển thị (venue/zone color/seat x,y) đều tùy chọn, consumer lưu vào V008:
#   SELECT venue_name_vi, venue_name_en, venue_address_vi, city_name_vi, venue_lat, venue_lng
#     FROM catalog_events WHERE id = '{{catalogEventId}}';   -> Nhà hát Hòa Bình, Hoa Binh Theatre, 240 Ba Tháng Hai, Quận 10, TP. Hồ Chí Minh, 10.7769, 106.6678
#   SELECT zones FROM catalog_event_sessions WHERE id = '{{sessionId}}';   -> 2 zone, ZONE_VIP color #E11D48
#   SELECT label, x, y FROM catalog_session_seats WHERE session_id = '{{sessionId}}' ORDER BY label;   -> A1 40,40 ... A4 160,40
# Ca 4 không gửi các trường này (payload cũ): consumer vẫn chạy, cột venue/x/y là NULL, zones rỗng.
# @name approveEvent
POST {{bookingUrl}}/api/v1/internal/dev/event-approvals
Content-Type: application/json

{
  "catalogEventId": "{{catalogEventId}}",
  "orgId": "{{orgId}}",
  "categoryId": "507f1f77bcf86cd799439001",
  "slug": "dem-nhac-mua-thu-2026",
  "name": { "vi": "Đêm nhạc mùa thu", "en": "Autumn Night Concert" },
  "status": "APPROVED",
  "saleStartAt": "2026-11-01T00:00:00Z",
  "saleEndAt": "2026-12-20T00:00:00Z",
  "approvedAt": "2026-11-10T03:00:00Z",
  "revision": 7,
  "feeRateBp": 500,
  "feeSource": "PLATFORM_DEFAULT",
  "currency": "VND",
  "salesPaused": false,
  "venueName": { "vi": "Nhà hát Hòa Bình", "en": "Hoa Binh Theatre" },
  "venueAddress": { "vi": "240 Ba Tháng Hai, Quận 10", "en": "240 Ba Thang Hai, District 10" },
  "venueLocation": { "lat": 10.7769, "lng": 106.6678 },
  "cityName": { "vi": "TP. Hồ Chí Minh", "en": "Ho Chi Minh City" },
  "salesPolicy": { "maxTicketsPerAccount": 4, "waitingRoomEnabled": false, "recipientIdentityRequired": false },
  "refundPolicy": {
    "type": "TIERED",
    "version": "refund-policy-v1",
    "configVersion": "platform-refund-v1",
    "tiers": [
      { "minHoursBeforeSession": 168, "refundRateBp": 7000 },
      { "minHoursBeforeSession": 0, "refundRateBp": 0 }
    ]
  },
  "ticketTypes": [
    {
      "ticketTypeId": "{{vipTicketTypeId}}",
      "name": { "vi": "VIP", "en": "VIP" },
      "seatType": "NUMBERED",
      "price": 1500000,
      "totalQuantity": 4,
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
      "totalQuantity": 100,
      "maxPerOrder": 4,
      "saleStartAt": "2026-11-01T00:00:00Z",
      "saleEndAt": "2026-12-20T00:00:00Z",
      "zoneIds": ["ZONE_GA"],
      "priceTiers": [
        { "priceTierId": "65a000000000000000000311", "type": "TIME", "price": 400000, "startsAt": "2026-11-01T00:00:00Z", "endsAt": "2026-11-15T00:00:00Z", "quantity": null }
      ],
      "groupDiscounts": [
        { "groupDiscountId": "65a000000000000000000321", "minQuantity": 4, "discountType": "PERCENTAGE", "discountRateBp": 1000, "discountAmount": null }
      ]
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
      "seatMapId": "65a000000000000000000501",
      "zones": [
        { "zoneId": "ZONE_VIP", "name": "VIP", "color": "#E11D48", "type": "SEATED", "capacity": null },
        { "zoneId": "ZONE_GA", "name": "Standing", "color": "#2563EB", "type": "GA", "capacity": 100 }
      ],
      "seats": [
        { "seatId": "65a000000000000000000601", "zoneId": "ZONE_VIP", "row": "A", "col": 1, "label": "A1", "x": 40, "y": 40 },
        { "seatId": "65a000000000000000000602", "zoneId": "ZONE_VIP", "row": "A", "col": 2, "label": "A2", "x": 80, "y": 40 },
        { "seatId": "65a000000000000000000603", "zoneId": "ZONE_VIP", "row": "A", "col": 3, "label": "A3", "x": 120, "y": 40 },
        { "seatId": "65a000000000000000000604", "zoneId": "ZONE_VIP", "row": "A", "col": 4, "label": "A4", "x": 160, "y": 40 }
      ]
    }
  ]
}

### 2. Duyệt lại cùng revision, tăng vé đứng lên 120 và thêm suất đã hủy
# Gửi sau ca 1. Mong đợi 200. Consumer chỉ dịch bộ đếm theo phần chênh lệch, không đặt lại tồn kho đã trừ:
#   redis-cli GET inventory_ga:{{sessionId}}:{{gaTicketTypeId}}   -> tăng thêm 20 so với trước
#   redis-cli GET inventory_total:{{sessionId}}                    -> tăng thêm 20
#   SELECT status FROM catalog_event_sessions WHERE id = '{{cancelledSessionId}}';  -> CANCELLED
#   redis-cli EXISTS inventory_total:{{cancelledSessionId}}        -> 0 (suất không SCHEDULED không có tồn kho)
POST {{bookingUrl}}/api/v1/internal/dev/event-approvals
Content-Type: application/json

{
  "catalogEventId": "{{catalogEventId}}",
  "orgId": "{{orgId}}",
  "categoryId": "507f1f77bcf86cd799439001",
  "slug": "dem-nhac-mua-thu-2026",
  "name": { "vi": "Đêm nhạc mùa thu", "en": "Autumn Night Concert" },
  "status": "PUBLISHED",
  "saleStartAt": "2026-11-01T00:00:00Z",
  "saleEndAt": "2026-12-20T00:00:00Z",
  "approvedAt": "2026-11-11T03:00:00Z",
  "revision": 7,
  "feeRateBp": 500,
  "feeSource": "PLATFORM_DEFAULT",
  "currency": "VND",
  "salesPaused": false,
  "venueName": { "vi": "Nhà hát Hòa Bình", "en": "Hoa Binh Theatre" },
  "venueAddress": { "vi": "240 Ba Tháng Hai, Quận 10", "en": "240 Ba Thang Hai, District 10" },
  "venueLocation": { "lat": 10.7769, "lng": 106.6678 },
  "cityName": { "vi": "TP. Hồ Chí Minh", "en": "Ho Chi Minh City" },
  "salesPolicy": { "maxTicketsPerAccount": 4, "waitingRoomEnabled": true, "recipientIdentityRequired": false },
  "refundPolicy": { "type": "NON_REFUNDABLE", "version": "refund-policy-v2", "configVersion": "platform-refund-v1", "tiers": [] },
  "ticketTypes": [
    {
      "ticketTypeId": "{{vipTicketTypeId}}",
      "name": { "vi": "VIP", "en": "VIP" },
      "seatType": "NUMBERED",
      "price": 1500000,
      "totalQuantity": 4,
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
      "totalQuantity": 120,
      "maxPerOrder": 4,
      "saleStartAt": "2026-11-01T00:00:00Z",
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
      "seatMapId": "65a000000000000000000501",
      "zones": [
        { "zoneId": "ZONE_VIP", "name": "VIP", "color": "#E11D48", "type": "SEATED", "capacity": null },
        { "zoneId": "ZONE_GA", "name": "Standing", "color": "#2563EB", "type": "GA", "capacity": 120 }
      ],
      "seats": [
        { "seatId": "65a000000000000000000601", "zoneId": "ZONE_VIP", "row": "A", "col": 1, "label": "A1", "x": 40, "y": 40 },
        { "seatId": "65a000000000000000000602", "zoneId": "ZONE_VIP", "row": "A", "col": 2, "label": "A2", "x": 80, "y": 40 },
        { "seatId": "65a000000000000000000603", "zoneId": "ZONE_VIP", "row": "A", "col": 3, "label": "A3", "x": 120, "y": 40 },
        { "seatId": "65a000000000000000000604", "zoneId": "ZONE_VIP", "row": "A", "col": 4, "label": "A4", "x": 160, "y": 40 }
      ]
    },
    {
      "sessionId": "{{cancelledSessionId}}",
      "sessionNo": 2,
      "startsAt": "2026-12-25T12:00:00Z",
      "endsAt": "2026-12-25T15:00:00Z",
      "checkinOpensAt": null,
      "checkinClosesAt": null,
      "status": "CANCELLED",
      "seatMapId": null,
      "zones": [],
      "seats": []
    }
  ]
}

### 3. Snapshot cũ hơn read model (revision 6) bị bỏ qua
# Gửi sau ca 1 hoặc 2. Mong đợi 200 (đã ghi outbox). Consumer log WARN "Ignored EVENT_APPROVED ... revision 6";
# catalog_events.catalog_revision vẫn là 7, tồn kho Redis không đổi, inbox_events vẫn ghi event_id này.
POST {{bookingUrl}}/api/v1/internal/dev/event-approvals
Content-Type: application/json

{
  "catalogEventId": "{{catalogEventId}}",
  "orgId": "{{orgId}}",
  "slug": "dem-nhac-mua-thu-2026",
  "name": { "vi": "Đêm nhạc mùa thu (bản cũ)" },
  "status": "APPROVED",
  "saleStartAt": "2026-11-01T00:00:00Z",
  "saleEndAt": "2026-12-20T00:00:00Z",
  "approvedAt": "2026-11-09T03:00:00Z",
  "revision": 6,
  "feeRateBp": 500,
  "currency": "VND",
  "salesPaused": false,
  "salesPolicy": { "maxTicketsPerAccount": null, "waitingRoomEnabled": false, "recipientIdentityRequired": false },
  "refundPolicy": { "type": "NON_REFUNDABLE", "version": "refund-policy-v0", "configVersion": "platform-refund-v1", "tiers": [] },
  "ticketTypes": [
    {
      "ticketTypeId": "{{gaTicketTypeId}}",
      "name": { "vi": "Vé đứng" },
      "seatType": "GA",
      "price": 500000,
      "totalQuantity": 1,
      "maxPerOrder": 1,
      "saleStartAt": "2026-11-01T00:00:00Z",
      "saleEndAt": "2026-12-20T00:00:00Z",
      "zoneIds": [],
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
      "status": "SCHEDULED",
      "zones": [],
      "seats": []
    }
  ]
}

### 4. Biên hợp lệ: sự kiện chỉ có vé đứng, totalQuantity = 1, feeRateBp = 10000, không sơ đồ ghế
# Mong đợi 200. Sau consumer: inventory_ga:00000000-0000-4000-8000-00000000a4a1:00000000-0000-4000-8000-00000000a3a1 = "1",
# inventory_total:00000000-0000-4000-8000-00000000a4a1 = "1", không có seat_state cho suất này.
POST {{bookingUrl}}/api/v1/internal/dev/event-approvals
Content-Type: application/json

{
  "catalogEventId": "00000000-0000-4000-8000-0000000002a1",
  "orgId": "{{orgId}}",
  "slug": "workshop-gioi-han-1-ve",
  "name": { "vi": "Workshop giới hạn" },
  "status": "APPROVED",
  "saleStartAt": "2026-11-01T00:00:00Z",
  "saleEndAt": "2026-12-20T00:00:00Z",
  "approvedAt": "2026-11-10T03:00:00Z",
  "revision": 0,
  "feeRateBp": 10000,
  "currency": "VND",
  "salesPaused": true,
  "salesPolicy": { "maxTicketsPerAccount": 1, "waitingRoomEnabled": false, "recipientIdentityRequired": true },
  "refundPolicy": { "type": "NON_REFUNDABLE", "version": "refund-policy-v1", "configVersion": "platform-refund-v1", "tiers": [] },
  "ticketTypes": [
    {
      "ticketTypeId": "00000000-0000-4000-8000-00000000a3a1",
      "name": { "vi": "Vé tham dự" },
      "seatType": "GA",
      "price": 0,
      "totalQuantity": 1,
      "maxPerOrder": 1,
      "saleStartAt": "2026-11-01T00:00:00Z",
      "saleEndAt": "2026-12-20T00:00:00Z",
      "zoneIds": [],
      "priceTiers": [],
      "groupDiscounts": []
    }
  ],
  "sessions": [
    {
      "sessionId": "00000000-0000-4000-8000-00000000a4a1",
      "sessionNo": 1,
      "startsAt": "2026-12-24T12:00:00Z",
      "endsAt": "2026-12-24T15:00:00Z",
      "status": "SCHEDULED",
      "seatMapId": null,
      "zones": [],
      "seats": []
    }
  ]
}

### 5. Thiếu trường bắt buộc catalogEventId
# Mong đợi 400, code ERR_VALIDATION. Không ghi outbox.
POST {{bookingUrl}}/api/v1/internal/dev/event-approvals
Content-Type: application/json

{
  "orgId": "{{orgId}}",
  "slug": "thieu-id",
  "name": { "vi": "Thiếu id" },
  "status": "APPROVED",
  "saleStartAt": "2026-11-01T00:00:00Z",
  "saleEndAt": "2026-12-20T00:00:00Z",
  "approvedAt": "2026-11-10T03:00:00Z",
  "revision": 1,
  "feeRateBp": 500,
  "currency": "VND",
  "salesPaused": false,
  "salesPolicy": { "waitingRoomEnabled": false, "recipientIdentityRequired": false },
  "refundPolicy": { "type": "NON_REFUNDABLE", "version": "v1", "configVersion": "c1", "tiers": [] },
  "ticketTypes": [
    { "ticketTypeId": "{{gaTicketTypeId}}", "name": { "vi": "GA" }, "seatType": "GA", "price": 1, "totalQuantity": 1, "maxPerOrder": 1, "saleStartAt": "2026-11-01T00:00:00Z", "saleEndAt": "2026-12-20T00:00:00Z", "zoneIds": [], "priceTiers": [], "groupDiscounts": [] }
  ],
  "sessions": [
    { "sessionId": "{{sessionId}}", "sessionNo": 1, "startsAt": "2026-12-24T12:00:00Z", "endsAt": "2026-12-24T15:00:00Z", "status": "SCHEDULED", "zones": [], "seats": [] }
  ]
}

### 6. Sai định dạng: orgId và sessionId không phải UUID
# Mong đợi 400, code ERR_VALIDATION.
POST {{bookingUrl}}/api/v1/internal/dev/event-approvals
Content-Type: application/json

{
  "catalogEventId": "{{catalogEventId}}",
  "orgId": "org-1",
  "slug": "sai-dinh-dang",
  "name": { "vi": "Sai định dạng" },
  "status": "APPROVED",
  "saleStartAt": "2026-11-01T00:00:00Z",
  "saleEndAt": "2026-12-20T00:00:00Z",
  "approvedAt": "2026-11-10T03:00:00Z",
  "revision": 1,
  "feeRateBp": 500,
  "currency": "VND",
  "salesPaused": false,
  "salesPolicy": { "waitingRoomEnabled": false, "recipientIdentityRequired": false },
  "refundPolicy": { "type": "NON_REFUNDABLE", "version": "v1", "configVersion": "c1", "tiers": [] },
  "ticketTypes": [
    { "ticketTypeId": "{{gaTicketTypeId}}", "name": { "vi": "GA" }, "seatType": "GA", "price": 1, "totalQuantity": 1, "maxPerOrder": 1, "saleStartAt": "2026-11-01T00:00:00Z", "saleEndAt": "2026-12-20T00:00:00Z", "zoneIds": [], "priceTiers": [], "groupDiscounts": [] }
  ],
  "sessions": [
    { "sessionId": "session-1", "sessionNo": 1, "startsAt": "2026-12-24T12:00:00Z", "endsAt": "2026-12-24T15:00:00Z", "status": "SCHEDULED", "zones": [], "seats": [] }
  ]
}

### 7. Vượt giới hạn: feeRateBp = 10001, totalQuantity = 0, currency = USD
# Mong đợi 400, code ERR_VALIDATION.
POST {{bookingUrl}}/api/v1/internal/dev/event-approvals
Content-Type: application/json

{
  "catalogEventId": "{{catalogEventId}}",
  "orgId": "{{orgId}}",
  "slug": "vuot-gioi-han",
  "name": { "vi": "Vượt giới hạn" },
  "status": "APPROVED",
  "saleStartAt": "2026-11-01T00:00:00Z",
  "saleEndAt": "2026-12-20T00:00:00Z",
  "approvedAt": "2026-11-10T03:00:00Z",
  "revision": 1,
  "feeRateBp": 10001,
  "currency": "USD",
  "salesPaused": false,
  "salesPolicy": { "waitingRoomEnabled": false, "recipientIdentityRequired": false },
  "refundPolicy": { "type": "NON_REFUNDABLE", "version": "v1", "configVersion": "c1", "tiers": [] },
  "ticketTypes": [
    { "ticketTypeId": "{{gaTicketTypeId}}", "name": { "vi": "GA" }, "seatType": "GA", "price": 1, "totalQuantity": 0, "maxPerOrder": 1, "saleStartAt": "2026-11-01T00:00:00Z", "saleEndAt": "2026-12-20T00:00:00Z", "zoneIds": [], "priceTiers": [], "groupDiscounts": [] }
  ],
  "sessions": [
    { "sessionId": "{{sessionId}}", "sessionNo": 1, "startsAt": "2026-12-24T12:00:00Z", "endsAt": "2026-12-24T15:00:00Z", "status": "SCHEDULED", "zones": [], "seats": [] }
  ]
}

### 8. Danh sách rỗng: không có hạng vé và suất diễn
# Mong đợi 400, code ERR_VALIDATION.
POST {{bookingUrl}}/api/v1/internal/dev/event-approvals
Content-Type: application/json

{
  "catalogEventId": "{{catalogEventId}}",
  "orgId": "{{orgId}}",
  "slug": "rong",
  "name": { "vi": "Rỗng" },
  "status": "APPROVED",
  "saleStartAt": "2026-11-01T00:00:00Z",
  "saleEndAt": "2026-12-20T00:00:00Z",
  "approvedAt": "2026-11-10T03:00:00Z",
  "revision": 1,
  "feeRateBp": 500,
  "currency": "VND",
  "salesPaused": false,
  "salesPolicy": { "waitingRoomEnabled": false, "recipientIdentityRequired": false },
  "refundPolicy": { "type": "NON_REFUNDABLE", "version": "v1", "configVersion": "c1", "tiers": [] },
  "ticketTypes": [],
  "sessions": []
}

### 9. Enum không hợp lệ: seatType = VIP
# Mong đợi 400, code ERR_REQUEST_BODY_INVALID (JSON không đọc được thành enum).
POST {{bookingUrl}}/api/v1/internal/dev/event-approvals
Content-Type: application/json

{
  "catalogEventId": "{{catalogEventId}}",
  "orgId": "{{orgId}}",
  "slug": "sai-enum",
  "name": { "vi": "Sai enum" },
  "status": "APPROVED",
  "saleStartAt": "2026-11-01T00:00:00Z",
  "saleEndAt": "2026-12-20T00:00:00Z",
  "approvedAt": "2026-11-10T03:00:00Z",
  "revision": 1,
  "feeRateBp": 500,
  "currency": "VND",
  "salesPaused": false,
  "salesPolicy": { "waitingRoomEnabled": false, "recipientIdentityRequired": false },
  "refundPolicy": { "type": "NON_REFUNDABLE", "version": "v1", "configVersion": "c1", "tiers": [] },
  "ticketTypes": [
    { "ticketTypeId": "{{gaTicketTypeId}}", "name": { "vi": "GA" }, "seatType": "VIP", "price": 1, "totalQuantity": 1, "maxPerOrder": 1, "saleStartAt": "2026-11-01T00:00:00Z", "saleEndAt": "2026-12-20T00:00:00Z", "zoneIds": [], "priceTiers": [], "groupDiscounts": [] }
  ],
  "sessions": [
    { "sessionId": "{{sessionId}}", "sessionNo": 1, "startsAt": "2026-12-24T12:00:00Z", "endsAt": "2026-12-24T15:00:00Z", "status": "SCHEDULED", "zones": [], "seats": [] }
  ]
}

### 10. Body không phải JSON hợp lệ
# Mong đợi 400, code ERR_REQUEST_BODY_INVALID.
POST {{bookingUrl}}/api/v1/internal/dev/event-approvals
Content-Type: application/json

{ "catalogEventId": "{{catalogEventId}}",

# Giới hạn không kiểm được bằng request đơn lẻ:
# - Chống trùng inbox: mỗi lần gọi endpoint sinh event_id mới. Muốn kiểm tra, lấy message của ca 1 trên
#   topic event-lifecycle-events và gửi lại nguyên văn (cùng event_id) bằng kafka-console-producer;
#   mong đợi log "Skipped duplicate event ... for consumer booking.event-lifecycle-events", Redis không đổi.
# - Sai event_version hoặc payload lỗi đến từ Kafka (không qua validation của endpoint): consumer retry
#   3 lần rồi chuyển sang event-lifecycle-events-dlt, giữ nguyên event_id.
# - Profile khác dev/local: endpoint không tồn tại, mong đợi 404.
