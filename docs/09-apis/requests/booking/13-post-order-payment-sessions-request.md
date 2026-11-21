# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id.
# Dữ liệu chuẩn bị: CHUẨN BỊ DỮ LIỆU của file 10 (gồm seed payment_methods ở mục 4) và ca 1, 14 của file 10:
# người mua có đơn PENDING_PAYMENT 2700000 (voucher BTC ORDPCT10), người mua khác có đơn 450000 (voucher ORDPLATFORM).
# Đơn chỉ thanh toán được trước expiresAt (hạn giữ chỗ 10 phút): chạy file này ngay sau file 10.
# Luồng: Booking kiểm tra đơn của người gọi, PENDING_PAYMENT, chưa quá expiresAt -> gRPC Payment CreatePaymentSession
# (cổng 9094, idempotency_key = orderId + ":" + sha256(Idempotency-Key), expires_at = expiresAt của đơn).
# Payment profile dev dùng FAKE_PROVIDER; kết quả thanh toán mô phỏng bằng endpoint dev của Payment
# (docs/09-apis/requests/payment/00-post-dev-fake-payment-results-request.md), gọi thẳng cổng 8084.
# Booking nghe topic payment-events (consumer booking.payment-events, chống trùng bằng inbox_events):
#   PAYMENT_SUCCEEDED -> đơn PAID, ghế seat_state = SOLD, xóa seat_lock và lượt giữ voucher, used_count + 1,
#     ghi voucher_usages, outbox ORDER_PAID (causation_id = event_id của PAYMENT_SUCCEEDED).
#   PAYMENT_FAILED -> hỏi gRPC GetOrderPaymentStatus; còn giao dịch PENDING/SUCCESS thì giữ đơn, ngược lại đơn CANCELLED,
#     nhả ghế, cộng lại tồn kho vé đứng, trả lượt voucher, outbox ORDER_CANCELLED (PAYMENT_FAILED hoặc PAYMENT_EXPIRED).
@baseUrl = http://localhost:8080
@paymentUrl = http://localhost:8084
@buyerEmail = user@tickeasy.test
@otherBuyerEmail = other-user@tickeasy.test
@password = P@ssw0rd
@buyerToken = {{loginBuyer.response.body.data.accessToken}}
@otherBuyerToken = {{loginOtherBuyer.response.body.data.accessToken}}
@orderId = {{pendingOrder.response.body.$.data.content[0].orderId}}
@otherOrderId = {{otherPendingOrder.response.body.$.data.content[0].orderId}}
@missingOrderId = 00000000-0000-4000-8000-000000000e98
@paymentTransactionId = {{createSession.response.body.data.paymentTransactionId}}
@otherPaymentTransactionId = {{createOtherSession.response.body.data.paymentTransactionId}}
@happyKey = pay-13-happy-1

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

### Chuẩn bị 1: đơn chờ thanh toán của người mua
# @name pendingOrder
GET {{baseUrl}}/api/v1/orders?status=PENDING_PAYMENT&size=1
Authorization: Bearer {{buyerToken}}

### Chuẩn bị 2: đơn chờ thanh toán của người mua khác
# @name otherPendingOrder
GET {{baseUrl}}/api/v1/orders?status=PENDING_PAYMENT&size=1
Authorization: Bearer {{otherBuyerToken}}

### 1. Happy case: tạo phiên thanh toán bằng ví giả
# Mong đợi 201; data.orderId = {{orderId}}, data.paymentTransactionId (UUID), data.methodCode FAKE_WALLET,
# data.provider FAKE_PROVIDER, data.status PENDING, data.payUrl https://fake-provider.tickeasy.local/pay/<id>,
# data.amount 2700000, data.currency VND, data.expiresAt = expiresAt của đơn (file 12).
# DB payment: SELECT status, amount, expires_at, idempotency_key FROM payment_transactions WHERE order_id = '{{orderId}}';
#   -> PENDING, 2700000, idempotency_key = '{{orderId}}:' + sha256('pay-13-happy-1')
# @name createSession
POST {{baseUrl}}/api/v1/orders/{{orderId}}/payment-sessions
Authorization: Bearer {{buyerToken}}
Content-Type: application/json
Idempotency-Key: {{happyKey}}

