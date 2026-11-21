# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
#
# CHUẨN BỊ DỮ LIỆU (dùng chung cho file 06-09):
# 1. Booking chạy profile dev, migration V004-V006 đã áp dụng (khởi động service là đủ).
# 2. Gửi request "Chuẩn bị 1" bên dưới (cổng Booking 8083): dựng read model sự kiện c01 và tồn kho Redis.
#    Đợi vài giây rồi kiểm tra: redis-cli GET inventory_total:00000000-0000-4000-8000-00000000c401 -> "154"
# 3. Chạy SQL seed trên DB booking (voucher kiểm thử, 1 lượt dùng voucher CKUSED của user@tickeasy.test,
#    1 đơn PAID 1 vé Vé đứng của other-user@tickeasy.test để tier số lượng chỉ còn 1 vé giá 300.000):
#      DELETE FROM voucher_usages WHERE id = '00000000-0000-4000-8000-000000000d61';
#      DELETE FROM vouchers WHERE code LIKE 'CK%';
#      DELETE FROM order_items WHERE id = '00000000-0000-4000-8000-000000000c61';
#      DELETE FROM orders WHERE id = '00000000-0000-4000-8000-000000000c51';
#      INSERT INTO vouchers (id, event_id, org_id, code, sponsor_type, discount_type, discount_value, max_discount_amount,
#        max_usage, used_count, per_account_limit, min_order_amount, ticket_type_ids, exclude_automatic_offers, status,
#        target_type, target_ids, valid_from, valid_until) VALUES
#      ('00000000-0000-4000-8000-000000000d01','00000000-0000-4000-8000-000000000c01','00000000-0000-4000-8000-0000000000a1','CKPERCENT10','ORGANIZER','PERCENTAGE',10,150000,100,0,1,0,'{}',false,'ACTIVE',NULL,'{}','2026-11-01T00:00:00Z','2027-01-31T00:00:00Z'),
#      ('00000000-0000-4000-8000-000000000d02','00000000-0000-4000-8000-000000000c01','00000000-0000-4000-8000-0000000000a1','CKFIXED50K','ORGANIZER','FIXED_AMOUNT',50000,NULL,100,0,1,0,'{}',false,'ACTIVE',NULL,'{}','2026-11-01T00:00:00Z','2027-01-31T00:00:00Z'),
#      ('00000000-0000-4000-8000-000000000d03','00000000-0000-4000-8000-000000000c01','00000000-0000-4000-8000-0000000000a1','CKMIN5M','ORGANIZER','FIXED_AMOUNT',100000,NULL,100,0,1,5000000,'{}',false,'ACTIVE',NULL,'{}','2026-11-01T00:00:00Z','2027-01-31T00:00:00Z'),
#      ('00000000-0000-4000-8000-000000000d04','00000000-0000-4000-8000-000000000c01','00000000-0000-4000-8000-0000000000a1','CKVIPONLY','ORGANIZER','FIXED_AMOUNT',50000,NULL,100,0,1,0,'{00000000-0000-4000-8000-00000000c301}',false,'ACTIVE',NULL,'{}','2026-11-01T00:00:00Z','2027-01-31T00:00:00Z'),
#      ('00000000-0000-4000-8000-000000000d05','00000000-0000-4000-8000-000000000c01','00000000-0000-4000-8000-0000000000a1','CKNOCOMBO','ORGANIZER','PERCENTAGE',20,500000,100,0,1,0,'{00000000-0000-4000-8000-00000000c302}',true,'ACTIVE',NULL,'{}','2026-11-01T00:00:00Z','2027-01-31T00:00:00Z'),
#      ('00000000-0000-4000-8000-000000000d06','00000000-0000-4000-8000-000000000c01','00000000-0000-4000-8000-0000000000a1','CKPAUSED','ORGANIZER','FIXED_AMOUNT',50000,NULL,100,0,1,0,'{}',false,'PAUSED',NULL,'{}','2026-11-01T00:00:00Z','2027-01-31T00:00:00Z'),
#      ('00000000-0000-4000-8000-000000000d07','00000000-0000-4000-8000-000000000c01','00000000-0000-4000-8000-0000000000a1','CKFUTURE','ORGANIZER','FIXED_AMOUNT',50000,NULL,100,0,1,0,'{}',false,'ACTIVE',NULL,'{}','2027-01-01T00:00:00Z','2027-02-01T00:00:00Z'),
#      ('00000000-0000-4000-8000-000000000d08','00000000-0000-4000-8000-000000000c01','00000000-0000-4000-8000-0000000000a1','CKEXPIRED','ORGANIZER','FIXED_AMOUNT',50000,NULL,100,0,1,0,'{}',false,'ACTIVE',NULL,'{}','2026-10-01T00:00:00Z','2026-11-10T00:00:00Z'),
#      ('00000000-0000-4000-8000-000000000d09','00000000-0000-4000-8000-000000000c01','00000000-0000-4000-8000-0000000000a1','CKDRAFT','ORGANIZER','FIXED_AMOUNT',50000,NULL,100,0,1,0,'{}',false,'DRAFT',NULL,'{}','2026-11-01T00:00:00Z','2027-01-31T00:00:00Z'),
#      ('00000000-0000-4000-8000-000000000d10','00000000-0000-4000-8000-000000000c01','00000000-0000-4000-8000-0000000000a1','CKLAST1','ORGANIZER','FIXED_AMOUNT',20000,NULL,1,0,1,0,'{}',false,'ACTIVE',NULL,'{}','2026-11-01T00:00:00Z','2027-01-31T00:00:00Z'),
#      ('00000000-0000-4000-8000-000000000d11','00000000-0000-4000-8000-000000000c01','00000000-0000-4000-8000-0000000000a1','CKSOLDOUT','ORGANIZER','FIXED_AMOUNT',20000,NULL,5,5,1,0,'{}',false,'ACTIVE',NULL,'{}','2026-11-01T00:00:00Z','2027-01-31T00:00:00Z'),
#      ('00000000-0000-4000-8000-000000000d12','00000000-0000-4000-8000-000000000c01','00000000-0000-4000-8000-0000000000a1','CKUSED','ORGANIZER','FIXED_AMOUNT',20000,NULL,100,1,1,0,'{}',false,'ACTIVE',NULL,'{}','2026-11-01T00:00:00Z','2027-01-31T00:00:00Z'),
#      ('00000000-0000-4000-8000-000000000d13','00000000-0000-4000-8000-000000000b01','00000000-0000-4000-8000-0000000000a1','CKOTHEREVENT','ORGANIZER','FIXED_AMOUNT',50000,NULL,100,0,1,0,'{}',false,'ACTIVE',NULL,'{}','2026-11-01T00:00:00Z','2027-01-31T00:00:00Z'),
#      ('00000000-0000-4000-8000-000000000d14',NULL,NULL,'CKPLATFORM','PLATFORM','FIXED_AMOUNT',30000,NULL,1000,0,1,0,'{}',false,'ACTIVE','EVENT','{00000000-0000-4000-8000-000000000c01}','2026-11-01T00:00:00Z','2027-01-31T00:00:00Z'),
#      ('00000000-0000-4000-8000-000000000d15',NULL,NULL,'CKCATEGORY','PLATFORM','PERCENTAGE',5,100000,1000,0,1,0,'{}',false,'ACTIVE','CATEGORY','{507f1f77bcf86cd799439011}','2026-11-01T00:00:00Z','2027-01-31T00:00:00Z');
#      INSERT INTO voucher_usages (id, voucher_id, account_id, order_id, discount_amount, sponsor_type, used_at) VALUES
#      ('00000000-0000-4000-8000-000000000d61','00000000-0000-4000-8000-000000000d12','00000000-0000-0000-0000-0000000000b1','00000000-0000-4000-8000-000000000c52',20000,'ORGANIZER','2026-11-12T00:00:00Z');
#      INSERT INTO orders (id, buyer_account_id, event_id, org_id, session_id, session_start_at, status, subtotal_amount,
#        platform_discount_amount, organizer_discount_amount, payable_amount, refund_policy_snapshot, created_at, paid_at) VALUES
#      ('00000000-0000-4000-8000-000000000c51','e2d6023b-d816-4702-b263-1bd56b750ef8','00000000-0000-4000-8000-000000000c01','00000000-0000-4000-8000-0000000000a1','00000000-0000-4000-8000-00000000c401','2026-12-24T12:00:00Z','PAID',300000,0,0,300000,'{"type":"NON_REFUNDABLE","version":"refund-policy-v1","configVersion":"platform-refund-v1","tiers":[]}','2026-11-12T00:00:00Z','2026-11-12T00:00:00Z');
#      INSERT INTO order_items (id, order_id, session_id, ticket_class_id, ticket_class_name, quantity, list_price, sale_price,
#        discount_allocated, paid_price, platform_fee_rate_bp, platform_fee_amount, status) VALUES
#      ('00000000-0000-4000-8000-000000000c61','00000000-0000-4000-8000-000000000c51','00000000-0000-4000-8000-00000000c401','00000000-0000-4000-8000-00000000c302','Vé đứng',1,500000,300000,0,300000,500,15000,'VALID');
# 4. Đặt lại sau một lượt test (chỉ xóa key của dữ liệu test), rồi gửi lại "Chuẩn bị 1":
#      redis-cli --scan --pattern '*00000000-0000-4000-8000-00000000c4*' | xargs redis-cli DEL
#      redis-cli --scan --pattern 'reservation_active:00000000-0000-4000-8000-000000000c01:*' | xargs redis-cli DEL
#      redis-cli --scan --pattern 'voucher_*holds:00000000-0000-4000-8000-000000000d*' | xargs redis-cli DEL
#      redis-cli --scan --pattern 'booking:*:v1:00000000-0000-4000-8000-00000000c*' | xargs redis-cli DEL
# Sự kiện c01 yêu cầu CCCD người nhận, hạn mức 10 vé/tài khoản, mỗi hạng tối đa 4 vé/đơn:
#   VIP (c301, ghế A1-A4) 1.000.000, giảm nhóm từ 2 vé: 100.000 cho cả dòng.
#   Vé đứng (c302) 500.000; tier TIME 400.000 đến 2026-12-31; tier QUANTITY 300.000 cho 2 vé đầu bán ra
#     của suất (đơn seed đã bán 1); giảm nhóm từ 3 vé: 10%.
#   Ban công (c303) 200.000, không ưu đãi. Vé mời (c304) 0 đồng.
# Công thức: giá bán từng vé = tier thấp nhất đang hiệu lực (nếu thấp hơn giá niêm yết); tạm tính = tổng giá bán;
#   tổng = tạm tính - giảm nhóm - voucher; người mua không trả thêm phí (phí nền tảng do BTC chịu).
@baseUrl = http://localhost:8080
@bookingUrl = http://localhost:8083
@buyerEmail = user@tickeasy.test
@otherBuyerEmail = other-user@tickeasy.test
@password = P@ssw0rd
@buyerToken = {{loginBuyer.response.body.data.accessToken}}
@otherBuyerToken = {{loginOtherBuyer.response.body.data.accessToken}}
@sessionId = 00000000-0000-4000-8000-00000000c401
@reservationId = {{prepareHold.response.body.data.reservationId}}
@otherReservationId = {{prepareOtherHold.response.body.data.reservationId}}
@missingReservationId = 00000000-0000-4000-8000-000000000c99

