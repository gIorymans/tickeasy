# Software Development Standards V1.1.0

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
- Java: Spotless với google-java-format (`mvn spotless:apply`) và Checkstyle theo `checkstyle.xml` ở thư mục gốc (dòng tối đa 120 ký tự, không `import` dạng `*`). Cả hai chạy trong pre-commit.
- Frontend: `npm --prefix apps/web run lint`.

**2.2. Naming Conventions**

- camelCase: biến, hàm, method trong code (JS/TS/Java...) và tên field JSON, query parameter của API (xem 2.8).
- PascalCase: tên class, interface, component, type/enum.
- UPPER_SNAKE_CASE: hằng số (constants), biến môi trường, hằng enum.
- snake_case: tên bảng và tên cột trong database.
- Backend: `<Name>Service` (interface) và `<Name>ServiceImpl`, `<Name>Mapper`, `<Action><Resource>Request`, `<Resource>Response`. Field boolean của DTO không có tiền tố `is` (`active`, `salePaused`).

**2.3. Comment Code Convention**

- Luôn viết comment bằng tiếng Anh.
- Comment khi cần thiết: giải thích **lý do** (why) hoặc ràng buộc nghiệp vụ, tuyệt đối không thuật lại code.
- Docstring/JSDoc bắt buộc cho public function/API, mô tả input, output, side effect, exception có thể ném ra.

**2.4. Time, Money,.., Enum Standards**

- Thời gian: lưu UTC, ISO 8601 (`2026-09-24T10:00:00Z`); convert local timezone chỉ ở tầng hiển thị. Field thời gian phải rõ có/không timezone — tránh naive datetime (`LocalDateTime`) trong API và DTO.
- Tiền tệ: lưu số nguyên ở đơn vị nhỏ nhất (cents/xu) hoặc `decimal`/`numeric`; không dùng `float`/`double`. Luôn kèm mã ISO 4217 (`VND`, `USD`).
- Số thập phân: `decimal` cho tính toán tài chính/đo lường chính xác; `float` chỉ cho giá trị không cần chính xác tuyệt đối (vd: tọa độ).
- Nullable: khai báo rõ nullable/not-null từ lúc thiết kế schema/API; không dùng giá trị "magic" (`-1`, `""`) thay cho null.
- Enum: giá trị là string có nghĩa, tránh số nguyên trừ khi cần tối ưu hiệu năng. Enum dùng ở API hoặc bởi nhiều service (trạng thái sự kiện, đơn hàng, vai trò...) định nghĩa một lần trong `common-core` (`com.tickeasy.common.enums`) và dùng lại; không khai báo lại trong entity hay service. Enum chỉ có nghĩa trong một service thì đặt trong service đó.

**2.5. Exception & Error Code Convention**

- Mã lỗi (error code) định nghĩa tập trung trong `ErrorCode` (`common-core`), theo module, format `<MODULE>_<REASON>` (ví dụ `AUTH_INVALID_TOKEN`, `ORDER_NOT_FOUND`). Cần mã mới thì thêm vào `ErrorCode`, không tự đặt chuỗi mã trong service.
- Mỗi nguyên nhân lỗi có một mã riêng; không dùng một mã chung cho nhiều nguyên nhân (ví dụ `EVENT_INPUT_INVALID` cho mọi field sai). `VALIDATION_ERROR` chỉ là mã dự phòng của `GlobalExceptionHandler` khi message không phải mã lỗi.
- Phân loại lỗi rõ ràng: lỗi nghiệp vụ (business/validation, trả về client) vs lỗi hệ thống (system/internal, chỉ log, không lộ chi tiết ra client).
- Lỗi nghiệp vụ ném `BusinessException` hoặc lớp con (`ResourceNotFoundException`, `UnauthorizedException`, `ForbiddenException`, exception riêng của service kế thừa `BusinessException`). Không ném `Exception`, `RuntimeException` hay `IllegalArgumentException` để báo lỗi nghiệp vụ hoặc lỗi input.
- `GlobalExceptionHandler` (`common-web`) là nơi duy nhất chuyển exception thành `ApiResponse`. Service không khai báo `@RestControllerAdvice` trả envelope khác; chỉ thêm handler cho exception riêng của service và vẫn trả `ApiResponse`.
- Mọi exception hệ thống phải được log kèm stack trace và `trace_id`, không được nuốt lỗi (swallow exception) mà không xử lý hoặc log lại.
- Validation trong DTO: `message` của annotation là **tên hằng** của `ErrorCode` (ví dụ `@Min(value = 0, message = "INVALID_PAGE_INDEX")`), không viết chuỗi văn bản. `GlobalExceptionHandler` tự đổi message này thành `ErrorCode` để đảm bảo tính nhất quán (Single Source of Truth) và hỗ trợ frontend đa ngôn ngữ (i18n).