{
  "methodCode": "FAKE_WALLET"
}

### 2. Gửi lặp cùng Idempotency-Key
# Mong đợi 201, header Idempotent-Replayed: true, cùng paymentTransactionId với ca 1; Payment không thêm giao dịch.
POST {{baseUrl}}/api/v1/orders/{{orderId}}/payment-sessions
Authorization: Bearer {{buyerToken}}
Content-Type: application/json
Idempotency-Key: {{happyKey}}

{
  "methodCode": "FAKE_WALLET"
}

### 3. Cùng Idempotency-Key nhưng body khác
# Mong đợi 422 ERR_IDEMPOTENCY_KEY_REUSED.
POST {{baseUrl}}/api/v1/orders/{{orderId}}/payment-sessions
Authorization: Bearer {{buyerToken}}
Content-Type: application/json
Idempotency-Key: {{happyKey}}

{
  "methodCode": "MOMO_WALLET"
}

### 4. Thiếu Idempotency-Key
# Mong đợi 400 ERR_IDEMPOTENCY_KEY_REQUIRED.
POST {{baseUrl}}/api/v1/orders/{{orderId}}/payment-sessions
Authorization: Bearer {{buyerToken}}
Content-Type: application/json

{
  "methodCode": "FAKE_WALLET"
}

### 5. Thiếu methodCode
# Mong đợi 400 BOOKING_PAYMENT_METHOD_CODE_INVALID.
POST {{baseUrl}}/api/v1/orders/{{orderId}}/payment-sessions
Authorization: Bearer {{buyerToken}}
Content-Type: application/json
Idempotency-Key: pay-13-missing-method

{}

### 6. methodCode sai định dạng (chữ thường)
# Mong đợi 400 BOOKING_PAYMENT_METHOD_CODE_INVALID.
POST {{baseUrl}}/api/v1/orders/{{orderId}}/payment-sessions
Authorization: Bearer {{buyerToken}}
Content-Type: application/json
Idempotency-Key: pay-13-lowercase-method

{
  "methodCode": "fake_wallet"
}

### 7. Phương thức không tồn tại
# Mong đợi 404 PAYMENT_METHOD_NOT_FOUND (mã lỗi của Payment qua gRPC).
POST {{baseUrl}}/api/v1/orders/{{orderId}}/payment-sessions
Authorization: Bearer {{buyerToken}}
Content-Type: application/json
Idempotency-Key: pay-13-unknown-method

{
  "methodCode": "UNKNOWN_WALLET"
}

### 8. Phương thức đang tắt
# Mong đợi 409 PAYMENT_METHOD_INACTIVE.
POST {{baseUrl}}/api/v1/orders/{{orderId}}/payment-sessions
Authorization: Bearer {{buyerToken}}
Content-Type: application/json
Idempotency-Key: pay-13-inactive-method

{
  "methodCode": "FAKE_WALLET_DISABLED"
}

### 9. MoMo chưa cấu hình ở môi trường dev
# Mong đợi 409 PAYMENT_PROVIDER_UNSUPPORTED (chưa có adapter MoMo).
POST {{baseUrl}}/api/v1/orders/{{orderId}}/payment-sessions
Authorization: Bearer {{buyerToken}}
Content-Type: application/json
Idempotency-Key: pay-13-momo

{
  "methodCode": "MOMO_WALLET"
}

### 10. Đơn của tài khoản khác
# Mong đợi 404 BOOKING_ORDER_NOT_FOUND.
POST {{baseUrl}}/api/v1/orders/{{orderId}}/payment-sessions
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json
Idempotency-Key: pay-13-foreign

{
  "methodCode": "FAKE_WALLET"
}

### 11. Đơn không tồn tại
# Mong đợi 404 BOOKING_ORDER_NOT_FOUND.
POST {{baseUrl}}/api/v1/orders/{{missingOrderId}}/payment-sessions
Authorization: Bearer {{buyerToken}}
Content-Type: application/json
Idempotency-Key: pay-13-missing-order

