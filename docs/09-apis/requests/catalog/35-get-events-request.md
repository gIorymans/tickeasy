# Chuyển language mode của file sang HTTP để dùng Send Request nếu editor chưa tự nhận diện.
# API công khai: Guest gọi được qua Gateway, không cần đăng nhập, không gửi X-User-* hay X-Organization-Id.
# Dữ liệu mẫu: chạy services/catalog/src/main/resources/db/fixtures/public-events.js trên database catalog
# (mongosh "$CATALOG_MONGO_URI" --file ...). Chỉ sự kiện PUBLISHED vào Elasticsearch, sau lượt đồng bộ
# kế tiếp (khoảng 30 giây, lần đầu cần Catalog chạy với CATALOG_SEARCH_INDEX_NAME=catalog-events-v2).
# Fixture sau khi đồng bộ có 4 sự kiện sắp diễn ra: 101 Đêm nhạc Trịnh Công Sơn (HCM, âm nhạc, nổi bật, từ 350.000,
# 2 suất), 102 Giải chạy đêm Hà Nội (HN, thể thao, tạm dừng bán), 103 Concert rock mùa thu (HCM, âm nhạc, 650.000),
# 110 Đêm acoustic Đà Lạt (DL, từ 0). Sự kiện 104 chỉ có suất đã qua nên chỉ hiện khi upcoming=false.
# Mặc định upcoming=true, sắp theo suất gần nhất; có q thì sắp theo độ liên quan. Phân trang tính từ 0.
# Danh sách được cache Redis 30 giây theo bộ tham số đã chuẩn hóa: gọi lặp lại cùng URL trong 30 giây
# trả kết quả từ cache. Chống stampede và Redis lỗi không xác nhận được bằng request đơn lẻ.
@baseUrl = http://localhost:8080
@fixtureCategory = fixture-am-nhac
@longKeyword = aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa

### Danh sách mặc định
# Mong đợi 200: data là các sự kiện PUBLISHED còn suất sắp diễn ra, sắp theo suất gần nhất tăng dần;
# mỗi phần tử có id, slug, name, category, venue.city, bannerUrl, status=PUBLISHED, salePaused, featured,
# minPrice, maxPrice, currency=VND, nextSessionStartsAt, upcomingSessionCount; data có content, page=0, size=20, totalElements, totalPages.
# Không có sự kiện DRAFT, APPROVED, CANCELLED, COMPLETED hoặc đã xóa mềm.
GET {{baseUrl}}/api/v1/events
Accept: application/json

### Phân trang trang đầu
# Mong đợi 200: 2 phần tử đầu trong data.content, data.page=0, data.size=2.
GET {{baseUrl}}/api/v1/events?page=0&size=2
Accept: application/json

### Phân trang trang kế
# Mong đợi 200: các phần tử tiếp theo, data.page=1; không trùng phần tử với trang trước vì có khóa sắp xếp phụ.
GET {{baseUrl}}/api/v1/events?page=1&size=2
Accept: application/json

### Trang vượt quá dữ liệu
# Mong đợi 200: data.content=[], data.totalElements giữ nguyên tổng số kết quả.
GET {{baseUrl}}/api/v1/events?page=50&size=20
Accept: application/json

### Biên size tối đa
# Mong đợi 200 với size=50.
GET {{baseUrl}}/api/v1/events?size=50
Accept: application/json

### Từ khóa có dấu
# Mong đợi 200: có sự kiện 101 (khớp tên tiếng Việt), không có sự kiện không liên quan.
GET {{baseUrl}}/api/v1/events?q=Tr%E1%BB%8Bnh%20C%C3%B4ng%20S%C6%A1n
Accept: application/json

### Từ khóa không dấu và khác hoa thường
# Mong đợi 200: cùng kết quả với từ khóa có dấu (bộ phân tích bỏ dấu và không phân biệt hoa thường).
GET {{baseUrl}}/api/v1/events?q=TRINH%20cong%20son
Accept: application/json

