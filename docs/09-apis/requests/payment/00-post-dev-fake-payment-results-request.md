# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Provider giả trả kết quả thanh toán, chỉ có ở profile dev/local của Payment và không đi qua Gateway:
# gọi thẳng cổng Payment. Endpoint không cần token. Không gọi trên môi trường dùng chung khi chưa thống nhất.
# Luồng: request -> FakePaymentProvider dựng callback ký HMAC-SHA256 -> PaymentResultService (đường dùng chung
# với webhook MoMo sau này): ghi payment_webhooks, xác minh chữ ký, chỉ chuyển trạng thái từ PENDING,
# ghi outbox_events PAYMENT_SUCCEEDED / PAYMENT_FAILED cùng transaction -> relay đẩy lên topic payment-events (key orderId).
# Payload event theo libs/tickeasy-contracts/event-contracts/schemas/payment/payment-succeeded.v1 và payment-failed.v1.
#
# Chuẩn bị dữ liệu (DB payment; migration V002 phải đã chạy, tức Payment đã khởi động ít nhất một lần):
#   INSERT INTO payment_methods (code, provider, display_name, display_order, is_active) VALUES
#     ('FAKE_WALLET', 'FAKE_PROVIDER', 'Fake wallet (dev)', 90, TRUE),
#     ('FAKE_WALLET_DISABLED', 'FAKE_PROVIDER', 'Fake wallet disabled (dev)', 91, FALSE),
#     ('MOMO_WALLET', 'MOMO', 'Ví MoMo', 1, TRUE)
#   ON CONFLICT (code) DO NOTHING;
#   INSERT INTO payment_transactions (id, order_id, buyer_account_id, method_code, provider, amount,
#     gateway_fee_rate_bp, fee_config_version, gateway_fee_amount, net_amount, currency, status,
#     provider_trans_id, idempotency_key, expires_at, paid_at, created_at, updated_at) VALUES
#     ('7d1e2f3a-2222-4b6c-8d4e-000000000901','4b9c1d2e-1111-4a5b-9c3d-000000000901','00000000-0000-4000-8000-000000000301','FAKE_WALLET','FAKE_PROVIDER',1000000,200,'finance-v1',20000,980000,'VND','PENDING',NULL,'seed-payment-901','2027-12-31T00:00:00Z',NULL,NOW(),NOW()),
#     ('7d1e2f3a-2222-4b6c-8d4e-000000000902','4b9c1d2e-1111-4a5b-9c3d-000000000902','00000000-0000-4000-8000-000000000301','FAKE_WALLET','FAKE_PROVIDER',1500000,200,'finance-v1',30000,1470000,'VND','PENDING',NULL,'seed-payment-902','2027-12-31T00:00:00Z',NULL,NOW(),NOW()),
#     ('7d1e2f3a-2222-4b6c-8d4e-000000000903','4b9c1d2e-1111-4a5b-9c3d-000000000903','00000000-0000-4000-8000-000000000301','FAKE_WALLET','FAKE_PROVIDER',500000,200,'finance-v1',10000,490000,'VND','PENDING',NULL,'seed-payment-903','2027-12-31T00:00:00Z',NULL,NOW(),NOW()),
#     ('7d1e2f3a-2222-4b6c-8d4e-000000000904','4b9c1d2e-1111-4a5b-9c3d-000000000904','00000000-0000-4000-8000-000000000301','FAKE_WALLET','FAKE_PROVIDER',250000,200,'finance-v1',5000,245000,'VND','PENDING',NULL,'seed-payment-904','2027-12-31T00:00:00Z',NULL,NOW(),NOW()),
#     ('7d1e2f3a-2222-4b6c-8d4e-000000000905','4b9c1d2e-1111-4a5b-9c3d-000000000905','00000000-0000-4000-8000-000000000301','FAKE_WALLET','FAKE_PROVIDER',750000,200,'finance-v1',15000,735000,'VND','SUCCESS','FAKE-seed905','seed-payment-905','2027-12-31T00:00:00Z',NOW(),NOW(),NOW()),
#     ('7d1e2f3a-2222-4b6c-8d4e-000000000906','4b9c1d2e-1111-4a5b-9c3d-000000000906','00000000-0000-4000-8000-000000000301','MOMO_WALLET','MOMO',1000000,200,'finance-v1',20000,980000,'VND','PENDING',NULL,'seed-payment-906','2027-12-31T00:00:00Z',NULL,NOW(),NOW())
#   ON CONFLICT (id) DO NOTHING;
# Đặt lại để chạy lại từ đầu: UPDATE payment_transactions SET status = 'PENDING', provider_trans_id = NULL,
#   failure_reason = NULL, paid_at = NULL WHERE id IN ('...901','...902','...903','...904');
#
# Có thể tạo giao dịch mới qua gRPC CreatePaymentSession thay cho seed (cổng gRPC 9094, chưa có reflection):
#   grpcurl -plaintext -import-path libs/tickeasy-common/common-grpc/src/main/proto -proto payment/payment_session.proto \
#     -d '{"order_id":"4b9c1d2e-1111-4a5b-9c3d-000000000910","buyer_account_id":"00000000-0000-4000-8000-000000000301",
#          "method_code":"FAKE_WALLET","amount":1000000,"currency":"VND","expires_at":"2027-12-31T00:00:00Z",
#          "order_info":"Tickeasy order","idempotency_key":"order-910-attempt-1"}' \
#     localhost:9094 tickeasy.payment.v1.PaymentSession/CreatePaymentSession
#   -> status PENDING, provider FAKE_PROVIDER, pay_url http://localhost:3000/dev/fake-provider/pay/<id>?orderId=...&amount=...&expiresAt=... (trang thanh toán giả của Web App);
#      gateway_fee_amount = 20000 (200 bp), net_amount = 980000. Gửi lại cùng key -> cùng payment_transaction_id.
#   GetOrderPaymentStatus: -d '{"order_id":"4b9c1d2e-1111-4a5b-9c3d-000000000901"}' .../GetOrderPaymentStatus
@paymentUrl = http://localhost:8084
@successTxId = 7d1e2f3a-2222-4b6c-8d4e-000000000901
@failedTxId = 7d1e2f3a-2222-4b6c-8d4e-000000000902
@cancelledTxId = 7d1e2f3a-2222-4b6c-8d4e-000000000903
@forgedTxId = 7d1e2f3a-2222-4b6c-8d4e-000000000904
@alreadyPaidTxId = 7d1e2f3a-2222-4b6c-8d4e-000000000905
@momoTxId = 7d1e2f3a-2222-4b6c-8d4e-000000000906

