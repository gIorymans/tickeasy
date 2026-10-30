# Chuyển language mode của file sang HTTP để dùng Send Request nếu editor chưa tự nhận diện.
# API công khai: Guest gọi được qua Gateway, không cần đăng nhập, không gửi X-User-* hay X-Organization-Id.
# Dữ liệu mẫu: chạy services/catalog/src/main/resources/db/fixtures/public-events.js trên database catalog.
# Chi tiết đọc thẳng từ MongoDB (không qua Elasticsearch) nên dùng được ngay sau khi chạy fixture.
# Hiển thị công khai: PUBLISHED, COMPLETED, CANCELLED chưa xóa mềm. Mọi trạng thái khác và sự kiện đã xóa
# mềm trả 404 giống slug không tồn tại, không lộ việc sự kiện có tồn tại.
# Lần đọc đầu nạp cache Redis khoảng 5 phút; slug không công khai được nhớ 30 giây. Sửa sự kiện qua API
# của tổ chức sẽ xóa cache. Việc đọc lần hai từ Redis, xóa cache khi sửa, chống stampede và Redis lỗi
# không xác nhận được bằng request đơn lẻ: kiểm tra qua chỉ số catalog.read.cache (cache=event_detail).
# Fixture: 101 đã công khai đầy đủ, 102 tạm dừng bán, 108 đã hủy, 109 đã kết thúc, 105 nháp,
# 106 đã duyệt chưa mở bán, 107 đã xóa mềm.
@baseUrl = http://localhost:8080
@slug = public-dem-nhac-trinh-cong-son
@pausedSlug = public-giai-chay-dem-ha-noi
@cancelledSlug = public-su-kien-da-huy
@completedSlug = public-su-kien-da-ket-thuc
@draftSlug = public-su-kien-ban-nhap
@approvedSlug = public-su-kien-da-duyet-chua-mo-ban
@deletedSlug = public-su-kien-da-xoa
@missingSlug = public-su-kien-khong-ton-tai
@longSlug = aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa

### Chi tiết sự kiện đang bán
# Mong đợi 200: data gồm id, slug, name, category, venue (name, city, address, location), description,
# bannerUrl, saleStartAt, saleEndAt, status=PUBLISHED, salePaused=false, featured=true, minPrice, maxPrice,
# currency=VND, rules, refundPolicy (TIERED có tiers), faqs, ticketTypes (zones có name/color/type,
# priceTiers, groupDiscount), sessions (sắp theo giờ bắt đầu), salesPolicy, cancellation=null, updatedAt.
# Không có orgId, feeRateBp, approval, totalQuantity, checkinOpensAt, createdBy.
GET {{baseUrl}}/api/v1/events/{{slug}}
Accept: application/json

### Đọc lặp lại cùng slug
# Gửi liền hai lần: lần đầu nạp cache, lần hai đọc từ Redis; nội dung giống hệt, updatedAt không đổi.
GET {{baseUrl}}/api/v1/events/{{slug}}
Accept: application/json

### Sự kiện tạm dừng bán
# Mong đợi 200: salePaused=true, status vẫn PUBLISHED.
GET {{baseUrl}}/api/v1/events/{{pausedSlug}}
Accept: application/json

### Sự kiện đã hủy
# Mong đợi 200: status=CANCELLED, cancellation gồm cancelledAt và announcementText, không có lý do nội bộ.
GET {{baseUrl}}/api/v1/events/{{cancelledSlug}}
Accept: application/json

### Sự kiện đã kết thúc
# Mong đợi 200: status=COMPLETED.
GET {{baseUrl}}/api/v1/events/{{completedSlug}}
Accept: application/json

### Sự kiện nháp
# Mong đợi 404 CATALOG_EVENT_NOT_FOUND.
GET {{baseUrl}}/api/v1/events/{{draftSlug}}
Accept: application/json

### Sự kiện đã duyệt chưa mở bán
# Mong đợi 404 CATALOG_EVENT_NOT_FOUND.
GET {{baseUrl}}/api/v1/events/{{approvedSlug}}
Accept: application/json

### Sự kiện đã xóa mềm
# Mong đợi 404 CATALOG_EVENT_NOT_FOUND dù trạng thái là PUBLISHED.
GET {{baseUrl}}/api/v1/events/{{deletedSlug}}
Accept: application/json

### Slug không tồn tại
# Mong đợi 404 CATALOG_EVENT_NOT_FOUND. Slug không tồn tại không được lưu vào cache.
GET {{baseUrl}}/api/v1/events/{{missingSlug}}
Accept: application/json

### Slug viết hoa
# Mong đợi 400 CATALOG_EVENT_SLUG_INVALID (slug chỉ gồm chữ thường, số, gạch ngang).
GET {{baseUrl}}/api/v1/events/Public-Dem-Nhac
Accept: application/json

### Slug có gạch dưới
# Mong đợi 400 CATALOG_EVENT_SLUG_INVALID.
GET {{baseUrl}}/api/v1/events/public_dem_nhac
Accept: application/json

### Slug có hai gạch ngang liền nhau
# Mong đợi 400 CATALOG_EVENT_SLUG_INVALID.
GET {{baseUrl}}/api/v1/events/public--dem-nhac
Accept: application/json

### Slug bắt đầu bằng gạch ngang
# Mong đợi 400 CATALOG_EVENT_SLUG_INVALID.
GET {{baseUrl}}/api/v1/events/-public-dem-nhac
Accept: application/json

### Slug có ký tự đặc biệt
# Mong đợi 400 CATALOG_EVENT_SLUG_INVALID.
GET {{baseUrl}}/api/v1/events/public%24dem
Accept: application/json

### Slug quá dài
# Mong đợi 400 CATALOG_EVENT_SLUG_INVALID (hơn 400 ký tự).
GET {{baseUrl}}/api/v1/events/{{longSlug}}
Accept: application/json

### Đường dẫn con không công khai
# Gateway chỉ mở đúng danh sách, suggestions và một slug; đường dẫn lồng nhau cần token.
# Mong đợi 401 ERR_UNAUTHORIZED.
GET {{baseUrl}}/api/v1/events/{{slug}}/sessions
Accept: application/json
