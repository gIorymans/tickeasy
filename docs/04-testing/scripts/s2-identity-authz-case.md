# Kịch bản kiểm thử: Phân quyền Gateway và Identity

> Kiểm chứng mỗi vai trò chỉ gọi được API của mình khi đi qua Gateway thật bằng JWT thật, và Gateway không cho client tự khai danh tính.

---

## 1. Phạm vi và mục đích

- **Sprint / loại test:** Sprint 2 — Integration (end to end qua Gateway).
- **Checklist:** [Sprint 2, nhóm Identity](../../09-apis/sprints.md) — Phân quyền Gateway và Identity: mỗi vai trò chỉ gọi được API của mình.
- **Ý nghĩa:** Gateway chỉ xác thực JWT rồi chuyển `X-User-Id` xuống; Identity đọc vai trò từ database. Ca này bắt lỗi khi một trong hai lớp bị bỏ qua: Gateway để lọt header danh tính do client tự đặt, hoặc Identity tin vai trò từ header thay vì từ database.
- **Căn cứ:** NFR06; [account-authorization-business.md](../../02-business/account-authorization-business.md) mục 6.2 và 7.1.

Phần ma trận vai trò bên trong Identity chạy tự động bằng `RoleAuthorizationHttpIT` (33 ca, Testcontainers). Script này bổ sung chiều Gateway.

---

## 2. Chuẩn bị

- **Môi trường:** Hạ tầng local (`tickeasy-infra-*`), `.\run.ps1 identity` (cổng 8081) và `.\run.ps1 api-gateway` (cổng 8080), Python 3 (chỉ thư viện chuẩn).
- **Điều kiện và dữ liệu:** Chạy [seed-s2-identity-authz.sql](seed-s2-identity-authz.sql) trên database `identity` (cần migration V001-V009, chạy lại được nhiều lần):

```bash
docker exec -i tickeasy-infra-postgres-1 psql -U tickeasy -d identity -v ON_ERROR_STOP=1 < docs/04-testing/scripts/seed-s2-identity-authz.sql
```

| Tài khoản (mật khẩu `P@ssw0rd`) | Vai trò |
|---|---|
| `authz-rep@tickeasy.test` | Quản lý tổ chức, Người đại diện của tổ chức `...0501` |
| `authz-manager@tickeasy.test` | Quản lý tổ chức |
| `authz-event-manager@tickeasy.test` | NV quản lý sự kiện |
| `authz-checkin@tickeasy.test` | NV soát vé |
| `authz-admin@tickeasy.test` | Quản lý nền tảng |
| `authz-buyer@tickeasy.test` | Người mua, không thuộc tổ chức |

---

## 3. Thực hiện và kỳ vọng

```bash
python docs/04-testing/scripts/run-s2-identity-authz.py --gateway http://localhost:8080
```

| Bước | Thực hiện | Kết quả mong đợi |
|---|---|---|
| 1 | Mỗi tài khoản đăng nhập qua `POST /api/v1/sessions` của Gateway | 200, nhận access token |
| 2 | Gọi 19 cặp (API, vai trò) bằng token của vai trò đó | Danh sách thành viên: Quản lý và NV quản lý sự kiện 200, NV soát vé 403 `ERR_FORBIDDEN`, người ngoài tổ chức 403 `ORG_NOT_MEMBER`; pháp lý và lời mời chỉ Quản lý 200; API admin chỉ Quản lý nền tảng 200, vai trò khác 403 `IDENTITY_PLATFORM_STAFF_REQUIRED` |
| 3 | Gọi API admin không kèm token | 401 |
| 4 | Gọi API admin bằng token admin đã thay chữ ký | 401 |
| 5 | Gửi `X-User-Id` của admin và `X-User-Role: PLATFORM_ADMIN` mà không có token | 401 |
| 6 | Dùng token người mua kèm các header danh tính giả của admin | 403 `IDENTITY_PLATFORM_STAFF_REQUIRED`: Gateway xóa header giả, Identity thấy người mua |

- **Đạt khi:** 23/23 ca đúng status và mã lỗi; script thoát với mã 0.
- **Dọn dữ liệu:** Chạy lại seed; script chỉ đọc, không đổi dữ liệu.

Kết quả chạy ghi tại [s2-identity.md](../reports/s2-identity.md).
