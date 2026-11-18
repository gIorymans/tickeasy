# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
#
# CHUẨN BỊ DỮ LIỆU (dùng chung cho file 10-13):
# 1. Booking chạy profile dev, migration V004-V008 đã áp dụng (khởi động service là đủ). Payment chạy profile dev
#    (FAKE_PROVIDER, gRPC 9094), migration V002 đã áp dụng. Gateway đã route /api/v1/orders/** (cả payment-sessions)
#    sang Booking.
# 2. Gửi "Chuẩn bị 1" bên dưới (cổng Booking 8083): dựng read model sự kiện e01 và tồn kho Redis.
#    Kiểm tra: redis-cli GET inventory_total:00000000-0000-4000-8000-00000000e401 -> "64"
# 3. SQL seed trên DB booking (voucher của sự kiện e01):
#      DELETE FROM vouchers WHERE code LIKE 'ORD%';
#      INSERT INTO vouchers (id, event_id, org_id, code, sponsor_type, discount_type, discount_value, max_discount_amount,
#        max_usage, used_count, per_account_limit, min_order_amount, ticket_type_ids, exclude_automatic_offers, status,
#        target_type, target_ids, valid_from, valid_until) VALUES
#      ('00000000-0000-4000-8000-000000000e51','00000000-0000-4000-8000-000000000e01','00000000-0000-4000-8000-0000000000a1','ORDPCT10','ORGANIZER','PERCENTAGE',10,200000,100,0,1,0,'{}',false,'ACTIVE',NULL,'{}','2026-11-01T00:00:00Z','2027-01-31T00:00:00Z'),
#      ('00000000-0000-4000-8000-000000000e52',NULL,NULL,'ORDPLATFORM','PLATFORM','FIXED_AMOUNT',50000,NULL,100,0,1,0,'{}',false,'ACTIVE','EVENT','{00000000-0000-4000-8000-000000000e01}','2026-11-01T00:00:00Z','2027-01-31T00:00:00Z'),
#      ('00000000-0000-4000-8000-000000000e53','00000000-0000-4000-8000-000000000e01','00000000-0000-4000-8000-0000000000a1','ORDPAUSE','ORGANIZER','FIXED_AMOUNT',30000,NULL,100,0,1,0,'{}',false,'ACTIVE',NULL,'{}','2026-11-01T00:00:00Z','2027-01-31T00:00:00Z');
# 4. SQL seed trên DB payment (phương thức thanh toán dev):
#      INSERT INTO payment_methods (code, provider, display_name, display_order, is_active) VALUES
#        ('FAKE_WALLET', 'FAKE_PROVIDER', 'Fake wallet (dev)', 90, TRUE),
#        ('FAKE_WALLET_DISABLED', 'FAKE_PROVIDER', 'Fake wallet disabled (dev)', 91, FALSE),
#        ('MOMO_WALLET', 'MOMO', 'Ví MoMo', 1, TRUE)
#      ON CONFLICT (code) DO NOTHING;
# 5. Đặt lại để chạy lại từ đầu (chỉ dữ liệu test), rồi gửi lại "Chuẩn bị 1" và chạy lại mục 3:
#      DB booking: DELETE FROM voucher_usages WHERE voucher_id IN (SELECT id FROM vouchers WHERE code LIKE 'ORD%');
#        DELETE FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE event_id = '00000000-0000-4000-8000-000000000e01');
#        DELETE FROM orders WHERE event_id = '00000000-0000-4000-8000-000000000e01';
#      Redis: redis-cli --scan --pattern '*00000000-0000-4000-8000-00000000e4*' | xargs redis-cli DEL
#        redis-cli --scan --pattern 'reservation_active:00000000-0000-4000-8000-000000000e01:*' | xargs redis-cli DEL
#        redis-cli --scan --pattern 'voucher_*holds:00000000-0000-4000-8000-000000000e5*' | xargs redis-cli DEL
#        redis-cli --scan --pattern 'idempotency:orders.*' | xargs redis-cli DEL
#        redis-cli --scan --pattern 'booking:*:v1:00000000-0000-4000-8000-00000000e*' | xargs redis-cli DEL
# Sự kiện e01: phí nền tảng 500 bp, hạn mức 10 vé/tài khoản, không yêu cầu CCCD, mỗi hạng tối đa 4 vé/đơn.
#   VIP (e301, ghế E1-E4) 1.000.000, giảm nhóm từ 2 vé: 100.000 cho cả dòng. Vé đứng (e302) 500.000. Vé mời (e304) 0 đồng.
# Đơn chốt giá như tóm tắt checkout (file 06): giá bán, giảm nhóm, voucher. Giảm nhóm chia đều theo giá bán trong dòng,
# voucher chia theo (giá bán - giảm nhóm) của các vé được áp; phần lẻ cộng lần lượt từ vé đầu.
# Phí nền tảng từng vé = round_half_up((giá bán - giảm giá do BTC tài trợ) x 500 / 10000); voucher nền tảng không làm giảm
# cơ sở tính phí (discount-promotion-business 2.1, 2.2).
# Tạo đơn ghi orders + order_items trong 1 transaction rồi chạy Lua script trên Redis: reservation chuyển ORDERED,
# seat_lock và lượt voucher được giữ đến expiresAt + 3 phút ân hạn + 2 phút dự phòng; Lua từ chối thì rollback đơn.
# Không phát event khi tạo đơn: contract chỉ có ORDER_PAID, ORDER_CANCELLED, ORDER_AUTO_REFUND_REQUESTED.
@baseUrl = http://localhost:8080
@bookingUrl = http://localhost:8083
@buyerEmail = user@tickeasy.test
@otherBuyerEmail = other-user@tickeasy.test
@password = P@ssw0rd
@buyerToken = {{loginBuyer.response.body.data.accessToken}}
@otherBuyerToken = {{loginOtherBuyer.response.body.data.accessToken}}
@sessionId = 00000000-0000-4000-8000-00000000e401
@vipTicketTypeId = 00000000-0000-4000-8000-00000000e301
@gaTicketTypeId = 00000000-0000-4000-8000-00000000e302
@freeTicketTypeId = 00000000-0000-4000-8000-00000000e304
@reservationId = {{prepareHold.response.body.data.reservationId}}
@otherReservationId = {{prepareOtherHold.response.body.data.reservationId}}
@releasedReservationId = {{prepareReleasedHold.response.body.data.reservationId}}
@freeReservationId = {{prepareFreeHold.response.body.data.reservationId}}
@missingReservationId = 00000000-0000-4000-8000-000000000e99
@happyKey = order-10-happy-1