### 1. Happy case: thanh toán thành công
# Mong đợi 200, code SUCCESS, data.outcome = APPLIED, data.transactionStatus = SUCCESS,
# data.eventType = PAYMENT_SUCCEEDED, data.eventId khác null.
#   SELECT status, provider_trans_id, paid_at FROM payment_transactions WHERE id = '{{successTxId}}';  -> SUCCESS, FAKE-..., có paid_at
#   SELECT signature_valid, processed FROM payment_webhooks WHERE transaction_id = '{{successTxId}}';  -> true, true
#   SELECT event_type, aggregate_id, status, payload FROM outbox_events ORDER BY created_at DESC LIMIT 1;
#     -> PAYMENT_SUCCEEDED, aggregate_id = order 4b9c...901, PUBLISHED sau vài giây,
#        payload có gatewayFeeRateBp 200, gatewayFeeAmount 20000, feeConfigVersion finance-v1, currency VND
POST {{paymentUrl}}/api/v1/internal/dev/fake-provider/payment-results
Content-Type: application/json

{
  "paymentTransactionId": "{{successTxId}}",
  "result": "SUCCESS"
}

### 2. Lặp lại ca 1 (callback trùng, NFR05)
# Gửi sau ca 1. Mong đợi 200, data.outcome = ALREADY_FINAL, data.transactionStatus = SUCCESS,
# data.eventType = null, data.eventId = null. Có thêm một dòng payment_webhooks (processed = true),
# outbox_events không thêm PAYMENT_SUCCEEDED thứ hai cho order này.
POST {{paymentUrl}}/api/v1/internal/dev/fake-provider/payment-results
Content-Type: application/json