**2.6. Log Tracing Convention**

- Mỗi request phải có `request_id`/`trace_id` sinh ra ngay tại entry point (gateway hoặc middleware đầu tiên) và được truyền xuyên suốt qua các service (qua header, ví dụ `X-Trace-Id`).
- Log ghi dạng structured (JSON), tối thiểu gồm: timestamp (UTC), level, service name, trace_id, message, context liên quan (user_id nếu có, không log dữ liệu nhạy cảm).
- Log level dùng nhất quán: `DEBUG`, `INFO`, `WARN`, `ERROR`, `FATAL`.
- Không log plaintext: password, token, số thẻ, thông tin định danh cá nhân (PII).

**2.7. OpenAPI/Swagger Documentation**

- Mọi API public/internal-shared phải có đặc tả OpenAPI (YAML/JSON), sinh tự động từ code (annotation/decorator) khi framework hỗ trợ.
- Đặc tả phải mô tả đầy đủ: request/response schema, mã lỗi có thể trả về, ví dụ (example) cho từng endpoint.

**2.8. Response Format**

- Mọi endpoint REST của service nghiệp vụ trả `ApiResponse<T>` (`com.tickeasy.common.dto.ApiResponse`) cho cả thành công và lỗi. Không tự định nghĩa envelope khác (`Result<T>`, `{ "data": ... }`, `{ "error": ... }`).
- Thành công: `{ "success": true, "status": 200, "code": "SUCCESS", "message": "...", "data": ..., "timestamp": "..." }`. Tạo mới dùng `ApiResponse.created(data)` kèm HTTP `201` và header `Location` là đường dẫn tương đối của resource mới.
- Lỗi: `{ "success": false, "status": 400, "code": "<ErrorCode.code>", "message": "...", "timestamp": "..." }`, không có `data`. `code` lấy từ `ErrorCode` (mục 2.5).
- `timestamp` là UTC, ISO 8601.
- Phân trang: `data` là `PageResponse<T>` gồm `content`, `page`, `size`, `totalElements`, `totalPages`. Trang đánh số từ 0. Query dùng `PageRequest` (`?page=0&size=20`, `size` từ 1 đến 100, mặc định 20); sai thì trả `INVALID_PAGE_INDEX` hoặc `INVALID_PAGE_SIZE`.
- JSON dùng camelCase cho mọi field, ở cả request lẫn response. Enum là tên hằng, ID là chuỗi UUID hoặc ObjectId, thời gian theo 2.4.
- HTTP status: `200` thành công (kể cả `DELETE`, `data` bỏ trống), `201` tạo mới, `400` input hoặc validation sai, `401` chưa xác thực, `403` không đủ quyền, `404` không tìm thấy, `405`/`415` request không được hỗ trợ, `409` xung đột trạng thái, `500` lỗi hệ thống, `503` phụ thuộc ngoài không sẵn sàng. Không dùng `204`: mọi response đều có body `ApiResponse`.

**2.9. RESTful Convention**

- Endpoint đặt tên theo danh từ số nhiều, không chứa động từ: `GET /orders`, `POST /orders`, `GET /orders/{id}`, `PATCH /orders/{id}`.
- Dùng đúng HTTP method theo ngữ nghĩa: `GET` (đọc, idempotent), `POST` (tạo mới), `PUT` (thay thế toàn bộ resource), `PATCH` (cập nhật một phần), `DELETE` (xóa).
- Filter, sort, search truyền qua query string (`?status=ACTIVE&sort=-createdAt`), không nhét vào path. Tên query parameter là camelCase.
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

**2.14. Backend Layering & DTO**

