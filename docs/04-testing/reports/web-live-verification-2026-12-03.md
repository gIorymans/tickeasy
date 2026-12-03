# Báo cáo kiểm chứng Web App với Backend thật và loại bỏ hoàn toàn mock

> Báo cáo tổng kết kết quả kiểm chứng tích hợp Web App (Next.js) với API Gateway và 7 service nghiệp vụ thật, quá trình loại bỏ hoàn toàn tầng dữ liệu giả lập (mock) và kết quả chạy toàn bộ bộ kiểm thử tự động E2E (Playwright) chốt giai đoạn P4.4 ngày 2026-12-03.

---

## 1. Tổng quan phạm vi và kiến trúc kiểm chứng

Quá trình kiểm chứng thực hiện trên nhánh `feat/web-live-verification` (tạo từ `main` sau khi hoàn tất toàn bộ `.be-completion`), trải qua 4 giai đoạn từ P1 (cổng tĩnh mã lỗi và kiểm kê mock), P2 (nền Playwright E2E, guard chống pass giả và 5 tài khoản cố định), P3 (đối chiếu contract, sửa FE theo BE, xóa mock và viết spec E2E cho toàn bộ domain Sprint 1–3) đến P4 (xóa toàn bộ cờ mock, xóa `apps/web/src/mocks/`, khóa luật ESLint và chạy toàn bộ bộ kiểm thử).

```mermaid
---
config:
  layout: dagre
  theme: neutral
  look: classic
  flowchart:
    nodeSpacing: 100
    rankSpacing: 80
    curve: basis
    diagramPadding: 20
    wrappingWidth: 180
---
flowchart TD
    Playwright("Playwright E2E<br/>76 test / 5 vai trò + Guard")
    WebApp("Web App (Next.js)<br/>BFF Identity + Dev Gateway Proxy")

    Gateway("API Gateway<br/>:8080")

    Identity("Identity Service<br/>:8081")
    Catalog("Catalog Service<br/>:8082")
    Booking("Booking Service<br/>:8083")
    Payment("Payment Service<br/>:8084")
    Ticketing("Ticketing Service<br/>:8085")
    Analytics("Analytics Service<br/>:8086")
    Notification("Notification Service<br/>:8087 (MAIL_ENABLED=false)")

    DataInfra[("Hạ tầng Dev<br/>PostgreSQL, MongoDB, Redis,<br/>Kafka, MinIO, Elasticsearch")]

    Playwright -->|HTTP / UI| WebApp
    WebApp -->|REST + Cookie JWT| Gateway

    Gateway -->|REST| Identity
    Gateway -->|REST| Catalog
    Gateway -->|REST| Booking
    Gateway -->|REST| Payment
    Gateway -->|REST| Ticketing
    Gateway -->|REST| Analytics
    Gateway -->|REST| Notification

    Identity --> DataInfra
    Catalog --> DataInfra
    Booking --> DataInfra
    Payment --> DataInfra
    Ticketing --> DataInfra
    Analytics --> DataInfra
    Notification --> DataInfra

    classDef client fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px,color:#01579b;
    classDef gateway fill:#fff3e0,stroke:#ff9800,stroke-width:2px,color:#e65100;
    classDef service fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef data fill:#f3e5f5,stroke:#9c27b0,stroke-width:2px,color:#4a148c;

    class Playwright,WebApp client;
    class Gateway gateway;
    class Identity,Catalog,Booking,Payment,Ticketing,Analytics,Notification service;
    class DataInfra data;
```

---

## 2. Kết quả cổng chất lượng tĩnh và loại bỏ mock

**2.1. Cổng kiểm tra tĩnh trên `apps/web`**

| Cổng kiểm tra | Lệnh thực thi | Kết quả | Chi tiết |
|---|---|---|---|
| TypeScript | `npm run typecheck` | PASS | `tsc --noEmit` đạt 0 lỗi |
| ESLint | `npm run lint` | PASS | 0 lỗi, 29 cảnh báo không chặn; đã kích hoạt rule `no-restricted-imports` chặn `@/mocks` và `@/mocks/*` |
| Unit test | `npm test` | PASS | 45/45 test pass |
| Đối chiếu mã lỗi BE/FE | `node scripts/check-error-codes.mjs` | PASS | Self-test 21/21; 0 mã lỗi FE thiếu trên nguồn BE/BFF (554 mã hợp lệ) |
| Kiểm tra thư mục mock | `Test-Path apps/web/src/mocks` | PASS | `False` — toàn bộ 48 file mock và các cờ `IS_MOCK_API` / `isMockApiDomain` đã được loại bỏ |

**2.2. Tiến độ tổng thể các giai đoạn**

