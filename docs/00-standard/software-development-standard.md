# Software Development Standards V1.2.0

> Nguyên tắc nền tảng cho toàn bộ team và các coding agent. Chi tiết cụ thể bám theo code hiện có trong từng service.

---

## 1. Git Workflow

- Branch: `<type>/<short-description>`, kebab-case, tiếng Anh, tối đa ~5 từ; `type` gồm `feat`, `fix`, `refactor`, `chore`, `docs`, `test`, `hotfix`.
- Commit: Conventional Commits `<type>(<module>): <short description>`, tiếng Anh, imperative, viết thường, không chấm cuối câu.

---

## 2. Code Quality

- **Format & lint:** Java dùng Spotless + Checkstyle (`mvn spotless:apply`, `mvn checkstyle:check`); frontend dùng `npm --prefix apps/web run lint`.
- **Naming:** camelCase cho biến/hàm/field JSON/query param, PascalCase cho class/type/enum, UPPER_SNAKE_CASE cho hằng số và biến môi trường, snake_case cho bảng/cột DB.
- **Comment:** tiếng Anh, chỉ giải thích lý do hoặc ràng buộc nghiệp vụ, không thuật lại code.
- **Thời gian:** lưu UTC, ISO 8601; không dùng `LocalDateTime` trong API và DTO.
- **Tiền tệ:** dùng số nguyên đơn vị nhỏ nhất hoặc `decimal`, không dùng `float`/`double`, kèm mã ISO 4217.
- **Nullable & enum:** khai báo rõ nullable ngay khi thiết kế, không dùng giá trị magic; enum là string có nghĩa, enum dùng chung định nghĩa một lần trong `common-core`.
- **Lỗi:** mỗi nguyên nhân lỗi có một `ErrorCode` riêng trong `common-core`, lỗi nghiệp vụ ném `BusinessException` hoặc lớp con, `GlobalExceptionHandler` là nơi duy nhất chuyển exception thành `ApiResponse`.
- **Log:** structured JSON kèm `trace_id` xuyên suốt các service, không log password, token, PII, và không nuốt exception.
- **OpenAPI:** mọi API có đặc tả đủ request, response, mã lỗi và example, sinh từ code.
- **Response:** mọi endpoint trả `ApiResponse<T>` cho cả thành công và lỗi, phân trang bằng `PageRequest`/`PageResponse<T>`, JSON camelCase.
- **REST:** endpoint là danh từ số nhiều, dùng đúng HTTP method, filter/sort qua query string, versioning qua path (`api/v1/...`).
- **Layering:** `Controller` → `Service` → `Repository`; controller mỏng, entity không ra khỏi service, request/response dùng DTO riêng.
- **Validation:** Bean Validation trên DTO với `message` là tên hằng `ErrorCode`; ràng buộc cần dữ liệu kiểm trong service.
- **gRPC:** gọi service khác qua Adapter kế thừa `BaseGrpcClient`, không nhúng `Stub` vào Service.
- **Common lib:** dùng `libs/tickeasy-common` trước, thiếu thì bổ sung vào common, không dựng bản riêng trong service.
- **Môi trường:** tách profile theo môi trường; `.env.example` ở root chỉ có tên biến và placeholder, comment bằng tiếng Anh.
- **UI:** không trộn tiếng Việt và tiếng Anh trên giao diện (trừ tên riêng); trang khách hàng phải responsive (mobile ~375px, desktop ~1280px).

---

## 3. Documentation

- Tài liệu kỹ thuật đặt trong `/docs`, tên file kebab-case `.md`.
- Quyết định kỹ thuật lớn ghi thành ADR tại `/docs/adr/` (`NNNN-short-title.md`).
- Sơ đồ dùng Mermaid trong Markdown, không dùng ảnh tĩnh.

---

## 4. Database

- Mọi thay đổi schema đi qua migration có version.
- Bảng cần xóa mềm có `deleted_at`; bảng nghiệp vụ chính có `created_at`, `updated_at`.
- Bảng số nhiều snake_case, khóa ngoại `<singular_table>_id`, dữ liệu nhạy cảm mã hóa ở tầng ứng dụng.

---

## 5. Testing

- Viết test ở phase riêng, sau khi logic đã hoàn thiện, không viết cùng lúc với feature.
- Test phải bao phủ cả ca lỗi, biên, concurrency và lỗi từ dependency ngoài, không chỉ happy path.