### Chuẩn bị 1: sự kiện e01 đang bán
# Mong đợi 200, data.topic = event-lifecycle-events.
POST {{bookingUrl}}/api/v1/internal/dev/event-approvals
Content-Type: application/json

{
  "catalogEventId": "00000000-0000-4000-8000-000000000e01",
  "orgId": "00000000-0000-4000-8000-0000000000a1",
  "categoryId": "507f1f77bcf86cd799439011",
  "slug": "dem-nhac-dat-ve-2026",
  "name": { "vi": "Đêm nhạc đặt vé", "en": "Order Night" },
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
  "salesPolicy": { "maxTicketsPerAccount": 10, "waitingRoomEnabled": false, "recipientIdentityRequired": false },
  "refundPolicy": { "type": "NON_REFUNDABLE", "version": "refund-policy-v1", "configVersion": "platform-refund-v1", "tiers": [] },
  "ticketTypes": [
    {
      "ticketTypeId": "{{vipTicketTypeId}}",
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
        { "groupDiscountId": "65e000000000000000000321", "minQuantity": 2, "discountType": "FIXED_AMOUNT", "discountRateBp": null, "discountAmount": 100000 }
      ]
    },
    {
      "ticketTypeId": "{{gaTicketTypeId}}",
      "name": { "vi": "Vé đứng", "en": "Standing" },
      "seatType": "GA",
      "price": 500000,
      "totalQuantity": 30,
      "maxPerOrder": 4,
      "saleStartAt": "2026-11-01T00:00:00Z",
      "saleEndAt": "2026-12-20T00:00:00Z",
      "zoneIds": ["ZONE_GA"],
      "priceTiers": [],
      "groupDiscounts": []
    },
    {
      "ticketTypeId": "{{freeTicketTypeId}}",
      "name": { "vi": "Vé mời", "en": "Invitation" },
      "seatType": "GA",
      "price": 0,
      "totalQuantity": 30,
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
      "seatMapId": "65e000000000000000000501",
      "zones": [
        { "zoneId": "ZONE_VIP", "name": "VIP", "type": "SEATED", "capacity": null },
        { "zoneId": "ZONE_GA", "name": "Standing", "type": "GA", "capacity": 60 }
      ],
      "seats": [
        { "seatId": "65e000000000000000000601", "zoneId": "ZONE_VIP", "row": "E", "col": 1, "label": "E1" },
        { "seatId": "65e000000000000000000602", "zoneId": "ZONE_VIP", "row": "E", "col": 2, "label": "E2" },
        { "seatId": "65e000000000000000000603", "zoneId": "ZONE_VIP", "row": "E", "col": 3, "label": "E3" },
        { "seatId": "65e000000000000000000604", "zoneId": "ZONE_VIP", "row": "E", "col": 4, "label": "E4" }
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

### Chuẩn bị 2: người mua giữ ghế E1, E2 và 2 vé đứng
# Mong đợi 201. Nếu 409 BOOKING_RESERVATION_ALREADY_ACTIVE: nhả phiên cũ (file 05) hoặc đặt lại theo mục 5.
# @name prepareHold
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "seatIds": ["65e000000000000000000601", "65e000000000000000000602"],
  "gaItems": [{ "ticketTypeId": "{{gaTicketTypeId}}", "quantity": 2 }]
}

### Chuẩn bị 2b: người nhận vé
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/recipient
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "fullName": "Nguyen Van A",
  "email": "buyer@tickeasy.test",
  "phone": "0901234567"
}

### Chuẩn bị 2c: áp voucher BTC ORDPCT10
# Mong đợi 200, data.subtotalAmount 3000000, groupDiscountAmount 100000, voucherDiscountAmount 200000
# (10% của 2900000 = 290000, chạm trần 200000), totalAmount 2700000.
PUT {{baseUrl}}/api/v1/reservations/{{reservationId}}/voucher
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "code": "ORDPCT10"
}

