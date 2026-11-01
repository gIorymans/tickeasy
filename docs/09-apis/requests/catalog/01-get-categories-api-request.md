# Chuyển language mode của file sang HTTP để dùng Send Request nếu editor chưa tự nhận diện.
# Dữ liệu mẫu trên tickeasy-dev và hướng dẫn chuẩn bị nằm trong README.md cùng thư mục.
@baseUrl = http://localhost:8080

### Lấy danh sách danh mục đang hoạt động
# API công khai: Guest xem được, không cần access token.
# Mong đợi: 200 SUCCESS, data sắp theo displayOrder tăng dần; chưa có dữ liệu trả [].
GET {{baseUrl}}/api/v1/categories
Accept: application/json