### Chuẩn bị 1: sự kiện c01 đang bán, có tier giá ưu đãi và giảm nhóm
# Mong đợi 200, data.topic = event-lifecycle-events.
POST {{bookingUrl}}/api/v1/internal/dev/event-approvals
Content-Type: application/json

{
  "catalogEventId": "00000000-0000-4000-8000-000000000c01",
  "orgId": "00000000-0000-4000-8000-0000000000a1",
  "categoryId": "507f1f77bcf86cd799439011",
  "slug": "dem-nhac-thanh-toan-2026",
  "name": { "vi": "Đêm nhạc thanh toán", "en": "Checkout Night" },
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
  "salesPolicy": { "maxTicketsPerAccount": 10, "waitingRoomEnabled": false, "recipientIdentityRequired": true },
  "refundPolicy": { "type": "NON_REFUNDABLE", "version": "refund-policy-v1", "configVersion": "platform-refund-v1", "tiers": [] },
  "ticketTypes": [
    {
      "ticketTypeId": "00000000-0000-4000-8000-00000000c301",
      "name": { "vi": "VIP", "en": "VIP" },
      "seatType": "NUMBERED",
      "price": 1000000,
      "totalQuantity": 4,
      "maxPerOrder": 4,
      "saleStartAt": "2026-11-01T00:00:00Z",
      "saleEndAt": "2026-12-20T00:00:00Z",
      "zoneIds": ["ZONE_VIP"],
      "priceTiers": [],
      "groupDiscounts": [
        { "groupDiscountId": "65c000000000000000000321", "minQuantity": 2, "discountType": "FIXED_AMOUNT", "discountRateBp": null, "discountAmount": 100000 }
      ]
    },
    {
      "ticketTypeId": "00000000-0000-4000-8000-00000000c302",
      "name": { "vi": "Vé đứng", "en": "Standing" },
      "seatType": "GA",
      "price": 500000,
      "totalQuantity": 50,
      "maxPerOrder": 4,
      "saleStartAt": "2026-11-01T00:00:00Z",
      "saleEndAt": "2026-12-20T00:00:00Z",
      "zoneIds": ["ZONE_GA"],
      "priceTiers": [
        { "priceTierId": "65c000000000000000000311", "type": "TIME", "price": 400000, "startsAt": "2026-11-01T00:00:00Z", "endsAt": "2026-12-31T00:00:00Z", "quantity": null },
        { "priceTierId": "65c000000000000000000312", "type": "QUANTITY", "price": 300000, "startsAt": null, "endsAt": null, "quantity": 2 }
      ],
      "groupDiscounts": [
        { "groupDiscountId": "65c000000000000000000322", "minQuantity": 3, "discountType": "PERCENTAGE", "discountRateBp": 1000, "discountAmount": null }
      ]
    },
    {
      "ticketTypeId": "00000000-0000-4000-8000-00000000c303",
      "name": { "vi": "Ban công", "en": "Balcony" },
      "seatType": "GA",
      "price": 200000,
      "totalQuantity": 50,
      "maxPerOrder": 4,
      "saleStartAt": "2026-11-01T00:00:00Z",
      "saleEndAt": "2026-12-20T00:00:00Z",
      "zoneIds": ["ZONE_GA"],
      "priceTiers": [],
      "groupDiscounts": []
    },
    {
      "ticketTypeId": "00000000-0000-4000-8000-00000000c304",
      "name": { "vi": "Vé mời", "en": "Invitation" },
      "seatType": "GA",
      "price": 0,
      "totalQuantity": 50,
      "maxPerOrder": 2,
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
      "seatMapId": "65c000000000000000000501",
      "zones": [
        { "zoneId": "ZONE_VIP", "name": "VIP", "type": "SEATED", "capacity": null },
        { "zoneId": "ZONE_GA", "name": "Standing", "type": "GA", "capacity": 150 }
      ],
      "seats": [
        { "seatId": "65c000000000000000000601", "zoneId": "ZONE_VIP", "row": "A", "col": 1, "label": "A1" },
        { "seatId": "65c000000000000000000602", "zoneId": "ZONE_VIP", "row": "A", "col": 2, "label": "A2" },
        { "seatId": "65c000000000000000000603", "zoneId": "ZONE_VIP", "row": "A", "col": 3, "label": "A3" },
        { "seatId": "65c000000000000000000604", "zoneId": "ZONE_VIP", "row": "A", "col": 4, "label": "A4" }
      ]
    }
  ]
}