{
  "methodCode": "FAKE_WALLET"
}

### 12. orderId sai định dạng
# Mong đợi 400 BOOKING_ORDER_ID_INVALID.
POST {{baseUrl}}/api/v1/orders/not-a-uuid/payment-sessions
Authorization: Bearer {{buyerToken}}
Content-Type: application/json
Idempotency-Key: pay-13-bad-order-id

{
  "methodCode": "FAKE_WALLET"
}

### 13. Mô phỏng thanh toán thành công (Payment dev, cổng 8084)
# Mong đợi 200, data.outcome APPLIED, data.eventType PAYMENT_SUCCEEDED. Đợi vài giây cho relay và consumer rồi kiểm tra:
#   GET đơn (file 12) -> status PAID, paidAt có giá trị.
#   Redis: HGET seat_state:00000000-0000-4000-8000-00000000e401 65e000000000000000000601 -> SOLD;
#     EXISTS seat_lock:00000000-0000-4000-8000-00000000e401:65e000000000000000000601 -> 0;
#     HGET reservation:<reservationId> status -> COMPLETED;
#     ZSCORE voucher_holds:00000000-0000-4000-8000-000000000e51 <reservationId> -> (nil)
#   DB booking: SELECT used_count FROM vouchers WHERE code = 'ORDPCT10'; -> 1
#     SELECT discount_amount, sponsor_type FROM voucher_usages WHERE order_id = '{{orderId}}'; -> 200000, ORGANIZER
#     SELECT event_type, causation_id, payload FROM outbox_events WHERE aggregate_id = '{{orderId}}';
#       -> ORDER_PAID; payload: sessionNo 1, sessionName "Suất 1", subtotalAmount 3000000, organizerDiscountAmount 300000,
#          platformDiscountAmount 0, platformSubsidyAmount 0, payableAmount 2700000, platformFeeRateBp 500,
#          platformFeeAmount 135000, gatewayPaymentFeeAmount 54000 (200 bp), feeConfigVersion finance-v1, 4 items
#     SELECT consumer, event_type FROM inbox_events WHERE consumer = 'booking.payment-events';
#   Gửi lại request này: Payment trả ALREADY_FINAL, không có PAYMENT_SUCCEEDED thứ hai; nếu Kafka giao lại message cũ,
#   inbox bỏ qua nên không có ORDER_PAID thứ hai.
POST {{paymentUrl}}/api/v1/internal/dev/fake-provider/payment-results
Content-Type: application/json

{
  "paymentTransactionId": "{{paymentTransactionId}}",
  "result": "SUCCESS"
}

### 14. Đơn đã thanh toán
# Gửi sau ca 13. Mong đợi 409 BOOKING_ORDER_ALREADY_PAID.
POST {{baseUrl}}/api/v1/orders/{{orderId}}/payment-sessions
Authorization: Bearer {{buyerToken}}
Content-Type: application/json
Idempotency-Key: pay-13-after-paid

{
  "methodCode": "FAKE_WALLET"
}

### 15. Phiên thanh toán của người mua khác
# Mong đợi 201, data.amount 450000.
# @name createOtherSession
POST {{baseUrl}}/api/v1/orders/{{otherOrderId}}/payment-sessions
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json
Idempotency-Key: pay-13-other-1

{
  "methodCode": "FAKE_WALLET"
}

### 16. Mô phỏng thanh toán thất bại
# Mong đợi 200, data.eventType PAYMENT_FAILED. Đợi vài giây rồi kiểm tra:
#   GET đơn của người mua khác -> status CANCELLED, cancelledAt có giá trị, items status CANCELLED.
#   Redis: inventory_ga:00000000-0000-4000-8000-00000000e401:00000000-0000-4000-8000-00000000e302 cộng lại 1;
#     HGET reservation:<reservationId> status -> EXPIRED;
#     ZSCORE voucher_holds:00000000-0000-4000-8000-000000000e52 <reservationId> -> (nil)
#   DB booking: vouchers ORDPLATFORM used_count vẫn 0; outbox_events ORDER_CANCELLED, payload
#     cancellationReasonType PAYMENT_FAILED, wasPaid false, paymentTransactionId = {{otherPaymentTransactionId}}.
POST {{paymentUrl}}/api/v1/internal/dev/fake-provider/payment-results
Content-Type: application/json

