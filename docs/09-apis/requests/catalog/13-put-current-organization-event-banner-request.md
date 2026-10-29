# Chuyển language mode của file sang HTTP để dùng Send Request nếu editor chưa tự nhận diện.
# Chuẩn bị fixture riêng theo README.md cùng thư mục; điền ID thực tế trước khi gửi.
# Mọi request đi qua Gateway; không tự gửi X-User-* hoặc X-Organization-Id.
@baseUrl = http://localhost:8080
@organizerEmail = org@tickeasy.test
@organizerPassword = P@ssw0rd
@checkerEmail = checker@tickeasy.test
@checkerPassword = P@ssw0rd
@memberEmail = user@tickeasy.test
@memberPassword = P@ssw0rd
@organizerToken = {{loginOrganizer.response.body.data.accessToken}}
@checkerToken = {{loginChecker.response.body.data.accessToken}}
@memberToken = {{loginMember.response.body.data.accessToken}}
@eventId = 00000000-0000-4000-8000-000000000031
@reviewedEventId = 00000000-0000-4000-8000-000000000014
@missingEventId = 00000000-0000-4000-8000-000000000099
@sessionId = 507f1f77bcf86cd799439042
@missingSessionId = 507f1f77bcf86cd799439099
@seatMapId = 507f1f77bcf86cd799439041
@missingSeatMapId = 507f1f77bcf86cd799439099

# Chuẩn bị fixture riêng theo Catalog README; dùng dữ liệu dành cho kiểm tra thủ công.
# MongoDB phải là replica set rs0. Các request ghi chỉ dùng dữ liệu kiểm tra thủ công.
# Một request đơn lẻ không xác minh được concurrency; chưa gửi các request này.
@bannerPath = C:/manual-fixtures/banner.png
@invalidPath = C:/manual-fixtures/not-an-image.txt
# File PNG/JPEG tối đa 5 MiB và 40 megapixel; vượt giới hạn có thể trả 400 hoặc 413 ở tầng HTTP.
# MINIO_ENABLED=true; tạo bucket và cấu hình CATALOG_ASSET_BASE_URL cho phép đọc ảnh.
# Upload thay banner ngay ở DRAFT/REJECTED/APPROVED/PUBLISHED; gửi lặp có thể tạo asset mới.

### Đăng nhập bằng tài khoản ban tổ chức
# Chuẩn bị: membership ACTIVE, vai trò ORG_MANAGER thuộc tổ chức của fixture.
# Mong đợi: 200, data.accessToken. Gửi trước các request dùng organizerToken.
# @name loginOrganizer
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{organizerEmail}}",
  "password": "{{organizerPassword}}"
}

### Đăng nhập bằng tài khoản nhân viên soát vé
# Chuẩn bị: membership ACTIVE, vai trò CHECKIN_STAFF cùng tổ chức, đã được gán eventId.
# Mong đợi: 200, data.accessToken. Gửi trước các request dùng checkerToken.
# @name loginChecker
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{checkerEmail}}",
  "password": "{{checkerPassword}}"
}

### Đăng nhập bằng tài khoản không thuộc tổ chức nào
# Dùng cho trường hợp sai quyền. Mong đợi: 200, data.accessToken.
# @name loginMember
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json

{
  "email": "{{memberEmail}}",
  "password": "{{memberPassword}}"
}

### 200: thành công; kiểm tra data theo contract OpenAPI.
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/banner
Authorization: Bearer {{organizerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="file"; filename="banner.png"
Content-Type: image/png

< {{bannerPath}}
--TickeasyBoundary--

### 400 CATALOG_BANNER_INVALID: dữ liệu đầu vào không hợp lệ theo nội dung request bên dưới.
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/banner
Authorization: Bearer {{organizerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="file"; filename="banner.png"
Content-Type: image/png

< {{invalidPath}}
--TickeasyBoundary--

### 400 CATALOG_BANNER_INVALID: dữ liệu đầu vào không hợp lệ theo nội dung request bên dưới.
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/banner
Authorization: Bearer {{organizerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="file"; filename="banner.png"
Content-Type: image/svg+xml

< {{bannerPath}}
--TickeasyBoundary--

### 403 ERR_FORBIDDEN: tài khoản không có quyền ghi hoặc chưa được gán sự kiện.
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/banner
Authorization: Bearer {{checkerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="file"; filename="banner.png"
Content-Type: image/png

< {{bannerPath}}
--TickeasyBoundary--

### 404 CATALOG_EVENT_NOT_FOUND
PUT {{baseUrl}}/api/v1/organizations/current/events/{{missingEventId}}/banner
Authorization: Bearer {{organizerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="file"; filename="banner.png"
Content-Type: image/png

< {{bannerPath}}
--TickeasyBoundary--

### 401: thiếu token.
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/banner
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="file"; filename="banner.png"
Content-Type: image/png

< {{bannerPath}}
--TickeasyBoundary--

### 400 CATALOG_BANNER_INVALID: dữ liệu đầu vào không hợp lệ theo nội dung request bên dưới.
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/banner
Authorization: Bearer {{organizerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary--

# File PNG/JPEG tối đa 5 MiB và 40 megapixel; vượt giới hạn có thể trả 400 hoặc 413 ở tầng HTTP.

### 403 CATALOG_ORGANIZATION_REQUIRED: tài khoản người mua không thuộc tổ chức.
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/banner
Authorization: Bearer {{memberToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="file"; filename="banner.png"
Content-Type: image/png

< {{bannerPath}}
--TickeasyBoundary--
