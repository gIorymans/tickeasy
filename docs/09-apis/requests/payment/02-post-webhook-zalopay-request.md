# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Callback thanh toán của ZaloPay (OpenAPI v2), public qua Gateway, không cần token.
# Chỉ có khi Payment bật ZALOPAY_ENABLED=true (khóa sandbox công khai app 2554 của github.com/zalopay-samples/test-apps,
# đặt trong .env gốc, không commit).
# Body: {"data": "<chuỗi JSON>", "mac": HMAC-SHA256(key2, data), "type": 1}. ZaloPay chỉ gọi callback khi thanh toán
# thành công; luôn trả HTTP 200, kết quả nằm trong return_code: 1 đã nhận (kể cả gửi lại khi giao dịch đã SUCCESS),
# 2 đã xử lý với kết quả khác SUCCESS, -1 từ chối (không retry),
# 0 lỗi tạm thời (ZaloPay gọi lại tối đa 3 lần).
# app_trans_id = yyMMdd (giờ Việt Nam) + "_" + id payment_transactions bỏ dấu gạch, nên map ngược được không cần cột riêng.
# Luồng sau khi chữ ký hợp lệ giống fake provider: ghi payment_webhooks, chỉ chuyển từ PENDING, outbox PAYMENT_SUCCEEDED.
# Không có callback (chạy local không có URL public) vẫn chốt được: ZaloPayReconcileWorker gọi API query mỗi 10 giây.
#
# Chuẩn bị dữ liệu (DB payment, migration V003 đã chạy):
#   INSERT INTO payment_transactions (id, order_id, buyer_account_id, method_code, provider, amount,
#     gateway_fee_rate_bp, fee_config_version, gateway_fee_amount, net_amount, currency, status,
#     idempotency_key, expires_at, created_at, updated_at) VALUES
#     ('7d1e2f3a-2222-4b6c-8d4e-000000000907','4b9c1d2e-1111-4a5b-9c3d-000000000907','00000000-0000-4000-8000-000000000301','ZALOPAY','ZALOPAY',300000,200,'finance-v1',6000,294000,'VND','PENDING','seed-payment-907','2027-12-31T00:00:00Z',NOW(),NOW()),
#     ('7d1e2f3a-2222-4b6c-8d4e-000000000908','4b9c1d2e-1111-4a5b-9c3d-000000000908','00000000-0000-4000-8000-000000000301','ZALOPAY','ZALOPAY',300000,200,'finance-v1',6000,294000,'VND','PENDING','seed-payment-908','2027-12-31T00:00:00Z',NOW(),NOW())
#   ON CONFLICT (id) DO NOTHING;
# Lưu ý: worker đối soát sẽ hỏi ZaloPay về hai giao dịch seed; ZaloPay không biết chúng nên chúng giữ PENDING.
# Tự ký data khác: printf '%s' '<data>' | openssl dgst -sha256 -hmac "$ZALOPAY_KEY2"
@gatewayUrl = http://localhost:8080

### 1. Happy case: callback hợp lệ cho giao dịch 907
# Mong đợi 200, {"return_code":1,"return_message":"success"}.
#   SELECT status, provider_trans_id, paid_at FROM payment_transactions WHERE id = '7d1e2f3a-2222-4b6c-8d4e-000000000907';
#     -> SUCCESS, 261122000000907, có paid_at
#   SELECT provider, signature_valid, processed FROM payment_webhooks ORDER BY received_at DESC LIMIT 1; -> ZALOPAY, true, true
#   outbox_events có PAYMENT_SUCCEEDED cho order 4b9c...907
POST {{gatewayUrl}}/api/v1/payments/webhook/zalopay
Content-Type: application/json

{
  "data": "{\"app_id\":2554,\"app_trans_id\":\"261122_7d1e2f3a22224b6c8d4e000000000907\",\"app_time\":1795345000000,\"app_user\":\"tickeasy\",\"amount\":300000,\"embed_data\":\"{}\",\"item\":\"[]\",\"zp_trans_id\":261122000000907,\"server_time\":1795345060000,\"channel\":36,\"merchant_user_id\":\"\",\"user_fee_amount\":0,\"discount_amount\":0}",
  "mac": "9297d7811ae6591c93d75c6a062749720aa227b4427f5ef02d6e3a56b038da7c",
  "type": 1
}

### 2. Gửi lại ca 1 (callback trùng, NFR05)
# Mong đợi 200, return_code 1 (giao dịch đã SUCCESS vẫn trả 1: ZaloPay coi mã khác 1 là chưa xác nhận và không
# chuyển người mua về Tickeasy). payment_webhooks thêm dòng processed = true, không có PAYMENT_SUCCEEDED thứ hai.
POST {{gatewayUrl}}/api/v1/payments/webhook/zalopay
Content-Type: application/json

