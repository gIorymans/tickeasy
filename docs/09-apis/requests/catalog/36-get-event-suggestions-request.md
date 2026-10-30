# Chuyển language mode của file sang HTTP để dùng Send Request nếu editor chưa tự nhận diện.
# API công khai: Guest gọi được qua Gateway, không cần đăng nhập, không gửi X-User-* hay X-Organization-Id.
# Dữ liệu mẫu và điều kiện đồng bộ Elasticsearch giống file 35-get-events-request.md
# (fixture services/catalog/src/main/resources/db/fixtures/public-events.js, đồng bộ khoảng 30 giây).
# Gợi ý chỉ lấy từ Elasticsearch, không qua Redis; chỉ gồm sự kiện PUBLISHED còn suất sắp diễn ra.
# Từ khóa gõ dở được khớp theo tiền tố ở từ cuối, không phân biệt hoa thường và dấu tiếng Việt.
# Đáp ứng tải cao và độ trễ p95 không xác nhận được bằng request đơn lẻ (xem mục kiểm thử tải của sprint).
@baseUrl = http://localhost:8080
@longKeyword = aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa

### Gợi ý theo tiền tố từ cuối
# Mong đợi 200: data gồm id, slug, name.vi, name.en; có sự kiện 101 "Đêm nhạc Trịnh Công Sơn" ("co" là tiền tố của "Công").
GET {{baseUrl}}/api/v1/events/suggestions?q=trinh%20co
Accept: application/json

### Gợi ý có dấu
# Mong đợi 200: cùng kết quả như không dấu.
GET {{baseUrl}}/api/v1/events/suggestions?q=Tr%E1%BB%8Bnh%20C%C3%B4
Accept: application/json

### Gợi ý theo tên tiếng Anh
# Mong đợi 200: "autumn r" khớp "Autumn rock concert" (103).
GET {{baseUrl}}/api/v1/events/suggestions?q=autumn%20r
Accept: application/json

### Gợi ý chỉ một từ
# Mong đợi 200: "dem" là tiền tố của từ "đêm" nên khớp 101, 102 và 110.
GET {{baseUrl}}/api/v1/events/suggestions?q=dem
Accept: application/json

### Giới hạn số gợi ý nhỏ nhất
# Mong đợi 200: đúng 1 phần tử khi có từ 1 kết quả trở lên.
GET {{baseUrl}}/api/v1/events/suggestions?q=dem&limit=1
Accept: application/json

### Giới hạn số gợi ý lớn nhất
# Mong đợi 200: tối đa 10 phần tử.
GET {{baseUrl}}/api/v1/events/suggestions?q=dem&limit=10
Accept: application/json

### Khoảng trắng thừa
# Mong đợi 200: khoảng trắng được gộp, cùng kết quả như "trinh co".
GET {{baseUrl}}/api/v1/events/suggestions?q=%20%20trinh%20%20%20co%20%20
Accept: application/json

### Không có gợi ý
# Mong đợi 200: data=[] (không phải 404).
GET {{baseUrl}}/api/v1/events/suggestions?q=khongtontaixyz
Accept: application/json

### Sự kiện đã qua suất diễn không được gợi ý
# Mong đợi 200: data=[] vì sự kiện 104 "Hội thảo chuyển đổi số miền Trung" chỉ có suất đã qua.
GET {{baseUrl}}/api/v1/events/suggestions?q=hoi%20thao
Accept: application/json

### Sự kiện chưa công khai không được gợi ý
# Mong đợi 200: data=[] vì sự kiện nháp, đã duyệt chưa mở bán, đã hủy, đã xóa không nằm trong chỉ mục.
GET {{baseUrl}}/api/v1/events/suggestions?q=su%20kien%20mau
Accept: application/json

### Ký tự đặc biệt
# Mong đợi 200 và không lỗi: từ khóa chỉ được dùng làm văn bản.
GET {{baseUrl}}/api/v1/events/suggestions?q=%22trinh%22%20OR%20*%20%2B-()%5B%5D
Accept: application/json

### Thiếu từ khóa
# Mong đợi 400 CATALOG_EVENT_SEARCH_KEYWORD_INVALID.
GET {{baseUrl}}/api/v1/events/suggestions
Accept: application/json

### Từ khóa rỗng
# Mong đợi 400 CATALOG_EVENT_SEARCH_KEYWORD_INVALID.
GET {{baseUrl}}/api/v1/events/suggestions?q=%20%20
Accept: application/json

### Từ khóa quá ngắn
# Mong đợi 400 CATALOG_EVENT_SEARCH_KEYWORD_INVALID (tối thiểu 2 ký tự).
GET {{baseUrl}}/api/v1/events/suggestions?q=a
Accept: application/json

### Từ khóa đủ độ dài tối thiểu
# Mong đợi 200 với đúng 2 ký tự.
GET {{baseUrl}}/api/v1/events/suggestions?q=de
Accept: application/json

### Từ khóa quá dài
# Mong đợi 400 CATALOG_EVENT_SEARCH_KEYWORD_INVALID (101 ký tự, tối đa 100).
GET {{baseUrl}}/api/v1/events/suggestions?q={{longKeyword}}a
Accept: application/json

### Từ khóa chứa ký tự điều khiển
# Mong đợi 400 CATALOG_EVENT_SEARCH_KEYWORD_INVALID.
GET {{baseUrl}}/api/v1/events/suggestions?q=abc%01def
Accept: application/json

### Limit bằng 0
# Mong đợi 400 CATALOG_EVENT_SEARCH_FILTER_INVALID.
GET {{baseUrl}}/api/v1/events/suggestions?q=dem&limit=0
Accept: application/json

### Limit vượt giới hạn
# Mong đợi 400 CATALOG_EVENT_SEARCH_FILTER_INVALID (tối đa 10).
GET {{baseUrl}}/api/v1/events/suggestions?q=dem&limit=11
Accept: application/json

### Limit sai kiểu
# Mong đợi 400 ERR_REQUEST_PARAMETER_TYPE_INVALID.
GET {{baseUrl}}/api/v1/events/suggestions?q=dem&limit=abc
Accept: application/json