{
  "paymentTransactionId": "{{successTxId}}",
  "result": "SUCCESS"
}

### 3. Callback thất bại đến sau khi đã SUCCESS
# Gửi sau ca 1. Mong đợi 200, data.outcome = ALREADY_FINAL, giao dịch vẫn SUCCESS, không có PAYMENT_FAILED.
POST {{paymentUrl}}/api/v1/internal/dev/fake-provider/payment-results
Content-Type: application/json

{
  "paymentTransactionId": "{{successTxId}}",
  "result": "FAILED",
  "failureReason": "Late failure after success"
}

### 4. Thanh toán thất bại có lý do
# Mong đợi 200, data.outcome = APPLIED, data.transactionStatus = FAILED, data.eventType = PAYMENT_FAILED.
#   SELECT status, failure_reason FROM payment_transactions WHERE id = '{{failedTxId}}';  -> FAILED, Insufficient balance
#   payload outbox: status FAILED, providerResultCode "99", failureReason "Insufficient balance", failedAt có giá trị
POST {{paymentUrl}}/api/v1/internal/dev/fake-provider/payment-results
Content-Type: application/json

{
  "paymentTransactionId": "{{failedTxId}}",
  "result": "FAILED",
  "failureReason": "Insufficient balance"
}

### 5. Người mua hủy, không gửi failureReason
# Mong đợi 200, data.outcome = APPLIED, data.transactionStatus = CANCELLED, data.eventType = PAYMENT_FAILED.
# failure_reason = "Buyer cancelled the transaction", providerResultCode "1006" (mã hủy của MoMo).
POST {{paymentUrl}}/api/v1/internal/dev/fake-provider/payment-results
Content-Type: application/json

{
  "paymentTransactionId": "{{cancelledTxId}}",
  "result": "CANCELLED"
}

### 6. Chữ ký giả mạo
# Mong đợi 400, code PAYMENT_CALLBACK_SIGNATURE_INVALID. Giao dịch {{forgedTxId}} vẫn PENDING, không có outbox mới;
# payment_webhooks vẫn lưu payload: signature_valid = false, processed = false, transaction_id = {{forgedTxId}}.
POST {{paymentUrl}}/api/v1/internal/dev/fake-provider/payment-results
Content-Type: application/json

{
  "paymentTransactionId": "{{forgedTxId}}",
  "result": "SUCCESS",
  "invalidSignature": true
}

### 7. Sau chữ ký giả, callback hợp lệ vẫn được xử lý
# Gửi sau ca 6. Mong đợi 200, data.outcome = APPLIED, data.transactionStatus = SUCCESS.
POST {{paymentUrl}}/api/v1/internal/dev/fake-provider/payment-results
Content-Type: application/json

{
  "paymentTransactionId": "{{forgedTxId}}",
  "result": "SUCCESS",
  "invalidSignature": false
}

### 8. Giao dịch đã SUCCESS từ trước (dữ liệu seed)
# Mong đợi 200, data.outcome = ALREADY_FINAL, data.transactionStatus = SUCCESS, không có event.
POST {{paymentUrl}}/api/v1/internal/dev/fake-provider/payment-results
Content-Type: application/json

{
  "paymentTransactionId": "{{alreadyPaidTxId}}",
  "result": "CANCELLED"
}

### 9. Giao dịch không tạo bằng provider giả (MOMO)
# Mong đợi 409, code PAYMENT_TRANSACTION_PROVIDER_MISMATCH. Không ghi payment_webhooks.
POST {{paymentUrl}}/api/v1/internal/dev/fake-provider/payment-results
Content-Type: application/json

