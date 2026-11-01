# API Gateway

## Quy tắc thêm route

1. **Một service một route.** Mỗi service nghiệp vụ chỉ có đúng một route trong `application.yml`, đặt `id` là `<service>-service` (ví dụ `catalog-service`). Không tạo route riêng cho từng API hay từng nhóm chức năng.
2. **Thêm API mới thì thêm path vào predicate của route sẵn có**, không tạo route mới.
3. **Khai báo theo tiền tố tài nguyên**, dùng dạng `/api/v1/<tài-nguyên>/**`. Mẫu `/**` đã khớp cả đường dẫn gốc, không viết thêm dòng riêng cho đường dẫn không có `/**`.
4. **Khi hai service chung một tiền tố** (ví dụ `/api/v1/organizations/current/`), khai báo theo tiền tố con cụ thể của từng service, không dùng `/**` ở tiền tố chung.
5. **Mỗi path chỉ thuộc một service.** Trước khi thêm, kiểm tra không trùng hoặc đè lên predicate của route khác. Nếu buộc phải chồng lấn, đặt route cụ thể hơn lên trước.
6. **Địa chỉ service lấy từ biến môi trường** dạng `${<SERVICE>_SERVICE_URL:http://localhost:<port>}`, không ghi cứng.
7. **Không đổi path ở gateway.** Gateway chỉ định tuyến, path ngoài và path của service phải giống nhau (không rewrite, không strip prefix).
8. **Xong API thì phải kiểm tra qua gateway**, không chỉ gọi trực tiếp vào service. Route thiếu sẽ trả 404 dù service chạy đúng.

## Tài khoản kiểm thử

Dùng để đăng nhập qua `POST /api/v1/auth/login` khi gọi thử API. Tài khoản nằm trong database `identity` trên máy dev; mật khẩu do người tạo tài khoản giữ, không ghi trong repo.

| Email | Loại | Tổ chức |
|---|---|---|
| `user@tickeasy.test` | Người dùng thường | Không thuộc tổ chức nào, dùng để thử trường hợp sai quyền |
| `org@tickeasy.test` | Chủ tổ chức (membership `ACTIVE`) | `Test Organization`, token có claim `orgId` |

Gateway lấy `X-User-Id` và `X-Organization-Id` từ JWT và xóa các header này nếu client tự gửi, nên không thể thử quyền bằng cách tự đặt header.

## Mã lỗi phòng chờ ảo

Định nghĩa trong `ErrorCode` của `common-core`. Lỗi hệ thống (`5xx`) được ghi log `ERROR` kèm mã lỗi và stack trace; tìm trên SigNoz theo chuỗi mã lỗi, ví dụ `ERR_WAITING_ROOM_UNAVAILABLE`.

| HTTP | Mã lỗi | API | Nguyên nhân | Cách xử lý |
|---|---|---|---|---|
| 400 | `ERR_WAITING_ROOM_SESSION_ID_INVALID` | `POST waiting-room-entries`, `toggle` | `sessionId` trống hoặc có ký tự ngoài chữ, số, dấu gạch ngang, dài quá 64 ký tự | Kiểm tra `sessionId` client gửi lên |
| 400 | `ERR_WAITING_ROOM_MODE_INVALID` | `toggle` | `mode` trống hoặc khác `AUTO`, `ON`, `OFF` | Sửa body request |
| 400 | `ERR_MALFORMED_REQUEST` | Mọi API có body | Body trống hoặc không phải JSON hợp lệ | Kiểm tra `Content-Type` và nội dung body |
| 401 | `ERR_UNAUTHORIZED` | API của người mua và admin | Thiếu hoặc sai JWT | Đăng nhập lại |
| 401 | `ERR_WAITING_ROOM_WEBHOOK_UNAUTHORIZED` | `trigger` | Thiếu secret hoặc secret khác `WAITING_ROOM_WEBHOOK_SECRET` | So khớp secret trên kênh webhook của SigNoz với biến môi trường của Gateway |
| 403 | `ERR_WAITING_ROOM_ADMIN_REQUIRED` | `toggle` | Token không có vai trò `PLATFORM_ADMIN` | Dùng tài khoản quản lý nền tảng |
| 404 | `ERR_WAITING_ROOM_ENTRY_NOT_FOUND` | `GET waiting-room-entries/{entryId}`, `.../events` | Lượt không tồn tại, đã hết hạn lưu (`WAITING_ROOM_ENTRY_TTL`, `WAITING_ROOM_ADMITTED_ENTRY_TTL`) hoặc thuộc tài khoản khác | Client gọi lại `POST waiting-room-entries` để lấy lượt hiện tại |
| 500 | `ERR_WAITING_ROOM_WEBHOOK_NOT_CONFIGURED` | `trigger` | Gateway chưa đặt `WAITING_ROOM_WEBHOOK_SECRET`; lúc khởi động đã có log `WARN` báo trước | Đặt biến môi trường rồi khởi động lại Gateway |
| 503 | `ERR_WAITING_ROOM_UNAVAILABLE` | Mọi API phòng chờ | Redis không phản hồi trong `REDIS_TIMEOUT` (mặc định 2 giây) hoặc script Lua lỗi | Xem log `failed with ERR_WAITING_ROOM_UNAVAILABLE` để biết thao tác và nguyên nhân; kiểm tra Redis (`task logs -- redis`) |

SSE chỉ trả mã lỗi dạng JSON khi lỗi xảy ra trước event đầu tiên. Sau khi stream đã mở, Redis lỗi chỉ làm bỏ qua một chu kỳ cập nhật (log `WARN`), không đóng kết nối.

Webhook `trigger` không trả lỗi cho từng cảnh báo sai: response có `skippedAlerts`, log `WARN` ghi `Skipped waiting room alert ...` kèm lý do (thiếu tên, trạng thái khác `firing`/`resolved`, `sessionId` sai định dạng).

## Kết nối từ Web App

- Web App gửi phiên đăng nhập bằng cookie (`credentials: "include"`), không gửi header `Authorization`. Gateway đọc JWT từ header `Authorization: Bearer` trước, không có thì đọc cookie `SESSION_COOKIE_NAME` (mặc định `tickeasy_session`). Identity cần đặt access token vào cookie này khi đăng nhập thì Web App mới gọi được API thật.
- Web App chạy khác origin với Gateway, nên Gateway bật CORS kèm credentials cho các origin trong `WEB_ALLOWED_ORIGINS` (ngăn cách bằng dấu phẩy, mặc định `http://localhost:3000`). Không dùng `*` vì trình duyệt từ chối wildcard khi có cookie.
- Chạy Web App với API thật: đặt `NEXT_PUBLIC_API_BASE_URL=http://localhost:8080` trong `apps/web`. Chế độ mock là chung cho cả app, nên các màn hình chưa có backend sẽ báo lỗi.