{
  "paymentTransactionId": "{{otherPaymentTransactionId}}",
  "result": "FAILED",
  "failureReason": "Insufficient balance"
}

### 17. Đơn đã hủy
# Gửi sau ca 16. Mong đợi 409 BOOKING_ORDER_CANCELLED.
POST {{baseUrl}}/api/v1/orders/{{otherOrderId}}/payment-sessions
Authorization: Bearer {{otherBuyerToken}}
Content-Type: application/json
Idempotency-Key: pay-13-after-cancel

{
  "methodCode": "FAKE_WALLET"
}

### 18. Quá hạn thanh toán
# Không kiểm tra được trong 1 lần gửi với cấu hình mặc định. Tạo đơn mới (file 10) với Booking chạy
# RESERVATION_HOLD_TTL=1m, đợi quá expiresAt rồi gửi: mong đợi 409 BOOKING_ORDER_PAYMENT_EXPIRED.
POST {{baseUrl}}/api/v1/orders/{{orderId}}/payment-sessions
Authorization: Bearer {{buyerToken}}
Content-Type: application/json
Idempotency-Key: pay-13-expired

{
  "methodCode": "FAKE_WALLET"
}

### 19. Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED (Gateway).
POST {{baseUrl}}/api/v1/orders/{{orderId}}/payment-sessions
Content-Type: application/json
Idempotency-Key: pay-13-no-token

{
  "methodCode": "FAKE_WALLET"
}

# Giới hạn không kiểm được bằng request đơn lẻ:
# - Payment không chạy hoặc không trả lời trong PAYMENT_GRPC_DEADLINE_MS (mặc định 5000): tắt Payment rồi gửi ca 1 với
#   key mới -> 503 BOOKING_PAYMENT_UNAVAILABLE; key không bị giữ, gửi lại cùng key sau khi Payment chạy lại là được.
# - Worker hết hạn (mỗi ORDER_EXPIRY_WORKER_DELAY, mặc định 15s):
#   * Phiên HELD quá expiresAt: Lua nhả phiên (EXPIRED), cộng lại vé đứng, inventory_total, trả lượt voucher.
#   * Đơn PENDING_PAYMENT quá expiresAt + ORDER_PAYMENT_GRACE (3m): gọi gRPC GetOrderPaymentStatus; SUCCESS/PENDING thì
#     gia hạn giữ ghế thêm 5 phút; NONE/FAILED/CANCELLED/EXPIRED thì hủy (ORDER_CANCELLED PAYMENT_EXPIRED) và nhả chỗ.
#   Kiểm tra: chạy Booking với RESERVATION_HOLD_TTL=1m, ORDER_PAYMENT_GRACE=30s, Payment với
#   PAYMENT_SESSION_EXPIRY_GRACE=30s; tạo đơn, tạo phiên thanh toán, không gửi kết quả, đợi khoảng 2 phút.
# - Thanh toán về trễ: sau khi worker hủy đơn ở trên, đặt lại giao dịch về PENDING (SQL trên DB payment:
#   UPDATE payment_transactions SET status = 'PENDING', failure_reason = NULL WHERE id = '<id>';) rồi gửi kết quả SUCCESS
#   như ca 13. Ghế và vé đứng còn trống -> đơn PAID lại, ORDER_PAID; đã có người khác giữ (giữ lại cùng ghế trước khi gửi)
#   -> đơn vẫn CANCELLED, outbox ORDER_AUTO_REFUND_REQUESTED (reasonType LATE_PAYMENT_SEAT_UNAVAILABLE,
#   idempotencyKey late-payment:<paymentTransactionId>, refundAmount = số tiền giao dịch).
# - Hai giao dịch cùng đơn: gửi ca 1 với key khác (trước ca 13) tạo thêm một giao dịch PENDING; PAYMENT_FAILED của một
#   giao dịch không hủy đơn khi giao dịch kia còn PENDING (GetOrderPaymentStatus trả PENDING).
