# Chuyển language mode sang HTTP để dùng Send Request.
# API công khai: Guest gọi được qua Gateway, không cần đăng nhập.
# Trả các thành phố có sự kiện PUBLISHED còn suất sắp diễn ra (đọc từ Elasticsearch), sắp theo mã thành phố. Dùng cho bộ chọn thành phố ở trang chủ và tìm kiếm.
@baseUrl = http://localhost:8080

### 200: data là mảng { code, name: { vi, en } }; mảng rỗng khi chưa có sự kiện nào được đồng bộ
GET {{baseUrl}}/api/v1/cities

# 503 CATALOG_EVENT_SEARCH_UNAVAILABLE khi Elasticsearch lỗi; không tái hiện được bằng request đơn lẻ.