### Từ khóa chữ đ
# Mong đợi 200: "dem" khớp "Đêm nhạc Trịnh Công Sơn" (101), "Giải chạy đêm Hà Nội" (102) và "Đêm acoustic Đà Lạt" (110).
GET {{baseUrl}}/api/v1/events?q=dem
Accept: application/json

### Từ khóa tiếng Anh
# Mong đợi 200: có sự kiện 103 (tên Autumn rock concert).
GET {{baseUrl}}/api/v1/events?q=autumn%20rock
Accept: application/json

### Từ khóa khớp tên địa điểm
# Mong đợi 200: "Quân khu 7" khớp địa điểm của sự kiện 103.
GET {{baseUrl}}/api/v1/events?q=Qu%C3%A2n%20khu%207
Accept: application/json

### Từ khóa chuẩn hóa khoảng trắng
# Mong đợi 200: khoảng trắng thừa được gộp, cùng kết quả như "trinh cong son".
GET {{baseUrl}}/api/v1/events?q=%20%20trinh%20%20%20cong%20%20son%20%20
Accept: application/json

### Từ khóa rỗng
# Mong đợi 200: bỏ qua từ khóa, trả danh sách mặc định.
GET {{baseUrl}}/api/v1/events?q=%20%20
Accept: application/json

### Từ khóa không có kết quả
# Mong đợi 200: data.content=[], data.totalElements=0 (không phải 404).
GET {{baseUrl}}/api/v1/events?q=khongtontaisukienxyz
Accept: application/json

### Ký tự đặc biệt trong từ khóa
# Mong đợi 200 và không lỗi: từ khóa chỉ được dùng làm văn bản, không phải cú pháp truy vấn.
GET {{baseUrl}}/api/v1/events?q=%22trinh%22%20OR%20*%20%2B-()%5B%5D
Accept: application/json

### Lọc theo thành phố
# Mong đợi 200: chỉ sự kiện có venue.city.code=HCM (101, 103).
GET {{baseUrl}}/api/v1/events?city=HCM
Accept: application/json

### Lọc theo thành phố không phân biệt hoa thường
# Mong đợi 200: cùng kết quả như city=HCM.
GET {{baseUrl}}/api/v1/events?city=hcm
Accept: application/json

### Lọc theo thành phố không có sự kiện
# Mong đợi 200: data.content=[].
GET {{baseUrl}}/api/v1/events?city=CT
Accept: application/json

### Lọc theo danh mục
# Mong đợi 200: chỉ sự kiện thuộc danh mục slug fixture-am-nhac (101, 103, 110), không có 102.
GET {{baseUrl}}/api/v1/events?category={{fixtureCategory}}
Accept: application/json

### Lọc theo danh mục không tồn tại
# Mong đợi 200: data.content=[] (slug hợp lệ nhưng không có sự kiện).
GET {{baseUrl}}/api/v1/events?category=khong-ton-tai
Accept: application/json

### Chỉ sự kiện nổi bật
# Mong đợi 200: chỉ sự kiện featured=true (101).
GET {{baseUrl}}/api/v1/events?featured=true
Accept: application/json

### Loại sự kiện nổi bật
# Mong đợi 200: chỉ sự kiện featured=false (102, 103, 110), không có 101.
GET {{baseUrl}}/api/v1/events?featured=false
Accept: application/json

### Gồm cả sự kiện đã qua suất diễn
# Mong đợi 200: upcoming=false thêm sự kiện 104 (chỉ có suất đã qua); nextSessionStartsAt=null, upcomingSessionCount=0.
GET {{baseUrl}}/api/v1/events?upcoming=false
Accept: application/json

### Khoảng ngày diễn
# Mong đợi 200: sự kiện có ít nhất một suất từ 19 đến 22 ngày tới (101, suất 20 và 21 ngày tới).
GET {{baseUrl}}/api/v1/events?startsFrom={{$datetime iso8601 19 d}}&startsTo={{$datetime iso8601 22 d}}
Accept: application/json

### Chỉ cận dưới ngày diễn
# Mong đợi 200: sự kiện có suất từ 25 ngày tới trở đi (103).
GET {{baseUrl}}/api/v1/events?startsFrom={{$datetime iso8601 25 d}}
Accept: application/json

