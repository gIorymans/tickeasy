# Chuyển language mode của file sang HTTP để dùng Send Request nếu editor chưa tự nhận diện.
@baseUrl = http://localhost:8080

### Lấy danh sách danh mục đang hoạt động
# API công khai: Guest xem được, không cần access token.
# Điều kiện: Gateway phải cho /api/v1/categories đi qua không cần JWT (danh sách đường dẫn công khai trong JwtAuthenticationFilter).
# Mong đợi: 200 SUCCESS, data là mảng danh mục sắp theo displayOrder tăng dần.
GET {{baseUrl}}/api/v1/categories
Accept: application/json