{
  "data": "{\"app_id\":2554,\"app_trans_id\":\"261122_7d1e2f3a22224b6c8d4e000000000907\",\"app_time\":1795345000000,\"app_user\":\"tickeasy\",\"amount\":300000,\"embed_data\":\"{}\",\"item\":\"[]\",\"zp_trans_id\":261122000000907,\"server_time\":1795345060000,\"channel\":36,\"merchant_user_id\":\"\",\"user_fee_amount\":0,\"discount_amount\":0}",
  "mac": "9297d7811ae6591c93d75c6a062749720aa227b4427f5ef02d6e3a56b038da7c",
  "type": 1
}

### 3. Chữ ký sai
# Mong đợi 200, return_code -1 "mac not equal". Giao dịch 908 vẫn PENDING; payment_webhooks lưu signature_valid = false.
POST {{gatewayUrl}}/api/v1/payments/webhook/zalopay
Content-Type: application/json

{
  "data": "{\"app_id\":2554,\"app_trans_id\":\"261122_7d1e2f3a22224b6c8d4e000000000908\",\"app_time\":1795345000000,\"app_user\":\"tickeasy\",\"amount\":300000,\"embed_data\":\"{}\",\"item\":\"[]\",\"zp_trans_id\":261122000000908,\"server_time\":1795345060000,\"channel\":36,\"merchant_user_id\":\"\",\"user_fee_amount\":0,\"discount_amount\":0}",
  "mac": "forged",
  "type": 1
}

### 4. Lệch số tiền (ký đúng, amount 999 khác 300000)
# Mong đợi 200, return_code -1 "amount mismatch". Giao dịch 908 vẫn PENDING, không có outbox.
POST {{gatewayUrl}}/api/v1/payments/webhook/zalopay
Content-Type: application/json

{
  "data": "{\"app_id\":2554,\"app_trans_id\":\"261122_7d1e2f3a22224b6c8d4e000000000908\",\"app_time\":1795345000000,\"app_user\":\"tickeasy\",\"amount\":999,\"embed_data\":\"{}\",\"item\":\"[]\",\"zp_trans_id\":261122000000908,\"server_time\":1795345060000,\"channel\":36,\"merchant_user_id\":\"\",\"user_fee_amount\":0,\"discount_amount\":0}",
  "mac": "c94571c95626bc060cdc976b3b3dfc8b2841bb748852ef3044be6c27773acd95",
  "type": 1
}

### 5. Không có giao dịch tương ứng (ký đúng, app_trans_id lạ)
# Mong đợi 200, return_code -1 "transaction not found"; payment_webhooks lưu dòng không có transaction_id.
POST {{gatewayUrl}}/api/v1/payments/webhook/zalopay
Content-Type: application/json

{
  "data": "{\"app_id\":2554,\"app_trans_id\":\"261122_000000000000000000000000000000ff\",\"app_time\":1795345000000,\"app_user\":\"tickeasy\",\"amount\":1000,\"embed_data\":\"{}\",\"item\":\"[]\",\"zp_trans_id\":261122000000999,\"server_time\":1795345060000,\"channel\":36,\"merchant_user_id\":\"\",\"user_fee_amount\":0,\"discount_amount\":0}",
  "mac": "541039da49d454580556c24dcf896d587a30ca96fdcca1fe490f5d299f602207",
  "type": 1
}

### 6. Thiếu data/mac
# Mong đợi 200, return_code -1 "mac not equal".
POST {{gatewayUrl}}/api/v1/payments/webhook/zalopay
Content-Type: application/json

{
  "type": 1
}

# Giới hạn không kiểm được bằng request đơn lẻ:
# - Callback thật từ ZaloPay cần URL public trỏ vào Gateway (ZALOPAY_CALLBACK_URL, ví dụ Tailscale Funnel chỉ mở
#   đúng đường dẫn này). ZaloPay chỉ chuyển người mua về /orders/{orderId}/payment-result sau khi callback trả
#   return_code 1. Không có URL public thì trang ZaloPay chờ callback mặc định của app dùng chung hết hạn (hơn 1 phút);
#   worker đối soát vẫn chốt giao dịch trong khoảng 10 đến 25 giây.
# - Thanh toán thất bại: ZaloPay không gọi callback; worker query nhận return_code 2 và chuyển giao dịch sang FAILED.
# - Thẻ test sandbox: Visa 4111111111111111, hạn tương lai bất kỳ (ví dụ 12/30), CVV 123 chạy được (2026-11-22);
#   thẻ ATM SBI 9704540000000062 gặp lỗi hệ thống phía sandbox ZaloPay.
