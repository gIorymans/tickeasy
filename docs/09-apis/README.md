# Hướng dẫn Triển khai API Backend Tickeasy

> Tài liệu hướng dẫn quy trình phát triển API cho các thành viên trong nhóm và các coding agent (Claude Code, OpenAI Codex, Cursor, Antigravity, Copilot).

---

## 1. Cấu trúc chuẩn của một Task API (Khi phân công)

Khi trưởng nhóm hoặc thành viên nhận làm một API từ [apis.md](./apis.md), task đó cần được làm rõ 4 yếu tố trước khi yêu cầu Agent hoặc người viết code:

1. **Endpoint & Method**: Ví dụ `POST api/v1/sessions`
2. **Request Body / Params**:
   - Kiểu dữ liệu, các ràng buộc validation (`@NotBlank`, `@Email`, `@Min`, v.v.).
3. **Response Body (`data`)**:
   - Cấu trúc JSON trả về khi thành công (bọc trong `ApiResponse<T>`).
4. **Các mã lỗi nghiệp vụ (`ErrorCode`)**:
   - Danh sách lỗi có thể xảy ra (ví dụ: `AUTH_INVALID_CREDENTIALS`, `RESOURCE_NOT_FOUND`).

---

## 2. Khung Prompt chuẩn để giao việc cho AI Agent

Sao chép mẫu sau và thay thế nội dung trong ngoặc vuông `[...]` khi prompt cho bất kỳ AI agent nào:

```markdown
Bạn là Backend Developer của dự án Tickeasy.
Hãy hiện thực endpoint sau:
- Endpoint: [POST api/v1/registrations]
- Service: [services/identity]
- Nghiệp vụ: [docs/02-business/account-authorization-business.md mục 2.1]
- Golden Sample tham chiếu: [SessionController.java trong services/identity/src/main/java/com/tickeasy/identity/controller/SessionController.java]

Yêu cầu bắt buộc:
1. Đọc docs/00-standard/software-development-standard.md mục 2 (Naming, ErrorCode, Response Format).
2. Dùng thư viện dùng chung trong libs/tickeasy-common (ApiResponse<T>, BusinessException, ErrorCode).
3. Đặt Validation Annotation trong DTO Request với message là tên ErrorCode.
4. Triển khai đầy đủ: Controller, Service, DTO Request/Response, Repository.
5. Viết Unit Test cho Service và Controller Slice Test.
6. Chạy `mvn test -pl services/[identity]` và `mvn checkstyle:check -pl services/[identity]` đảm bảo sạch lỗi trước khi hoàn tất.
```

---

## 3. Quy chuẩn Phân lớp Backend

Mỗi endpoint phải tuân theo cấu trúc phân lớp đồng nhất:

```text
services/<service-name>/src/main/java/com/tickeasy/<service-name>/
├── controller/          # REST Controller (@RestController, @RequestMapping)
│                        # Trả về ResponseEntity<ApiResponse<T>>
├── model/
│   ├── dto/             # Data Transfer Objects
│   │   ├── request/     # Input DTOs (có validation annotations)
│   │   └── response/    # Output DTOs
│   └── entity/          # JPA Entities (kế thừa AuditableEntity nếu có audit)
├── service/             # Interface định nghĩa contract nghiệp vụ
│   └── impl/            # Implementation, quản lý @Transactional
├── repository/          # Spring Data JPA Repository
└── exception/           # Custom exception và ErrorCode riêng nếu cần
```

---

## 4. Tham chiếu Golden Samples trong Codebase

| Thành phần | File mẫu tham chiếu |
|---|---|
| **REST Controller** | `services/identity/src/main/java/com/tickeasy/identity/controller/SessionController.java` |
| **Request DTO** | `services/identity/src/main/java/com/tickeasy/identity/model/dto/LoginRequest.java` |
| **Service Layer** | `services/identity/src/main/java/com/tickeasy/identity/service/impl/AuthServiceImpl.java` |
| **Unit Test (Service)** | `services/identity/src/test/java/com/tickeasy/identity/service/AuthServiceTest.java` |
| **Slice Test (Controller)** | `services/identity/src/test/java/com/tickeasy/identity/controller/SessionControllerTest.java` |