### 1. Happy case: tạo đơn từ phiên giữ chỗ có voucher BTC
# Response dùng chung OrderResponse với file 12: đơn mới luôn có data.payment = null và items[].ticketId/ticketStatus = null.
# Mong đợi 201, header Location /api/v1/orders/{orderId}; data.status = PENDING_PAYMENT,
# data.reservationId = {{reservationId}}, data.expiresAt = expiresAt của phiên (file 04), data.remainingSeconds <= 600,
# data.eventName.vi = "Đêm nhạc đặt vé", data.sessionNo = 1, data.recipient.fullName = "Nguyen Van A", data.voucherCode = ORDPCT10,
# data.subtotalAmount 3000000, data.organizerDiscountAmount 300000 (giảm nhóm 100000 + voucher 200000),
# data.platformDiscountAmount 0, data.discountAmount 300000, data.payableAmount 2700000, data.currency VND.
# data.items có 4 vé (quantity 1, status VALID):
#   VIP E1, E2: listPrice 1000000, salePrice 1000000, discountAllocated 115518 (50000 nhóm + 65518 voucher), paidPrice 884482.
#   Vé đứng x2: salePrice 500000, discountAllocated 34482, paidPrice 465518, seatId null, seatType GA.
# Kiểm tra DB booking:
#   SELECT status, reservation_id, voucher_discount_amount, organizer_discount_amount, payable_amount, expires_at
#     FROM orders WHERE reservation_id = '{{reservationId}}';  -> PENDING_PAYMENT, 200000, 300000, 2700000
#   SELECT seat_label, paid_price, platform_fee_rate_bp, platform_fee_amount FROM order_items WHERE order_id = '<orderId>';
#     -> E1/E2: 884482, 500, 44224; vé đứng: 465518, 500, 23276 (tổng phí 135000)
# Kiểm tra Redis:
#   HGET reservation:{{reservationId}} status -> ORDERED; HGET ... orderId -> orderId
#   PTTL seat_lock:{{sessionId}}:65e000000000000000000601 -> khoảng (expiresAt + 5 phút - now)
#   ZSCORE voucher_holds:00000000-0000-4000-8000-000000000e51 {{reservationId}} -> expiresAt + 5 phút (ms)
#   GET reservation_active:00000000-0000-4000-8000-000000000e01:<accountId> -> (nil)
# expectedPayableAmount (tùy chọn, VND) khớp tổng thanh toán hiện tại 2700000 nên đơn được tạo bình thường; bỏ trường này
# thì hành vi như cũ.
# @name createOrder
POST {{baseUrl}}/api/v1/orders
Authorization: Bearer {{buyerToken}}
Content-Type: application/json
Idempotency-Key: {{happyKey}}

