# Software Development Standards V1.0.1



> Tài liệu tiêu chuẩn phát triển phần mềm — áp dụng cho toàn bộ team và cho các coding agent (vd: git manager agent, developer agent, tester agent) khi thực hiện tác vụ.

---

## 1. Git Workflow

**1.1. Branch Naming Convention** 
- Format: `<type>/<short-description>`, dùng chữ thường, phân tách bằng dấu gạch ngang (kebab-case).

- `type` gồm: `feat`, `fix`, `refactor`, `chore`, `docs`, `test`, `hotfix`.
- `short-description` ngắn gọn, mô tả đúng nội dung, tối đa \~5 từ.
- Tuyệt đối sử dụng tiếng anh.
- Ví dụ: `feat/payment-gateway`, `fix/login-null-token`, `refactor/order-service`.

**1.2. Commit Messages Convention** 
- Theo chuẩn Conventional Commits: `<type>(<module>): <short description>`.

- `module` là tên module/service bị ảnh hưởng (ví dụ `auth`, `payment`, `order`).
- `short description` viết ở dạng mệnh lệnh (imperative), viết thường chữ đầu, không chấm cuối câu.
- Tuyệt đối sử dụng tiếng anh.
- Ví dụ: `feat(auth): add payment gateway integration`, `fix(order): correct total price rounding`.

---

## 2. Code Quality & Formatting

**2.1. Linter & Formatter**
- <Sẽ được chốt sau khi quyết định techstack cho dự án>

**2.2. Naming Conventions**

- camelCase: biến, hàm, method trong code (JS/TS/Java...).
- PascalCase: tên class, interface, component, type/enum.
- UPPER_SNAKE_CASE: hằng số (constants), biến môi trường.
- snake_case: tên bảng và tên cột trong database.

**2.3. Comment Code Convention**

- Luôn viết comment bằng tiếng Anh.
- Comment khi cần thiết: giải thích **lý do** (why) hoặc ràng buộc nghiệp vụ, tuyệt đối không thuật lại code.
- Docstring/JSDoc bắt buộc cho public function/API, mô tả input, output, side effect, exception có thể ném ra.

**2.4. Time, Money,.., Enum Standards**

- Thời gian: lưu UTC, ISO 8601 (`2026-09-24T10:00:00Z`); convert local timezone chỉ ở tầng hiển thị. Field thời gian phải rõ có/không timezone — tránh naive datetime.
- Tiền tệ: lưu số nguyên ở đơn vị nhỏ nhất (cents/xu) hoặc `decimal`/`numeric`; không dùng `float`/`double`. Luôn kèm mã ISO 4217 (`VND`, `USD`).
- Số thập phân: `decimal` cho tính toán tài chính/đo lường chính xác; `float` chỉ cho giá trị không cần chính xác tuyệt đối (vd: tọa độ).
- Nullable: khai báo rõ nullable/not-null từ lúc thiết kế schema/API; không dùng giá trị "magic" (`-1`, `""`) thay cho null.
- Enum: định nghĩa tập trung (dùng chung BE/FE qua schema/OpenAPI); giá trị là string có nghĩa, tránh số nguyên trừ khi cần tối ưu hiệu năng.

**2.5. Exception & Error Code Convention**

- Định nghĩa danh sách mã lỗi (error code) tập trung theo module, format gợi ý: `<MODULE>_<REASON>` (ví dụ `AUTH_INVALID_TOKEN`, `ORDER_NOT_FOUND`).
- Phân loại lỗi rõ ràng: lỗi nghiệp vụ (business/validation, trả về client) vs lỗi hệ thống (system/internal, chỉ log, không lộ chi tiết ra client).
- Không dùng exception chung chung (`Exception`, `Error`) để ném lỗi nghiệp vụ; định nghĩa custom exception class kế thừa theo phân cấp rõ ràng.
- Mọi exception hệ thống phải được log kèm stack trace và `trace_id`, không được nuốt lỗi (swallow exception) mà không xử lý hoặc log lại.
- Validation trong DTO: Sử dụng ErrorCode enum làm message (ví dụ `@Min(value = 0, message = "ERR_PAGE_INDEX")`) thay vì viết chuỗi văn bản (text) trực tiếp. `GlobalExceptionHandler` sẽ tự động ép kiểu message này thành `ErrorCode` để đảm bảo tính nhất quán (Single Source of Truth) và hỗ trợ frontend dễ dàng áp dụng đa ngôn ngữ (i18n).