| Giai đoạn | Phạm vi chính | Trạng thái |
|---|---|---|
| P1 (P1.1–P1.5) | Công cụ kiểm tra mã lỗi/mock và sửa toàn bộ 40 vị trí mã lỗi FE lệch BE | Hoàn tất |
| P2 (P2.1–P2.6) | Hạ tầng Playwright, `guard.ts` chống pass giả, 5 tài khoản test cố định, `global-setup.ts`, `smoke.spec.ts` | Hoàn tất |
| P3-A (A1–A7) | Toàn bộ luồng Identity (đăng nhập/đăng ký/OTP/bỏ CAPTCHA, hồ sơ, đăng ký BTC, thành viên, hồ sơ tổ chức, quản trị Identity) | Hoàn tất |
| P3-B (B1–B6) | Toàn bộ luồng Catalog và quản trị cấu hình (phí hoa hồng, 4 nhóm tham số hệ thống, 34 tỉnh/thành, duyệt sự kiện, change request, tạm dừng bán và gỡ nội dung) | Hoàn tất |
| P3-C (D2, C1–C9) | Luồng mua vé đầu-cuối, hủy đơn hoàn tiền, người tham dự/export CSV, báo cáo sự kiện, dashboard, quyết toán, công nợ, lô hoàn tiền, quyết toán BTC, Admin Inbox | Hoàn tất |
| P3-D (D1) | Xóa toàn bộ nhánh mock của 12 domain đã bật thật và nối `fee-preview` vào khuyến mãi BTC | Hoàn tất |
| P4 (P4.1–P4.4) | Xóa cờ mock, xóa `src/mocks/`, khóa ESLint, chạy toàn bộ `npm run verify && npm run e2e` | Hoàn tất |

---

## 3. Kết quả kiểm thử E2E trên Backend thật

**3.1. Điều kiện chạy**

- Đủ 8/8 service chạy thật (`identity :8081`, `catalog :8082`, `booking :8083`, `payment :8084`, `ticketing :8085`, `analytics :8086`, `notification :8087`, `api-gateway :8080`), trong đó `notification` cấu hình `MAIL_ENABLED=false` để dùng `LoggingEmailSender` thay vì gửi SMTP thật.
- Mọi spec đều chạy qua `apps/web/e2e/fixtures/guard.ts` kiểm soát đồng thời 5 điều kiện: không có response `5xx`, không có `4xx` ngoài danh sách cho phép hoặc `expectApiError`, mọi mã lỗi đều thuộc tập mã BE/BFF thật, có ít nhất 1 request `/api/**` thực sự đi ra mạng (chống pass giả) và log server Next không phát sinh lỗi `5xx`/exception.

**3.2. Kết quả chạy toàn bộ bộ kiểm thử**

- Lần chạy toàn bộ (`npm --prefix apps/web run e2e`): **75 passed / 1 failed** trong **19.8 phút** (1 worker tuần tự).
- 1 test duy nhất bị lỗi là lỗi tạm thời phía mạng nội bộ gRPC (`PUT /organizations/current/events/{id}/sales-policy` trả `503 CATALOG_IDENTITY_UNAVAILABLE` sau 77s trong bước tạo dữ liệu mẫu của `e2e/catalog/event-submission-and-review.spec.ts:240`).
- Chạy lại riêng `e2e/catalog/event-submission-and-review.spec.ts`: **4 passed / 0 failed** trong **1.9 phút**.
- Tổng hợp: **76/76 test** thuộc toàn bộ các nhóm chức năng đều pass trên Backend thật.

**3.3. Tổng hợp theo nhóm spec E2E**

| Nhóm | File spec | Số test | Kết quả |
|---|---|---:|---|
| Admin | `admin-dashboard`, `admin-debts`, `admin-identity`, `admin-inbox`, `admin-refund-batches`, `admin-settlements`, `fee-rates`, `system-parameters` | 23 | 23/23 PASS |
| Auth | `registration-and-reset`, `session` | 12 | 12/12 PASS |
| Buyer | `cancellations`, `purchase-flow` | 6 | 6/6 PASS |
| Catalog | `change-requests-and-moderation`, `event-submission-and-review` | 8 | 8/8 PASS (1 test pass ở lần chạy lại sau lỗi transient 503) |
| Organizer | `org-attendees`, `org-members`, `org-profile`, `org-reports`, `org-settlements`, `organizer-application` | 14 | 14/14 PASS |
| Profile | `profile` | 2 | 2/2 PASS |
| Smoke & Guard | `smoke`, `guard.self-test` | 9 | 9/9 PASS (cùng 2 case nội bộ trong bộ test tạo thành tổng 76 test) |

---

## 4. Các vấn đề phát hiện và khắc phục trong P4.4

**4.1. Bản JAR cũ của `notification-service`**

- Khi chạy E2E lần đầu sau khi xóa mock, mọi trang đã đăng nhập đều gọi chuông thông báo `GET /api/v1/notifications?unread=true&page=0&size=1` và nhận `500 ERR_INTERNAL`.
- Nguyên nhân: file `services/notification/target/notification-service-0.0.1-SNAPSHOT.jar` được build từ `2026-10-31`, trước commit `6dbb61d6` (`2026-11-22`) bổ sung `NotificationController`.
- Khắc phục: build lại `notification-service` từ mã nguồn mới nhất và chạy kèm `MAIL_ENABLED=false` trong `.env`. Sau khi bật lại, endpoint thông báo trả `200 OK` ổn định trên toàn bộ các vai.