### Chỉ cận trên ngày diễn
# Mong đợi 200: sự kiện có suất sắp diễn ra trước 11 ngày tới (102).
GET {{baseUrl}}/api/v1/events?startsTo={{$datetime iso8601 11 d}}
Accept: application/json

### Khoảng giá khởi điểm
# Mong đợi 200: sự kiện có minPrice trong [100000, 400000] (101 với 350000).
GET {{baseUrl}}/api/v1/events?priceMin=100000&priceMax=400000
Accept: application/json

### Giá khởi điểm bằng 0
# Mong đợi 200: sự kiện miễn phí từ 0 đồng (110).
GET {{baseUrl}}/api/v1/events?priceMin=0&priceMax=0
Accept: application/json

### Sắp theo giá tăng dần
# Mong đợi 200: minPrice tăng dần (110 trước 102, 101, 103).
GET {{baseUrl}}/api/v1/events?sort=minPrice
Accept: application/json

### Sắp theo giá giảm dần
# Mong đợi 200: minPrice giảm dần (103 trước 101, 102, 110).
GET {{baseUrl}}/api/v1/events?sort=-minPrice
Accept: application/json

### Sắp theo suất gần nhất giảm dần
# Mong đợi 200: nextSessionStartsAt giảm dần (103 trước 101, 110, 102).
GET {{baseUrl}}/api/v1/events?sort=-nextSessionStartsAt
Accept: application/json

### Sắp theo độ liên quan
# Mong đợi 200: có từ khóa nên sắp theo độ liên quan; chỉ sự kiện 101 khớp "nhạc".
GET {{baseUrl}}/api/v1/events?q=nhac&sort=relevance
Accept: application/json

### Độ liên quan khi không có từ khóa
# Mong đợi 200: không có từ khóa nên dùng thứ tự mặc định theo suất gần nhất.
GET {{baseUrl}}/api/v1/events?sort=relevance
Accept: application/json

### Kết hợp nhiều bộ lọc
# Mong đợi 200: HCM, danh mục âm nhạc, giá tối đa 400000, theo giá tăng dần (101).
GET {{baseUrl}}/api/v1/events?q=nhac&city=HCM&category={{fixtureCategory}}&priceMax=400000&sort=minPrice&page=0&size=10
Accept: application/json

### Lặp lại cùng truy vấn
# Gửi liền hai lần: lần đầu nạp cache Redis, lần hai trả từ cache (nội dung giống hệt trong 30 giây).
# Xác nhận hit/miss qua chỉ số catalog.read.cache (cache=event_list); request đơn lẻ không chứng minh được.
GET {{baseUrl}}/api/v1/events?city=HCM&size=5
Accept: application/json

### Trang âm
# Mong đợi 400 ERR_PAGE_INDEX.
GET {{baseUrl}}/api/v1/events?page=-1
Accept: application/json

### Trang quá sâu
# Mong đợi 400 ERR_PAGE_INDEX: (page+1)*size vượt 10000.
GET {{baseUrl}}/api/v1/events?page=500&size=20
Accept: application/json

### Biên trang sâu hợp lệ
# Mong đợi 200: (page+1)*size=10000, data.content=[] nếu ít dữ liệu.
GET {{baseUrl}}/api/v1/events?page=199&size=50
Accept: application/json

### Kích thước trang bằng 0
# Mong đợi 400 ERR_PAGE_SIZE.
GET {{baseUrl}}/api/v1/events?size=0
Accept: application/json

### Kích thước trang vượt giới hạn
# Mong đợi 400 ERR_PAGE_SIZE (tối đa 50).
GET {{baseUrl}}/api/v1/events?size=51
Accept: application/json

### Sai kiểu trang
# Mong đợi 400 ERR_REQUEST_PARAMETER_TYPE_INVALID.
GET {{baseUrl}}/api/v1/events?page=abc
Accept: application/json

### Sai kiểu kích thước trang
# Mong đợi 400 ERR_REQUEST_PARAMETER_TYPE_INVALID.
GET {{baseUrl}}/api/v1/events?size=abc
Accept: application/json

