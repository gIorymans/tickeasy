# Hướng dẫn dữ liệu & tài khoản E2E (`apps/web/e2e`)

Tài liệu này mô tả bộ 5 tài khoản cố định dùng cho kiểm chứng E2E trên Web App, cách khởi tạo (`e2e:seed-accounts`) và cách dọn dữ liệu phát sinh (`e2e:cleanup`).

## 1. Bộ 5 tài khoản cố định cho E2E

Bộ tài khoản E2E dùng domain riêng `@tickeasy.test`, tách biệt hoàn toàn với dữ liệu `qa.*` khác để có thể tái lập sạch sau mỗi lần reset DB dev:

| Vai | Email mặc định | Quyền / trạng thái | Cách tạo |
|---|---|---|---|
| `buyer` | `e2e.buyer@tickeasy.test` | Khách hàng thường | `POST /api/v1/registrations` + xác thực OTP |
| `admin` | `e2e.admin@tickeasy.test` | `PLATFORM_ADMIN` | Đăng ký qua API + gán role bằng SQL dev idempotent (`grant-platform-admin.sql`, theo quyết định `D-01`) |
| `org-manager` | `e2e.org-manager@tickeasy.test` | Đại diện tổ chức `E2E Tickeasy Org` (`ORG_MANAGER`) | Đăng ký → tạo & nộp hồ sơ BTC → `admin` claim & approve qua API |
| `event-manager` | `e2e.event-manager@tickeasy.test` | `EVENT_MANAGER` trong `E2E Tickeasy Org` | Đăng ký → `org-manager` mời qua API → chấp nhận lời mời qua API |
| `checkin-staff` | `e2e.checkin-staff@tickeasy.test` | `CHECKIN_STAFF` trong `E2E Tickeasy Org` | Đăng ký → `org-manager` mời qua API → chấp nhận lời mời qua API |

> Thông tin đăng nhập thật và `E2E_ORG_ID` được lưu ở `apps/web/e2e/.env.e2e` (đã đưa vào `.gitignore`, **không bao giờ commit**). Xem mẫu biến ở `apps/web/e2e/.env.e2e.example`.

## 2. Điều kiện tiên quyết (trên môi trường dev)

Trước khi chạy `npm run e2e:seed-accounts`, cần đảm bảo:

1. **Hạ tầng dev và Gateway đang chạy** (`E2E_GATEWAY_URL`, mặc định `http://localhost:8080`).
2. **`services/identity` đang chạy ở profile `dev`** (khuyến nghị cấu hình `IDENTITY_OTP_FIXED_CODE`, ví dụ `123456`).
   - Nếu `E2E_OTP_CODE` được điền (trùng `IDENTITY_OTP_FIXED_CODE`), script dùng mã này để gọi `POST /api/v1/email-verifications/confirm`.
   - Nếu để trống `E2E_OTP_CODE`, script tự truy vấn **chỉ đọc** bảng `outbox_events` (`EMAIL_OTP_REQUESTED`) trên DB dev `identity` để lấy OTP.
   - Ở profile `prod`, `application.yml` đã khóa cứng `tickeasy.auth.otp.fixed-code: ""`.
3. **PostgreSQL client (`psql`) có trong `PATH`** (hoặc `E2E_PSQL_BIN`; nếu không có `psql`, script tự fallback sang `python` + `psycopg`) và biến `E2E_IDENTITY_DB_URL` trỏ tới DB dev `identity` (ví dụ `postgresql://tickeasy:<password>@tickeasy-dev:5432/identity`).
   - Dùng cho đúng 2 việc trên DB dev:
     - Gán role `PLATFORM_ADMIN` cho `e2e.admin@tickeasy.test` (`grant-platform-admin.sql`, idempotent, không thêm Flyway migration vào `services/identity`).
     - Truy vấn **chỉ đọc** bảng `outbox_events` để lấy `invitationUrl` khi chấp nhận lời mời cho `event-manager` và `checkin-staff`.

### Guard an toàn DB dev

Cả `e2e-env.mjs` (JS) và `grant-platform-admin.sql` (SQL) đều chặn chạy nhầm lên DB production:
- Từ chối khi `NODE_ENV=production`.
- Chỉ cho phép host trong danh sách dev (`localhost`, `127.0.0.1`, `::1`, `tickeasy-dev`) và từ chối mọi URL chứa `prod`, `prd`, `production`, `amazonaws.com`.
- Chỉ cho phép tên database `identity`, `identity_dev`, `tickeasy_identity_dev`.
- Chỉ cho phép email khớp mẫu `^e2e\.[a-z0-9-]+@tickeasy\.test$`.

