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
| 429 | `ERR_RATE_LIMIT_EXCEEDED` | Mọi API phòng chờ | Vượt rate limit của tài khoản hoặc IP | Client đợi theo header `Retry-After` rồi gọi lại |
| 401 | `ERR_WAITING_ROOM_WEBHOOK_UNAUTHORIZED` | `trigger` | Thiếu secret hoặc secret khác `WAITING_ROOM_WEBHOOK_SECRET` | So khớp secret trên kênh webhook của SigNoz với biến môi trường của Gateway |
| 403 | `ERR_WAITING_ROOM_ADMIN_REQUIRED` | `toggle` | Token không có vai trò `PLATFORM_ADMIN` | Dùng tài khoản quản lý nền tảng |
| 403 | `GATEWAY_ADMISSION_REQUIRED` | `booking-context`, `POST reservations` | Phòng chờ của suất đang bật và thiếu pass, pass hết hạn hoặc pass của tài khoản, suất khác | Client vào phòng chờ để nhận pass rồi gọi lại với header `X-Queue-Pass` |
| 404 | `ERR_WAITING_ROOM_ENTRY_NOT_FOUND` | `GET waiting-room-entries/{entryId}`, `.../events` | Lượt không tồn tại, đã hết hạn lưu (`WAITING_ROOM_ENTRY_TTL`, `WAITING_ROOM_ADMITTED_ENTRY_TTL`) hoặc thuộc tài khoản khác | Client gọi lại `POST waiting-room-entries` để lấy lượt hiện tại |
| 500 | `ERR_WAITING_ROOM_WEBHOOK_NOT_CONFIGURED` | `trigger` | Gateway chưa đặt `WAITING_ROOM_WEBHOOK_SECRET`; lúc khởi động đã có log `WARN` báo trước | Đặt biến môi trường rồi khởi động lại Gateway |
| 503 | `ERR_WAITING_ROOM_UNAVAILABLE` | Mọi API phòng chờ, `booking-context`, `POST reservations` | Redis không phản hồi trong `REDIS_TIMEOUT` (mặc định 2 giây) hoặc script Lua lỗi | Xem log `failed with ERR_WAITING_ROOM_UNAVAILABLE` để biết thao tác và nguyên nhân; kiểm tra Redis (`task logs -- redis`) |

SSE chỉ trả mã lỗi dạng JSON khi lỗi xảy ra trước event đầu tiên. Sau khi stream đã mở, Redis lỗi chỉ làm bỏ qua một chu kỳ cập nhật (log `WARN`), không đóng kết nối.

Webhook `trigger` không trả lỗi cho từng cảnh báo sai: response có `skippedAlerts`, log `WARN` ghi `Skipped waiting room alert ...` kèm lý do (thiếu tên, trạng thái khác `firing`/`resolved`, `sessionId` sai định dạng).

## Tự bật phòng chờ theo SigNoz

Service đẩy metric qua OTLP lên SigNoz, alert rule đánh giá mỗi 15 giây, Alertmanager gọi webhook `trigger`, Gateway ghi cảnh báo vào Redis. Mọi suất diễn ở chế độ `AUTO` bật phòng chờ khi còn cảnh báo đang tính hoặc hàng chờ chưa rỗng.

Cài đặt, chạy lại được nhiều lần:

1. Đặt `WAITING_ROOM_WEBHOOK_SECRET` cho Gateway rồi khởi động lại.
2. Trên SigNoz vào **Settings > Service Accounts**, tạo service account có role `signoz-admin`, tạo key ở tab **Keys**, đặt vào `SIGNOZ_API_KEY` trong `.env`.
3. Đặt `WAITING_ROOM_WEBHOOK_URL` là địa chỉ Gateway nhìn từ container SigNoz. Gateway chạy trên máy dev thì dùng IP Tailscale của máy đó và mở cổng trên firewall.
4. Chạy `task signoz:alerts`.

Ngưỡng nằm trong [waiting-room-rules.json](../../infra/signoz/alerts/waiting-room-rules.json); sửa xong chạy lại lệnh trên.