{
  "paymentTransactionId": "{{momoTxId}}",
  "result": "SUCCESS"
}

### 10. Không tìm thấy giao dịch
# Mong đợi 404, code PAYMENT_TRANSACTION_NOT_FOUND.
POST {{paymentUrl}}/api/v1/internal/dev/fake-provider/payment-results
Content-Type: application/json

{
  "paymentTransactionId": "7d1e2f3a-2222-4b6c-8d4e-00000000ffff",
  "result": "SUCCESS"
}

### 11. Sai định dạng paymentTransactionId
# Mong đợi 400, code PAYMENT_TRANSACTION_ID_INVALID.
POST {{paymentUrl}}/api/v1/internal/dev/fake-provider/payment-results
Content-Type: application/json

{
  "paymentTransactionId": "tx-901",
  "result": "SUCCESS"
}

### 12. Thiếu paymentTransactionId
# Mong đợi 400, code PAYMENT_TRANSACTION_ID_INVALID.
POST {{paymentUrl}}/api/v1/internal/dev/fake-provider/payment-results
Content-Type: application/json

{
  "result": "SUCCESS"
}

### 13. Thiếu result
# Mong đợi 400, code PAYMENT_RESULT_REQUIRED.
POST {{paymentUrl}}/api/v1/internal/dev/fake-provider/payment-results
Content-Type: application/json

{
  "paymentTransactionId": "{{forgedTxId}}"
}

### 14. result không thuộc enum (EXPIRED chỉ do Payment tự đặt khi hết phiên)
# Mong đợi 400, code ERR_REQUEST_BODY_INVALID (JSON không đọc được thành enum).
POST {{paymentUrl}}/api/v1/internal/dev/fake-provider/payment-results
Content-Type: application/json

{
  "paymentTransactionId": "{{forgedTxId}}",
  "result": "EXPIRED"
}

### 15. failureReason vượt 255 ký tự (256 ký tự)
# Mong đợi 400, code PAYMENT_FAILURE_REASON_TOO_LONG.
POST {{paymentUrl}}/api/v1/internal/dev/fake-provider/payment-results
Content-Type: application/json

{
  "paymentTransactionId": "{{forgedTxId}}",
  "result": "FAILED",
  "failureReason": "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
}

### 16. Body không phải JSON hợp lệ
# Mong đợi 400, code ERR_REQUEST_BODY_INVALID.
POST {{paymentUrl}}/api/v1/internal/dev/fake-provider/payment-results
Content-Type: application/json

{ "paymentTransactionId": "{{forgedTxId}}",

# Giới hạn không kiểm được bằng request đơn lẻ:
# - Hai callback đồng thời cho cùng giao dịch: hàng payment_transactions bị khóa FOR UPDATE, chỉ một callback
#   chuyển trạng thái và ghi outbox; cần công cụ gửi song song để quan sát.
# - Biên failureReason đúng 255 ký tự: hợp lệ (200), chỉ khác ca 15 một ký tự.
# - Hết phiên (EXPIRED): không có endpoint; gọi gRPC GetOrderPaymentStatus cho order có giao dịch PENDING và
#   now >= expires_at + ân hạn (PAYMENT_SESSION_EXPIRY_GRACE, mặc định 3m) -> giao dịch thành EXPIRED, outbox có PAYMENT_FAILED status EXPIRED, trả status EXPIRED.
#   Trong khoảng ân hạn (expires_at <= now < expires_at + ân hạn) giao dịch vẫn PENDING, GetOrderPaymentStatus trả PENDING.
# - Lệch số tiền (AMOUNT_MISMATCH): provider giả luôn ký đúng số tiền giao dịch nên endpoint không tạo được ca này.
# - Profile khác dev/local: endpoint và FakePaymentProvider không tồn tại, mong đợi 404;
#   CreatePaymentSession với FAKE_WALLET trả FAILED_PRECONDITION (PAYMENT_PROVIDER_UNSUPPORTED).
