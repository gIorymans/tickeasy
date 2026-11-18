# Chuyển language mode sang HTTP để dùng Send Request nếu editor chưa nhận diện .md.
# Chỉ dùng dữ liệu dành riêng cho kiểm tra thủ công. Không tự gửi lên môi trường dùng chung.
# Token lấy qua Gateway; không tự đặt X-User-Id, X-User-Role hoặc X-Organization-Id. Chỉ cần đăng nhập, không phân quyền theo vai trò.
# Endpoint trả các phương thức đang bật (payment_methods.is_active = TRUE), sắp theo display_order tăng dần.
# Dữ liệu chuẩn bị (DB payment; Payment đã khởi động để chạy migration V002):
#   INSERT INTO payment_methods (code, provider, display_name, icon_url, display_order, is_active) VALUES
#     ('MOMO_WALLET', 'MOMO', 'Ví MoMo', 'https://cdn.tickeasy.test/icons/momo.png', 1, TRUE),
#     ('FAKE_WALLET', 'FAKE_PROVIDER', 'Fake wallet (dev)', NULL, 90, TRUE),
#     ('FAKE_WALLET_DISABLED', 'FAKE_PROVIDER', 'Fake wallet disabled (dev)', NULL, 91, FALSE)
#   ON CONFLICT (code) DO NOTHING;
@baseUrl = http://localhost:8080
@buyerEmail = user@tickeasy.test
@password = P@ssw0rd
@buyerToken = {{loginBuyer.response.body.data.accessToken}}

### Đăng nhập người mua
# @name loginBuyer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{buyerEmail}}",
  "password": "{{password}}"
}

### 1. Happy case: danh sách phương thức đang bật
# Mong đợi 200, header Cache-Control: no-store; data là mảng, mỗi phần tử
# { code, provider, displayName, iconUrl, displayOrder, isActive }, isActive luôn true.
# Với dữ liệu seed: [MOMO_WALLET (provider MOMO, displayOrder 1, iconUrl có giá trị), FAKE_WALLET (FAKE_PROVIDER, 90, iconUrl null)];
# FAKE_WALLET_DISABLED không xuất hiện. Không có phương thức nào bật thì data = [] (vẫn 200).
GET {{baseUrl}}/api/v1/payment-methods
Authorization: Bearer {{buyerToken}}

### 2. Bật/tắt phương thức có hiệu lực ngay
# Chạy UPDATE payment_methods SET is_active = FALSE WHERE code = 'FAKE_WALLET'; rồi gửi lại ca 1: FAKE_WALLET biến mất.
# Đặt lại: UPDATE payment_methods SET is_active = TRUE WHERE code = 'FAKE_WALLET';
GET {{baseUrl}}/api/v1/payment-methods
Authorization: Bearer {{buyerToken}}

### 3. Thiếu token
# Mong đợi 401 ERR_UNAUTHORIZED (Gateway).
GET {{baseUrl}}/api/v1/payment-methods

# Giới hạn: không kiểm được bằng request đơn lẻ việc gọi thẳng cổng Payment không có header người dùng do Gateway gắn
# (khi đó UserContextHolder.require() trả lỗi chưa xác thực).