### Đăng nhập người mua
# @name loginBuyer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{buyerEmail}}",
  "password": "{{password}}"
}

### Đăng nhập người mua khác
# @name loginOtherBuyer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{otherBuyerEmail}}",
  "password": "{{password}}"
}

### Chuẩn bị 2: người mua giữ ghế A1, A2, 3 vé đứng và 1 vé ban công
# Mong đợi 201. Nếu 409 BOOKING_RESERVATION_ALREADY_ACTIVE: nhả phiên cũ (file 05) hoặc đặt lại Redis theo mục 4.
# @name prepareHold
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "seatIds": ["65c000000000000000000601", "65c000000000000000000602"],
  "gaItems": [
    { "ticketTypeId": "00000000-0000-4000-8000-00000000c302", "quantity": 3 },
    { "ticketTypeId": "00000000-0000-4000-8000-00000000c303", "quantity": 1 }
  ]
}

### 1. Happy case: tóm tắt thanh toán chưa có voucher và người nhận
# Mong đợi 200, header Cache-Control: no-store; data.status = HELD, data.remainingSeconds <= 600,
# data.eventName.vi = "Đêm nhạc thanh toán", data.eventSlug = "dem-nhac-thanh-toan-2026" (từ read model catalog_events),
# data.venueName = { vi: "Nhà hát Hòa Bình", en: "Hoa Binh Theatre" } (vắng mặt nếu Catalog không gửi venue; không có organizerName vì chưa có nguồn), data.sessionNo = 1, data.recipientIdentityRequired = true,
# data.recipient = null, data.voucher = null, data.lines có 3 dòng:
#   VIP: quantity 2, listPrice 1000000, tickets A1/A2 salePrice 1000000, subtotalAmount 2000000,
#        groupDiscountId 65c...321, groupDiscountAmount 100000.
#   Vé đứng: quantity 3, tickets[0].salePrice 300000 (priceTierId 65c...312), tickets[1..2].salePrice 400000
#        (65c...311), subtotalAmount 1100000, groupDiscountAmount 110000.
#   Ban công: subtotalAmount 200000, groupDiscountId null, groupDiscountAmount 0.
# data.subtotalAmount = 3300000, data.groupDiscountAmount = 210000, data.voucherDiscountAmount = 0,
# data.totalAmount = 3090000. Không có đơn seed c51 thì vé đứng là 300000, 300000, 400000 và tổng = 3000000.
GET {{baseUrl}}/api/v1/reservations/{{reservationId}}/checkout
Authorization: Bearer {{buyerToken}}