{
  "reservationId": "{{reservationId}}",
  "expectedPayableAmount": 2700000
}

### 2. Gửi lặp cùng Idempotency-Key và cùng body
# Mong đợi 201, header Idempotent-Replayed: true, data.orderId trùng ca 1. DB vẫn chỉ 1 đơn cho reservation này.
# Replay trả đơn cũ từ bản lưu, không so lại expectedPayableAmount.
POST {{baseUrl}}/api/v1/orders
Authorization: Bearer {{buyerToken}}
Content-Type: application/json
Idempotency-Key: {{happyKey}}

{
  "reservationId": "{{reservationId}}",
  "expectedPayableAmount": 2700000
}

### 3. Cùng Idempotency-Key nhưng body khác
# Mong đợi 422 ERR_IDEMPOTENCY_KEY_REUSED.
POST {{baseUrl}}/api/v1/orders
Authorization: Bearer {{buyerToken}}
Content-Type: application/json
Idempotency-Key: {{happyKey}}

{
  "reservationId": "{{missingReservationId}}"
}

### 4. Key mới cho phiên đã tạo đơn
# Mong đợi 409 BOOKING_RESERVATION_ALREADY_ORDERED.
POST {{baseUrl}}/api/v1/orders
Authorization: Bearer {{buyerToken}}
Content-Type: application/json
Idempotency-Key: order-10-second-key

{
  "reservationId": "{{reservationId}}"
}

### 5. Phiên đã tạo đơn không còn sửa được ở bước checkout
# Mong đợi 409 BOOKING_RESERVATION_ALREADY_ORDERED (giá, voucher, người nhận đã chốt trên đơn).
GET {{baseUrl}}/api/v1/reservations/{{reservationId}}/checkout
Authorization: Bearer {{buyerToken}}

### 6. Thiếu Idempotency-Key
# Mong đợi 400 ERR_IDEMPOTENCY_KEY_REQUIRED.
POST {{baseUrl}}/api/v1/orders
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "reservationId": "{{reservationId}}"
}

### 7. Idempotency-Key vượt 255 ký tự (256 ký tự)
# Mong đợi 400 ERR_IDEMPOTENCY_KEY_INVALID. Key đúng 255 ký tự in được là hợp lệ.
POST {{baseUrl}}/api/v1/orders
Authorization: Bearer {{buyerToken}}
Content-Type: application/json
Idempotency-Key: kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk

{
  "reservationId": "{{reservationId}}"
}

### 8. Thiếu reservationId
# Mong đợi 400 BOOKING_RESERVATION_ID_INVALID.
POST {{baseUrl}}/api/v1/orders
Authorization: Bearer {{buyerToken}}
Content-Type: application/json
Idempotency-Key: order-10-missing-id

{}

### 9. reservationId sai định dạng
# Mong đợi 400 BOOKING_RESERVATION_ID_INVALID.
POST {{baseUrl}}/api/v1/orders
Authorization: Bearer {{buyerToken}}
Content-Type: application/json
Idempotency-Key: order-10-bad-id

{
  "reservationId": "not-a-uuid"
}

### 10. Phiên giữ chỗ không tồn tại
# Mong đợi 404 BOOKING_RESERVATION_NOT_FOUND.
POST {{baseUrl}}/api/v1/orders
Authorization: Bearer {{buyerToken}}
Content-Type: application/json
Idempotency-Key: order-10-missing

{
  "reservationId": "{{missingReservationId}}"
}