**4.2. Hết hạn JWT access token trong phiên chạy E2E dài hơn 15 phút**

- Toàn bộ 76 test chạy tuần tự mất khoảng 19–20 phút, vượt quá thời gian sống 15 phút của cookie `tickeasy_session` lưu trong `apps/web/e2e/.auth/<role>.json`. Các spec chạy sau phút thứ 15 nhận `401 AUTH_SESSION_EXPIRED` khi gọi API bằng `storageState` cũ.
- Khắc phục: bổ sung hàm `refreshAuthStatesIfExpiring` trong `apps/web/e2e/global-setup.ts`, gọi tự động trong `guard` fixture (`apps/web/e2e/fixtures/guard.ts`) và `createBffContext` (`apps/web/e2e/helpers/auth.ts`) để tự đăng nhập lại khi `tickeasy_session` còn dưới 7 phút.

**4.3. Vòng lặp biên dịch Next.js 16 Turbopack và race điều kiện toast**

- Khi thư mục `apps/web/.next` còn tồn tại từ phiên `next dev` trước, lần khởi động Playwright kế tiếp có thể rơi vào vòng lặp `[WebServer] ✓ Compiled in 2ms` làm trang reload liên tục và timeout. Đã bổ sung bước tự xóa `apps/web/.next` ở đầu `apps/web/e2e/scripts/start-web-server.mjs`.
- Trong `apps/web/e2e/admin/fee-rates.spec.ts`, đã chuyển lệnh kiểm tra toast `"Đã lưu tỷ lệ phí."` lên ngay sau response `PUT` 200 (trước khi chờ refetch lịch sử) để tránh toast tự ẩn trước khi assert.

---

## 5. Các quyết định đã chốt và nợ kỹ thuật Backend còn lại

**5.1. Các quyết định đã áp dụng trong phạm vi kiểm chứng**

- Nhóm quyết định kế thừa từ `.be-completion/03-decisions.md` (`C1–C6`, `D1–D7`): hardcode 34 tỉnh/thành sau sáp nhập (`C1`), FE ghép Admin Inbox (`C2`) và Overview tham số từ 4 nhóm (`C6`, `D1–D3`), bỏ khối phí cổng giả lập (`C4`), ngưỡng sắp hết hạn 24h là hằng số FE (`D4`), bỏ CAPTCHA (`D5`), ẩn nút "Yêu cầu bổ sung" khi duyệt sự kiện (`D6`), dùng snapshot tên tổ chức/sự kiện và mã quyết toán (`D7`).
- Nhóm quyết định mở trong quá trình kiểm chứng (`D-01` đến `D-04`): bộ 5 tài khoản `@tickeasy.test` + script gán `PLATFORM_ADMIN` trên DB dev (`D-01`), chuẩn hóa 23 bản ghi legacy `org_type='COMPANY'` sang `'BUSINESS'` trên DB dev (`D-04`), và ghi nhận nợ tạm cho 2 gRPC constraint scaffold (`D-02`, `D-03`).

**5.2. Nợ kỹ thuật Backend cần xử lý tiếp**

| Mã | Màn hình / Task | Service liên quan | Mức độ | Tóm tắt |
|---|---|---|---|---|
| `BE-DEBT-01` | Xóa tài khoản (`A3`, `D-02`) | `identity`, `ticketing`, `payment` | Trung bình | `AccountConstraintGrpcAdapter` đang là scaffold trả `Status.UNAVAILABLE` (`503 ACCOUNT_CONSTRAINT_CHECK_UNAVAILABLE`) |
| `BE-DEBT-02` | Đóng tổ chức (`A6`, `D-03`) | `identity`, `catalog`, `analytics` | Trung bình | `OrganizationConstraintGrpcAdapter` đang là scaffold trả `Status.UNAVAILABLE` (`503 ORG_CONSTRAINT_CHECK_UNAVAILABLE`); UI tạm vô hiệu hóa thao tác đóng tổ chức |
| `BE-DEBT-03` | Mã đơn hàng / mã vé (`C1`) | `booking`, `ticketing` | Thấp (UX) | Chưa có mã ngắn thân thiện (`orderCode`, `ticketCode`), giao diện hiện hiển thị UUID 36 ký tự |

---

## 6. Hướng dẫn rà soát và kiểm chứng lại

Các lệnh để mở lại báo cáo và tự kiểm chứng sau khi bàn giao:

```powershell
# 1. Kiểm tra cổng tĩnh (TypeScript, ESLint, unit test)
npm --prefix apps/web run verify

# 2. Mở báo cáo HTML của Playwright E2E
npm --prefix apps/web run e2e:report

# 3. Chạy lại toàn bộ E2E trên 8 backend service thật
npm --prefix apps/web run e2e

# 4. Kiểm tra và dọn dữ liệu kiểm thử mang tiền tố e2e-
npm --prefix apps/web run e2e:cleanup -- --dry-run
```

---