### 2. Có voucher và người nhận
# Chuẩn bị: file 07 ca 1 (người nhận) và file 08 ca 1 (CKPERCENT10).
# Mong đợi 200, data.recipient = { fullName, email, phone, identityNumber }, data.voucher.code = CKPERCENT10,
# data.voucher.applicable = true, data.voucher.discountAmount = 150000 (10% của 3090000 = 309000, chạm trần 150000),
# data.voucherDiscountAmount = 150000, data.totalAmount = 2940000.
GET {{baseUrl}}/api/v1/reservations/{{reservationId}}/checkout
Authorization: Bearer {{buyerToken}}

### 3. Voucher đã giữ lượt nhưng không còn áp dụng
# Chuẩn bị: sau ca 2, chạy SQL: UPDATE vouchers SET status = 'PAUSED' WHERE code = 'CKPERCENT10';
# Mong đợi 200, data.voucher.applicable = false, data.voucher.unavailableCode = BOOKING_VOUCHER_PAUSED,
# data.voucher.discountAmount = 0, data.voucherDiscountAmount = 0, data.totalAmount = 3090000.
# Lượt vẫn được giữ (redis-cli ZCARD voucher_holds:00000000-0000-4000-8000-000000000d01 -> 1) đến khi gỡ mã.
# Đặt lại: UPDATE vouchers SET status = 'ACTIVE' WHERE code = 'CKPERCENT10';
GET {{baseUrl}}/api/v1/reservations/{{reservationId}}/checkout
Authorization: Bearer {{buyerToken}}