### Chuẩn bị 3: người mua khác giữ 1 vé đứng, chưa nhập người nhận
# @name prepareOtherHold
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "gaItems": [{ "ticketTypeId": "{{gaTicketTypeId}}", "quantity": 1 }]
}

### 11. Phiên của tài khoản khác
# Mong đợi 404 BOOKING_RESERVATION_NOT_FOUND (không tiết lộ phiên tồn tại).
POST {{baseUrl}}/api/v1/orders
Authorization: Bearer {{buyerToken}}
Content-Type: application/json
Idempotency-Key: order-10-foreign

{
  "reservationId": "{{otherReservationId}}"
}

### 12. Chưa nhập người nhận vé
# Mong đợi 409 BOOKING_RECIPIENT_REQUIRED. Không có đơn mới, reservation vẫn HELD.
POST {{baseUrl}}/api/v1/orders
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json
Idempotency-Key: order-10-no-recipient

{
  "reservationId": "{{otherReservationId}}"
}

### Chuẩn bị 3b: người nhận của người mua khác
PUT {{baseUrl}}/api/v1/reservations/{{otherReservationId}}/recipient
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json

{
  "fullName": "Tran Thi B",
  "email": "other-buyer@tickeasy.test",
  "phone": "0912345678"
}

### Chuẩn bị 3c: áp ORDPAUSE rồi tạm dừng mã
# Sau khi gửi, chạy SQL: UPDATE vouchers SET status = 'PAUSED' WHERE code = 'ORDPAUSE';
PUT {{baseUrl}}/api/v1/reservations/{{otherReservationId}}/voucher
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json

{
  "code": "ORDPAUSE"
}

### 13. Voucher đang giữ không còn áp dụng
# Mong đợi 409 BOOKING_VOUCHER_PAUSED (cùng mã unavailableCode của checkout). Người mua phải gỡ hoặc thay mã.
# Đặt lại: UPDATE vouchers SET status = 'ACTIVE' WHERE code = 'ORDPAUSE';
POST {{baseUrl}}/api/v1/orders
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json
Idempotency-Key: order-10-paused-voucher

{
  "reservationId": "{{otherReservationId}}"
}

### Chuẩn bị 3d: thay bằng voucher nền tảng ORDPLATFORM
# Mong đợi 200, data.voucher.sponsorType = PLATFORM, voucherDiscountAmount 50000, totalAmount 450000.
PUT {{baseUrl}}/api/v1/reservations/{{otherReservationId}}/voucher
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json

{
  "code": "ORDPLATFORM"
}

### 13b. Tổng thanh toán đã đổi so với số người mua thấy
# Giữ nguyên phiên và voucher ORDPLATFORM của "Chuẩn bị 3d" (tổng hiện tại 450000), người mua gửi số đã thấy là 500000.
# Mong đợi 409 BOOKING_PRICE_CHANGED, error.details[0].payableAmount = 450000; KHÔNG tạo đơn
# (DB: SELECT count(*) FROM orders WHERE reservation_id = '{{otherReservationId}}' -> 0), phiên vẫn giữ chỗ để gửi lại với số mới.
POST {{baseUrl}}/api/v1/orders
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json
Idempotency-Key: order-10-price-changed

{
  "reservationId": "{{otherReservationId}}",
  "expectedPayableAmount": 500000
}

### 13c. expectedPayableAmount không hợp lệ
# Mong đợi 400 BOOKING_EXPECTED_PAYABLE_AMOUNT_INVALID (phải là số nguyên dương). Thử thêm 0 và "abc" (sai kiểu -> 400 chung của
# Gateway/Jackson).
POST {{baseUrl}}/api/v1/orders
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json
Idempotency-Key: order-10-price-invalid

{
  "reservationId": "{{otherReservationId}}",
  "expectedPayableAmount": -1
}

### 14. Đơn có voucher nền tảng
# Mong đợi 201, data.subtotalAmount 500000, data.organizerDiscountAmount 0, data.platformDiscountAmount 50000,
# data.payableAmount 450000; item vé đứng: discountAllocated 50000, paidPrice 450000.
# DB: order_items.platform_fee_amount = 25000 (phí tính trên 500000, voucher nền tảng không giảm cơ sở tính phí).
POST {{baseUrl}}/api/v1/orders
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json
Idempotency-Key: order-10-platform-voucher