## 3. Khởi tạo 5 tài khoản (`e2e:seed-accounts`)

Tạo file `apps/web/e2e/.env.e2e` từ mẫu (hoặc truyền biến môi trường trực tiếp), điền ít nhất `E2E_OTP_CODE` (trùng `IDENTITY_OTP_FIXED_CODE`) và `E2E_IDENTITY_DB_URL`:

```powershell
cd apps/web
Copy-Item e2e/.env.e2e.example e2e/.env.e2e
# Điền E2E_OTP_CODE và E2E_IDENTITY_DB_URL trong e2e/.env.e2e
npm run e2e:seed-accounts
```

Hành vi của script:
- **Tự sinh & lưu thông tin:** nếu `e2e/.env.e2e` chưa tồn tại hoặc còn trống email/mật khẩu của 5 vai, script tự sinh mật khẩu mạnh và ghi/cập nhật vào `e2e/.env.e2e` kèm `E2E_ORG_ID` và `E2E_ORG_NAME` để các lần chạy sau (và `global-setup.ts`) tái sử dụng.
- **Idempotent:** chạy lại 2 hay nhiều lần liên tiếp đều an toàn — tài khoản, quyền `PLATFORM_ADMIN`, tổ chức và thành viên đã tồn tại sẽ được bỏ qua.

## 4. Dọn dữ liệu E2E (`e2e:cleanup`)

Mọi spec E2E tự tạo dữ liệu nghiệp vụ với tiền tố `e2e-<timestamp>` (ví dụ `e2e-1764650000000-concert`). Dùng lệnh sau để dọn định kỳ trên DB dev:

```powershell
cd apps/web
# Xem trước danh sách sẽ dọn (không sửa/xóa)
npm run e2e:cleanup -- --older-than 1d --dry-run

# Dọn thật các bản ghi e2e-* cũ hơn 1 ngày (mặc định 1d)
npm run e2e:cleanup -- --older-than 1d

# Dọn toàn bộ bản ghi e2e-* không phân biệt thời gian (dùng khi cần dọn sạch sau test)
npm run e2e:cleanup -- --older-than 0
```

Quy tắc an toàn của `e2e:cleanup`:
- **Chỉ đụng dữ liệu có tiền tố `e2e-`** (sự kiện nháp/chờ duyệt/đang bán, sơ đồ ghế mẫu `e2e-*`, lời mời `e2e-*`, voucher nền tảng `e2e-*`).
- **Ưu tiên gọi API thật** (xóa nháp, rút duyệt rồi xóa, tạm dừng bán với sự kiện đã duyệt, xóa sơ đồ ghế, thu hồi lời mời, tạm dừng voucher).
- **Không bao giờ đụng** dữ liệu không có tiền tố `e2e-`, 5 tài khoản cố định (`e2e.*@tickeasy.test`) và tổ chức cố định `E2E_ORG_ID`.

## 5. Dữ liệu quyết toán & công nợ dev (`C5`, `C6`, `C8`)

Vì kỳ quyết toán chỉ do scheduler của `analytics` tạo sau khi sự kiện kết thúc (không có REST API tạo trực tiếp), `apps/web/e2e/helpers/seed-settlement.ts` cung cấp 2 helper an toàn chỉ chạy trên DB dev `analytics`:
- `seedE2eSettlement(...)`: chèn 1 bản ghi quyết toán tiền tố `STL-E2E-*` / `e2e-*` kèm 2 dòng `settlement_lines` (`TICKET_SALE`) vào DB dev `analytics` (suy ra từ `E2E_ANALYTICS_DB_URL` hoặc đổi tên DB từ `E2E_IDENTITY_DB_URL` sang `/analytics`, có guard chặn host/DB production giống `e2e-env.mjs`).
- `cleanupE2eSettlement(settlementId)`: xóa sạch bản ghi `STL-E2E-*` cùng các bảng con (`settlement_notes`, `settlement_payouts`, `settlement_holds`, `settlement_approval_revocations`, `settlement_lines`, `organizer_debts`, `outbox_events`) trong `afterAll` của spec.
