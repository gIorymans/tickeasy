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
@pendingEventId = 00000000-0000-4000-8000-000000000015
@missingEventId = 00000000-0000-4000-8000-000000000099
@sessionId = 00000000-0000-4000-8000-000000000a42
@missingSessionId = 00000000-0000-4000-8000-000000000a99
@seatMapId = 507f1f77bcf86cd799439041
@missingSeatMapId = 507f1f77bcf86cd799439099

# Chuẩn bị fixture riêng theo Catalog README; dùng dữ liệu dành cho kiểm tra thủ công.
# MongoDB phải là replica set rs0. Các request ghi chỉ dùng dữ liệu kiểm tra thủ công.
# Một request đơn lẻ không xác minh được concurrency; chưa gửi các request này.
@bannerPath = C:/manual-fixtures/banner.png
@invalidPath = C:/manual-fixtures/not-an-image.txt
@emptyPath = C:/manual-fixtures/empty.png
@oversizePath = C:/manual-fixtures/banner-over-5mib.png
@hugeDimensionsPath = C:/manual-fixtures/banner-over-40mp.png
# File PNG/JPEG tối đa 5 MiB và 40 megapixel; vượt 5 MiB bị chặn ở tầng multipart: 400 ERR_UPLOAD_TOO_LARGE.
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

### 400 CATALOG_BANNER_CORRUPT: khai báo image/png nhưng nội dung không phải ảnh đọc được.
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/banner
Authorization: Bearer {{organizerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="file"; filename="banner.png"
Content-Type: image/png

< {{invalidPath}}
--TickeasyBoundary--

### 400 CATALOG_BANNER_TYPE_INVALID: content type không phải PNG/JPEG.
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/banner
Authorization: Bearer {{organizerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="file"; filename="banner.png"
Content-Type: image/svg+xml

< {{bannerPath}}
--TickeasyBoundary--

### 400 CATALOG_BANNER_TYPE_INVALID: content type JPEG nhưng nội dung là PNG.
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/banner
Authorization: Bearer {{organizerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="file"; filename="banner.jpg"
Content-Type: image/jpeg

< {{bannerPath}}
--TickeasyBoundary--

### 400 CATALOG_BANNER_REQUIRED: file rỗng.
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/banner
Authorization: Bearer {{organizerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="file"; filename="banner.png"
Content-Type: image/png

< {{emptyPath}}
--TickeasyBoundary--

### 400 ERR_UPLOAD_TOO_LARGE: file vượt 5 MiB.
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/banner
Authorization: Bearer {{organizerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="file"; filename="banner.png"
Content-Type: image/png

< {{oversizePath}}
--TickeasyBoundary--

### 400 CATALOG_BANNER_DIMENSIONS_INVALID: ảnh vượt 40 megapixel.
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/banner
Authorization: Bearer {{organizerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="file"; filename="banner.png"
Content-Type: image/png

< {{hugeDimensionsPath}}
--TickeasyBoundary--

### 409 CATALOG_EVENT_STATE_CONFLICT: sự kiện đang chờ duyệt, đã hoàn thành hoặc đã hủy.
PUT {{baseUrl}}/api/v1/organizations/current/events/{{pendingEventId}}/banner
Authorization: Bearer {{organizerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="file"; filename="banner.png"
Content-Type: image/png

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

### 400 ERR_REQUEST_PART_REQUIRED: thiếu part file.
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/banner
Authorization: Bearer {{organizerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary--

### 415 ERR_UNSUPPORTED_MEDIA_TYPE: gửi JSON thay vì multipart/form-data.
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/banner
Authorization: Bearer {{organizerToken}}
Content-Type: application/json

{}

### 400 CATALOG_EVENT_ID_INVALID
PUT {{baseUrl}}/api/v1/organizations/current/events/not-a-uuid/banner
Authorization: Bearer {{organizerToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="file"; filename="banner.png"
Content-Type: image/png

< {{bannerPath}}
--TickeasyBoundary--

### 403 ERR_FORBIDDEN: vai trò người mua không nằm trong @RequireRole.
PUT {{baseUrl}}/api/v1/organizations/current/events/{{eventId}}/banner
Authorization: Bearer {{memberToken}}
Content-Type: multipart/form-data; boundary=TickeasyBoundary

--TickeasyBoundary
Content-Disposition: form-data; name="file"; filename="banner.png"
Content-Type: image/png

< {{bannerPath}}
--TickeasyBoundary--