**2.6. Log Tracing Convention**

- Mỗi request phải có `request_id`/`trace_id` sinh ra ngay tại entry point (gateway hoặc middleware đầu tiên) và được truyền xuyên suốt qua các service (qua header, ví dụ `X-Trace-Id`).
- Log ghi dạng structured (JSON), tối thiểu gồm: timestamp (UTC), level, service name, trace_id, message, context liên quan (user_id nếu có, không log dữ liệu nhạy cảm).
- Log level dùng nhất quán: `DEBUG`, `INFO`, `WARN`, `ERROR`, `FATAL`.
- Không log plaintext: password, token, số thẻ, thông tin định danh cá nhân (PII).

**2.7. OpenAPI/Swagger Documentation**

- Mọi API public/internal-shared phải có đặc tả OpenAPI (YAML/JSON), sinh tự động từ code (annotation/decorator) khi framework hỗ trợ.
- Đặc tả phải mô tả đầy đủ: request/response schema, mã lỗi có thể trả về, ví dụ (example) cho từng endpoint.

**2.8. Response Format**

- HTTP status code dùng đúng ngữ nghĩa: `200` (thành công), `201` (tạo mới thành công), `400` (lỗi input), `401`/`403` (auth/permission), `404` (không tìm thấy), `409` (conflict), `422` (validation), `500` (lỗi hệ thống).
- Format response thành công thống nhất: `{ "data": ..., "meta": { ... } }`.
- Format lỗi thống nhất: `{ "error": { "code": "...", "message": "...", "details": [...] } }`, trong đó `code` dùng đúng error code convention ở mục 2.5.
- Pagination chuẩn: response kèm `meta` gồm `total`, `page`, `page_size`, `has_next`.

**2.9. RESTful Convention**

- Endpoint đặt tên theo danh từ số nhiều, không chứa động từ: `GET /orders`, `POST /orders`, `GET /orders/{id}`, `PATCH /orders/{id}`.
- Dùng đúng HTTP method theo ngữ nghĩa: `GET` (đọc, idempotent), `POST` (tạo mới), `PUT` (thay thế toàn bộ resource), `PATCH` (cập nhật một phần), `DELETE` (xóa).
- Filter, sort, search truyền qua query string (`?status=active&sort=-created_at`), không nhét vào path.
- Versioning API qua path (`api/v1/orders`) 

**2.10. Profile**
- Thiết lập profile riêng cho từng môi trường (ví dụ: `application.prod.yaml`, `application.dev.yaml`).

**2.11. Environments**

- Mỗi repo có `.env.example` ở root: liệt kê đủ tên biến, giá trị mẫu/placeholder — không chứa giá trị thật/secret.
- `.env.example` và mọi file `.env*` (kể cả chứa giá trị thật): comment chỉ dùng cho tiêu đề nhóm biến (vd: `# Database config`), không giải thích chi tiết từng dòng; 
- Tuyệt đối comment bằng tiếng Anh.


**2.12. UI**

