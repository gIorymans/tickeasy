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