### 4. Reservation của tài khoản khác
# Mong đợi 404 BOOKING_RESERVATION_NOT_FOUND (không tiết lộ reservation tồn tại).
GET {{baseUrl}}/api/v1/reservations/{{reservationId}}/checkout
Authorization: Bearer {{otherBuyerToken}}

### 5. Không tồn tại
# Mong đợi 404 BOOKING_RESERVATION_NOT_FOUND.
GET {{baseUrl}}/api/v1/reservations/{{missingReservationId}}/checkout
Authorization: Bearer {{buyerToken}}

### 6. reservationId sai định dạng
# Mong đợi 400 BOOKING_RESERVATION_ID_INVALID.
GET {{baseUrl}}/api/v1/reservations/not-a-uuid/checkout
Authorization: Bearer {{buyerToken}}

### Chuẩn bị 3: người mua khác giữ 1 vé ban công rồi nhả ngay
# @name prepareOtherHold
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "gaItems": [{ "ticketTypeId": "00000000-0000-4000-8000-00000000c303", "quantity": 1 }]
}

### Chuẩn bị 3b: nhả phiên của người mua khác
DELETE {{baseUrl}}/api/v1/reservations/{{otherReservationId}}
Authorization: Bearer {{otherBuyerToken}}

### 7. Phiên đã nhả
# Mong đợi 409 BOOKING_RESERVATION_RELEASED.
GET {{baseUrl}}/api/v1/reservations/{{otherReservationId}}/checkout
Authorization: Bearer {{otherBuyerToken}}

### 8. Phiên đã hết hạn
# Không kiểm tra được trong 1 lần gửi với cấu hình mặc định 10 phút. Chạy Booking với RESERVATION_HOLD_TTL=30s,
# gửi lại "Chuẩn bị 2", đợi quá 30 giây rồi gửi: mong đợi 409 BOOKING_RESERVATION_EXPIRED.
GET {{baseUrl}}/api/v1/reservations/{{reservationId}}/checkout
Authorization: Bearer {{buyerToken}}

### 9. Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED (Gateway).
GET {{baseUrl}}/api/v1/reservations/{{reservationId}}/checkout