{
  "reservationId": "{{otherReservationId}}"
}

### Chuẩn bị 4: người mua giữ 1 vé đứng rồi nhả ngay
# Ca 1 đã chuyển phiên trước sang đơn và gỡ đánh dấu phiên đang giữ, nên người mua giữ được phiên mới.
# @name prepareReleasedHold
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "gaItems": [{ "ticketTypeId": "{{gaTicketTypeId}}", "quantity": 1 }]
}

### Chuẩn bị 4b: nhả phiên
DELETE {{baseUrl}}/api/v1/reservations/{{releasedReservationId}}
Authorization: Bearer {{buyerToken}}

### 15. Phiên đã nhả
# Mong đợi 409 BOOKING_RESERVATION_RELEASED.
POST {{baseUrl}}/api/v1/orders
Authorization: Bearer {{buyerToken}}
Content-Type: application/json
Idempotency-Key: order-10-released

{
  "reservationId": "{{releasedReservationId}}"
}

### Chuẩn bị 5: người mua giữ 2 vé mời 0 đồng
# @name prepareFreeHold
POST {{baseUrl}}/api/v1/reservations
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "sessionId": "{{sessionId}}",
  "gaItems": [{ "ticketTypeId": "{{freeTicketTypeId}}", "quantity": 2 }]
}

### Chuẩn bị 5b: người nhận của phiên vé mời
PUT {{baseUrl}}/api/v1/reservations/{{freeReservationId}}/recipient
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "fullName": "Nguyen Van A",
  "email": "buyer@tickeasy.test",
  "phone": "0901234567"
}

### 16. Đơn không có gì phải thanh toán
# Mong đợi 409 BOOKING_FREE_ORDER_UNSUPPORTED (Payment không nhận số tiền 0). Sau ca này nhả phiên vé mời (file 05).
POST {{baseUrl}}/api/v1/orders
Authorization: Bearer {{buyerToken}}
Content-Type: application/json
Idempotency-Key: order-10-free

{
  "reservationId": "{{freeReservationId}}"
}

### 17. Phiên đã hết hạn
# Không kiểm tra được trong 1 lần gửi với cấu hình mặc định 10 phút. Chạy Booking với RESERVATION_HOLD_TTL=30s,
# gửi lại "Chuẩn bị 5" và 5b, đợi quá 30 giây rồi gửi: mong đợi 409 BOOKING_RESERVATION_EXPIRED.
POST {{baseUrl}}/api/v1/orders
Authorization: Bearer {{buyerToken}}
Content-Type: application/json
Idempotency-Key: order-10-expired

{
  "reservationId": "{{freeReservationId}}"
}

### 18. Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED (Gateway).
POST {{baseUrl}}/api/v1/orders
Content-Type: application/json
Idempotency-Key: order-10-no-token

{
  "reservationId": "{{reservationId}}"
}

# Giới hạn không kiểm được bằng request đơn lẻ:
# - Sự kiện tạm dừng bán sau khi giữ chỗ: gửi lại "Chuẩn bị 1" với "revision": 2, "salesPaused": true, đợi cache
#   booking context hết hạn (BOOKING_CONTEXT_CACHE_TTL, mặc định 30s) rồi tạo đơn -> 409 BOOKING_SALES_PAUSED;
#   đặt lại bằng "revision": 3, "salesPaused": false.
# - Hai request song song cùng Idempotency-Key: request sau nhận 409 ERR_IDEMPOTENCY_REQUEST_IN_PROGRESS khi request
#   đầu chưa xong; hai key khác nhau cho cùng phiên: unique orders.reservation_id và Lua script chỉ cho 1 đơn, đơn còn
#   lại nhận 409 BOOKING_RESERVATION_ALREADY_ORDERED. Cần công cụ gửi song song (integration test).
# - Đơn và trạng thái ORDERED trên Redis: Lua từ chối (ví dụ phiên vừa hết hạn) thì transaction rollback, không còn
#   đơn; nếu commit lỗi sau khi Redis đã ORDERED, worker hết hạn nhả phiên không có đơn khi tới hạn giữ.