### Từ khóa quá dài
# Mong đợi 400 CATALOG_EVENT_SEARCH_KEYWORD_INVALID (101 ký tự, tối đa 100).
GET {{baseUrl}}/api/v1/events?q={{longKeyword}}a
Accept: application/json

### Từ khóa chứa ký tự điều khiển
# Mong đợi 400 CATALOG_EVENT_SEARCH_KEYWORD_INVALID.
GET {{baseUrl}}/api/v1/events?q=abc%01def
Accept: application/json

### Mã thành phố sai định dạng
# Mong đợi 400 CATALOG_EVENT_SEARCH_FILTER_INVALID.
GET {{baseUrl}}/api/v1/events?city=HC%24M
Accept: application/json

### Slug danh mục sai định dạng
# Mong đợi 400 CATALOG_EVENT_SEARCH_FILTER_INVALID.
GET {{baseUrl}}/api/v1/events?category=am%20nhac
Accept: application/json

### Giá trị featured không hợp lệ
# Mong đợi 400 CATALOG_EVENT_SEARCH_FILTER_INVALID.
GET {{baseUrl}}/api/v1/events?featured=maybe
Accept: application/json

### Giá trị upcoming không hợp lệ
# Mong đợi 400 CATALOG_EVENT_SEARCH_FILTER_INVALID.
GET {{baseUrl}}/api/v1/events?upcoming=yes
Accept: application/json

### Ngày bắt đầu sai định dạng
# Mong đợi 400 CATALOG_EVENT_SEARCH_FILTER_INVALID.
GET {{baseUrl}}/api/v1/events?startsFrom=2026-13-45
Accept: application/json

### Ngày chỉ có phần ngày, thiếu giờ và múi giờ
# Mong đợi 400 CATALOG_EVENT_SEARCH_FILTER_INVALID (cần ISO-8601 có múi giờ, ví dụ 2026-11-01T00:00:00Z).
GET {{baseUrl}}/api/v1/events?startsFrom=2026-11-01
Accept: application/json

### Khoảng ngày đảo ngược
# Mong đợi 400 CATALOG_EVENT_SEARCH_FILTER_INVALID (startsFrom sau startsTo).
GET {{baseUrl}}/api/v1/events?startsFrom=2026-12-01T00:00:00Z&startsTo=2026-11-01T00:00:00Z
Accept: application/json

### Ngày ngoài phạm vi hỗ trợ
# Mong đợi 400 CATALOG_EVENT_SEARCH_FILTER_INVALID (trước 1970 hoặc sau 2200).
GET {{baseUrl}}/api/v1/events?startsTo=2999-01-01T00:00:00Z
Accept: application/json

### Giá âm
# Mong đợi 400 CATALOG_EVENT_SEARCH_FILTER_INVALID.
GET {{baseUrl}}/api/v1/events?priceMin=-1
Accept: application/json

### Giá không phải số nguyên
# Mong đợi 400 CATALOG_EVENT_SEARCH_FILTER_INVALID.
GET {{baseUrl}}/api/v1/events?priceMax=12.5
Accept: application/json

### Khoảng giá đảo ngược
# Mong đợi 400 CATALOG_EVENT_SEARCH_FILTER_INVALID (priceMin lớn hơn priceMax).
GET {{baseUrl}}/api/v1/events?priceMin=500000&priceMax=100000
Accept: application/json

### Sắp xếp không hỗ trợ
# Mong đợi 400 CATALOG_EVENT_SEARCH_SORT_INVALID.
GET {{baseUrl}}/api/v1/events?sort=name
Accept: application/json

### Độ liên quan giảm dần
# Mong đợi 400 CATALOG_EVENT_SEARCH_SORT_INVALID (relevance không có chiều giảm).
GET {{baseUrl}}/api/v1/events?q=nhac&sort=-relevance
Accept: application/json

### Token sai bị bỏ qua
# API công khai: Gateway không kiểm tra token ở đường dẫn này. Mong đợi 200 như danh sách mặc định.
GET {{baseUrl}}/api/v1/events
Accept: application/json
Authorization: Bearer token-sai-co-y