| Rule | Ngưỡng |
|---|---|
| Traffic RPS | POST vào `waiting-room-entries` và `reservations` từ 500 RPS |
| Booking Latency P95, P99 | từ 500 ms, từ 1.000 ms; bỏ qua khi dưới 1 RPS |
| Booking Error Rate | HTTP 500, 503, 504 trên 10%; bỏ qua khi dưới 1 RPS |
| Booking CPU, Heap, Connection Pool | từ 80%, từ 85%, từ 90% |

- Cảnh báo không có label `sessionId` nên áp dụng cho toàn nền tảng, kể cả sự kiện tắt phòng chờ (`is_waiting_room_enabled = false`). Lúc tải bình thường, sự kiện đó không gọi phòng chờ.
- Khi phòng chờ của suất đang bật, `WaitingRoomAdmissionFilter` yêu cầu `X-Queue-Pass` hợp lệ cho `GET event-sessions/{id}/booking-context` và `POST reservations`. Thiếu pass thì trả 403 `GATEWAY_ADMISSION_REQUIRED`, Web App chuyển người mua sang phòng chờ. Redis lỗi hoặc timeout thì trả 503 `ERR_WAITING_ROOM_UNAVAILABLE`, không cho qua: khi Gateway quá tải Redis cũng timeout, đúng lúc cần chặn nhất.
- `POST reservations` trả 201 thì pass gửi kèm bị hủy; lần giữ chỗ sau phải xếp hàng lại nếu phòng chờ còn bật. Giữ chỗ thất bại thì pass vẫn dùng được tới khi hết hạn.
- Các endpoint Gateway tự phục vụ (`waiting-room-entries`, `admin/waiting-room`, `internal/waiting-room`) dùng chung rate limit với route chuyển tiếp: mặc định 50 request/giây cho mỗi tài khoản, hoặc mỗi IP với webhook.
- Từ lúc vượt ngưỡng đến lúc phòng chờ bật mất khoảng 1,5 phút (đo trên SigNoz v0.145 chạy cục bộ), gồm cửa sổ đánh giá, chu kỳ đẩy metric 10 giây và `group_wait` 30 giây của Alertmanager.
- Sau `resolved`, cảnh báo vẫn được tính thêm `WAITING_ROOM_ALERT_RECOVERY_HOLD` (mặc định 10 phút), rồi phòng chờ tắt khi hàng chờ đã rỗng. Alertmanager gửi `resolved` trễ khoảng 5 phút (`group_interval`), nên phòng chờ tắt sau khoảng 15 phút kể từ khi metric hạ.
- Cảnh báo `firing` không được làm mới trong `WAITING_ROOM_ALERT_EXPIRY` (mặc định 6 giờ) sẽ hết hiệu lực. Rule gửi lại mỗi giờ khi còn `firing`.
- Metric HTTP của request Gateway chuyển tiếp không có `uri` theo route, nên rule Traffic đếm `reservations` ở Booking và `waiting-room-entries` ở Gateway.

## Kết nối từ Web App

- Web App gửi phiên đăng nhập bằng cookie (`credentials: "include"`), không gửi header `Authorization`. Gateway đọc JWT từ header `Authorization: Bearer` trước, không có thì đọc cookie `SESSION_COOKIE_NAME` (mặc định `tickeasy_session`). Identity cần đặt access token vào cookie này khi đăng nhập thì Web App mới gọi được API thật.
- Web App chạy khác origin với Gateway, nên Gateway bật CORS kèm credentials cho các origin trong `WEB_ALLOWED_ORIGINS` (ngăn cách bằng dấu phẩy, mặc định `http://localhost:3000`). Không dùng `*` vì trình duyệt từ chối wildcard khi có cookie.
- Chạy Web App với API thật: đặt `NEXT_PUBLIC_API_BASE_URL=http://localhost:8080` trong `apps/web`. Chế độ mock là chung cho cả app, nên các màn hình chưa có backend sẽ báo lỗi.