- Responsive chỉ áp dụng cho trang web dành cho khách hàng: layout phải chạy đúng ở tối thiểu 2 breakpoint — mobile (\~375px, desktop (\~1280px).
- Tuyệt đối không được đang xen tiếng việt và tiếng anh trên giao diện. (Trừ khi đó là tên riêng, hoặc tên miền...)

**2.13. gRPC Client Convention**

- Sử dụng Adapter bắt buộc: Khi thực hiện gọi gRPC sang các service khác, tuyệt đối không được nhúng trực tiếp `Stub` vào các class ở tầng `@Service`. Bắt buộc phải tạo class Adapter và class này phải kế thừa `BaseGrpcClient`. Lời gọi gRPC phải được bọc trong hàm `executeGrpc()`.
- Ví dụ chuẩn: 
  ```java
  @Component
  public class TicketGrpcAdapter extends BaseGrpcClient {
      public TicketDTO buyTicket(Request request) {
          return executeGrpc(() -> ticketStub.buyTicket(request));
      }
  }
  ```
- Mục đích: Tách biệt hoàn toàn tầng logic (Service) khỏi gRPC, đồng thời đảm bảo các lỗi từ service đích được tự động bóc tách thành `BusinessException`.
- Enforcement (ArchUnit): Dự án sử dụng ArchUnit để kiểm tra ràng buộc này. Bất kỳ class nào khai báo field gRPC Stub mà không kế thừa `BaseGrpcClient` (hoặc nhúng sai lớp) sẽ báo lỗi đỏ và chặn quá trình build code.
---

## 3. Documentation

**3.1. README** 
- Tối thiểu gồm: giới thiệu ngắn, yêu cầu hệ thống (Node/Python version, DB...), hướng dẫn setup (dependency, env vars), chạy local, chạy test, deploy (hoặc link chi tiết), và contact/owner.

**3.2. Architecture Decision Records (ADR)** 
- Quyết định kỹ thuật quan trọng (chọn công nghệ, thay đổi kiến trúc/data model lớn) phải được ghi lại dưới dạng ADR, lưu tại `/docs/adr/`, đặt tên `NNNN-short-title.md`.
- Nội dung: context, decision, phương án đã cân nhắc, consequences.

**3.3. Naming Convention** 

- Tài liệu kỹ thuật đặt trong `/docs`, chia folder con phù hợp (vd: `docs/system-designs/`, `docs/adr/`).
- Tên file kebab-case, đuôi `.md` (vd: `authentication-flow.md`, `payment-integration.md`).

**3.4. Diagram** 
- Flowchart, sequence diagram, ERD, kiến trúc hệ thống → lưu dạng mã Mermaid nhúng trong file Markdown (block ```mermaid).
- Không dùng ảnh tĩnh (PNG/JPG), trừ khi Mermaid không đáp ứng được loại sơ đồ đó.

---

## 4. Database Standards

**4.1. Migration Strategy**

- Mọi thay đổi schema phải đi qua file migration có version/timestamp.


**4.2. Soft-delete & Audit Fields**

- Bảng có yêu cầu xóa mềm phải có cột `deleted_at`; Không xóa cứng (hard delete) dữ liệu nghiệp vụ trừ khi có yêu cầu tuân thủ pháp lý (ví dụ GDPR right-to-erasure).
- Mọi bảng nghiệp vụ chính đều có audit fields chuẩn: `created_at`, `updated_at`, và nên có `created_by`/`updated_by` khi cần truy vết người thao tác.


**4.3. Naming Convention**

- Tên bảng: số nhiều, snake_case, ví dụ `orders`, `order_items`.
- Tên cột: snake_case, mô tả rõ ý nghĩa, khóa ngoại đặt tên `<singular_table>_id` (ví dụ `user_id` tham chiếu tới bảng `users`).
- Bảng trung gian (many-to-many) đặt tên ghép hai bảng liên quan, ví dụ `user_roles`.

**4.4. Encryption**

- Dữ liệu nhạy cảm (số thẻ, số CMND/CCCD...): mã hóa ở tầng ứng dụng (application-level encryption, ví dụ AES-256) trước khi lưu.

---

## 5. Testing Standards

**5.1. When to Write Testcase** 
- Không viết test cùng phase với feature development; viết test ở phase riêng, sau khi logic đã hoàn thiện. Mục đích: tránh viết hời hợt chỉ để pass, thay vì kiểm chứng đúng đắn + edge case.

**5.2. Quality of Testcase** 
- Test phải đa dạng, không chỉ happy path. Tối thiểu bao phủ: input rỗng/null/thiếu field, input vượt giới hạn (quá dài, âm, 0, giá trị biên), input sai định dạng, race condition/concurrency, lỗi từ dependency ngoài (timeout, service down, data bất thường), và business rule đặc thù dễ bị bỏ sót.

---