- Luồng chuẩn: `Controller` → `Service` (interface ở `service/`, implementation ở `service/impl/`) → `Repository`. DTO ở `model/dto/<feature>`, mapper ở `model/mapper`, entity ở `model/entity`.
- Controller chỉ làm các việc: nhận request và `@Valid`, chặn role thô bằng `@RequireRole`, lấy người gọi từ `UserContextHolder`, gọi đúng một phương thức service, bọc kết quả vào `ApiResponse`. Không chứa nghiệp vụ, không đọc header `X-*` trực tiếp, không map entity, không ghép chuỗi truy vấn.
- Service nhận giá trị đã kiểm định (DTO, `UUID`, ...) từ controller. Service không đọc `UserContextHolder`, không biết HTTP hay `ApiResponse`.
- Request DTO bắt buộc cho mọi request body và cho query có nhiều tham số; response DTO riêng cho từng API. Không dùng `JsonNode`, `Map`, entity hay kiểu của thư viện lưu trữ (BSON, JPA) làm request hoặc response. Entity không ra khỏi tầng service.
- Chuyển đổi entity ↔ DTO nằm trong `<Name>Mapper` (`@Component`), không đặt `static from(...)` trong DTO.
- Truy vấn dữ liệu qua Spring Data repository (derived query hoặc `@Query`). `MongoTemplate`/`EntityManager` chỉ dùng cho thao tác repository không diễn đạt được (ví dụ cập nhật nguyên tử có điều kiện theo `revision`) và nằm trong lớp repository tùy biến, không viết trong service nghiệp vụ.
- Nguyên tắc SOLID: mỗi class một trách nhiệm (không gom phân quyền, khóa lạc quan và cache vào một lớp "Support"); phụ thuộc vào interface; kiểm tra quyền theo dữ liệu hiện tại (ví dụ vai trò từ Identity) nằm trong component riêng như `OrganizationAccessGuard`. Không viết cứng chuỗi vai trò hay trạng thái, dùng `UserRole`, `EventStatus`, ...
- Quyền: `@RequireRole` chỉ chặn thô theo vai trò trong access token, token có thể đã cũ. Khi nghiệp vụ cần vai trò hiện tại thì service kiểm tra thêm với Identity qua adapter gRPC (mục 2.13).

**2.15. Request Validation**

- Ràng buộc trên một trường đặt ngay trên DTO bằng Bean Validation (`@NotNull`, `@NotBlank`, `@Size`, `@Min`, `@Max`, `@Pattern`, `@ValidEnum`, ...). Mỗi ràng buộc có `message` là tên hằng `ErrorCode` riêng (mục 2.5).
- Controller đặt `@Valid` cho request body và query object. Với `@PathVariable`/`@RequestParam` đặt ràng buộc trực tiếp lên tham số. Dùng lại `Patterns.UUID`, `Patterns.OBJECT_ID` (`common-core`) cho định dạng ID, `@ValidEnum` cho enum nhận dạng chuỗi.
- Ràng buộc giữa nhiều trường hoặc cần dữ liệu (trùng lặp, tồn tại, trạng thái) kiểm trong service và ném `BusinessException` có mã riêng.
- Service nhận request từ client bật `spring.jackson.deserialization.fail-on-unknown-properties`, tắt `spring.jackson.mapper.allow-coercion-of-scalars` và `spring.jackson.deserialization.accept-float-as-int`, để field lạ và kiểu sai bị từ chối thay vì bị bỏ qua hay ép kiểu. Lúc này lỗi trả `REQUEST_BODY_UNKNOWN_FIELD` hoặc `REQUEST_BODY_INVALID`.
- Bean Validation chạy trước `@RequireRole`, nên body sai có thể nhận `400` trước khi nhận `403`.

**2.16. Shared Library (`libs/tickeasy-common`)**

| Nhu cầu | Dùng |
|---|---|
| Envelope response | `ApiResponse<T>` |
| Phân trang | `PageRequest`, `PageResponse<T>` |
| Lỗi và mã lỗi | `BusinessException` và lớp con, `ErrorCode`, `GlobalExceptionHandler` |
| Phân quyền và người gọi | `@RequireRole` + `UserRole`, `UserContextHolder` (`userId`, `roles`, `organizationId`) |
| Enum dùng chung | `com.tickeasy.common.enums` (`EventStatus`, `UserRole`, ...) |
| Validation dùng chung | `Patterns`, `@ValidEnum` |
| Redis | `RedisService` (`common-redis`) |
| gRPC client | Adapter kế thừa `BaseGrpcClient` (mục 2.13) |
| Lưu trữ file | `common-storage` |
| Kafka | `common-kafka` |
| Entity PostgreSQL | `BaseEntity`, `AuditableEntity` (`common-jpa`) |

- Thư viện common chưa đóng băng. Thiếu mã lỗi, enum hay tiện ích thì bổ sung vào common, không dựng bản riêng trong service và không sao chép logic của common.
- Thay đổi common làm đổi hành vi chung phải build lại và kiểm tra các service đang dùng trước khi bàn giao.
- Cache Redis cần tính năng hơn `RedisService` (TTL ngẫu nhiên, chống stampede, cache âm) thì bổ sung vào `common-redis` để mọi service dùng chung.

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
