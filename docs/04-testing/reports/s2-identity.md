# Báo cáo kiểm thử: Identity Service - Sprint 2

> Kết quả unit test và integration test theo checklist Sprint 2 của Identity: phân quyền theo vai trò (NFR06), lời mời nhân sự, claim và duyệt hồ sơ BTC và thay đổi pháp lý, phân quyền qua Gateway.

---

## 1. Thông tin chung

| Mục | Giá trị |
|---|---|
| Ngày tạo báo cáo | 2026-11-14 |
| Ngày chạy test | 2026-11-14 |
| Sprint | Sprint 2 |
| Người thực hiện | Claude Code (coding agent) |
| Phạm vi | Identity Service: phân quyền tổ chức và Quản lý nền tảng, lời mời, claim/approve hồ sơ BTC (16-22) và thay đổi pháp lý (23-29), outbox lên Kafka; Gateway: xác thực JWT và chặn header danh tính giả |
| Phiên bản | Branch `feat/identity-admin-organization-changes`, commit `758ad2a` cộng các thay đổi test trong báo cáo này (chưa commit) |
| Môi trường | Local Windows 11, JDK 21.0.12, Maven 3.9.15, Docker Engine 29.4.1. Integration test chạy container `postgres:17`, `redis:7-alpine`, `apache/kafka:3.9.1` qua Testcontainers. Ca qua Gateway chạy identity (8081) và api-gateway (8080) bằng `run.ps1` trên hạ tầng `tickeasy-infra-*` |

---

## 2. Phương thức và công cụ

| Loại test | Phương thức | Công cụ | Đối tượng |
|---|---|---|---|
| Unit | Gọi service thật, mock repository và phụ thuộc ngoài | JUnit 5 (parameterized, nested), Mockito, AssertJ | `OrganizationServiceImpl`, `OrganizationMemberServiceImpl`, `OrganizationInvitationServiceImpl`, `PlatformStaffServiceImpl`, `AdminOrganizerApplicationServiceImpl`, `AdminOrganizationChangeRequestServiceImpl` |
| Integration | Chạy Identity với PostgreSQL (Flyway V001-V009), Redis và Kafka thật trong container; gọi service và HTTP | Spring Boot Test, Testcontainers, TestRestTemplate, Kafka consumer, Awaitility | Claim đồng thời, approve và outbox, envelope trên Kafka, ma trận vai trò qua HTTP |
| Integration qua Gateway | Đăng nhập lấy JWT thật, gọi API qua Gateway đang chạy | Python 3 (thư viện chuẩn), [kịch bản](../scripts/s2-identity-authz-case.md) | JWT, header danh tính giả, ma trận vai trò |

Cách chạy:

```bash
mvn -pl services/identity test
mvn -pl services/identity -Ppersistence-validation test -Dtest='*IT'
python docs/04-testing/scripts/run-s2-identity-authz.py
```

`mvn test` mặc định không chạy lớp `*IT`. Profile `persistence-validation` ép `-Dapi.version=1.44` vì Docker Engine 29 không còn nhận API 1.32 mà Testcontainers dùng mặc định.

---

## 3. Kết quả unit, integration, end to end

| Loại test | Tổng ca | Đạt | Lỗi | Bỏ qua | Coverage | Thời gian chạy |
|---|---|---|---|---|---|---|
| Unit (toàn bộ Identity) | 179 | 179 | 0 | 0 | Không đo (chưa cấu hình JaCoCo) | 12 s (cả lệnh Maven) |
| Unit mới của Sprint 2 | 80 | 80 | 0 | 0 | | |
| Integration (toàn bộ Identity) | 52 | 52 | 0 | 0 | Không đo | 43 s (gồm khởi động 3 container); chạy 3 lần liên tiếp đều 52/52 |
| Integration mới của Sprint 2 | 47 | 47 | 0 | 0 | | |
| Integration qua Gateway | 23 | 23 | 0 | 0 | | dưới 5 s |

**3.1. Đối chiếu checklist Sprint 2**

| Mục checklist | Test | Số ca | Kết quả |
|---|---|---|---|
| Unit: ma trận phân quyền theo vai trò trong tổ chức và vai trò nhân sự nền tảng (NFR06) | `OrganizationPermissionMatrixTest`, `PlatformStaffAccessTest` | 44 + 19 | Đạt |
| Unit: lời mời hết hạn, đã thu hồi, người được mời đang thuộc tổ chức khác | `OrganizationInvitationValidationTest` | 17 | Đạt |
| Integration: claim hồ sơ BTC và thay đổi pháp lý, hai admin claim cùng lúc, chỉ một người thành công | `AdminReviewClaimConcurrencyIT` | 10 vòng mỗi lần chạy | Đạt |
| Integration: approve hồ sơ BTC và thay đổi pháp lý, trạng thái và outbox cùng transaction, event lên Kafka đúng schema | `AdminReviewApproveOutboxIT` | 4 | Đạt |
| Integration: phân quyền Gateway và Identity, mỗi vai trò chỉ gọi được API của mình | `RoleAuthorizationHttpIT`, `run-s2-identity-authz.py` | 33 + 23 | Đạt |
| Integration: Notification nhận trùng `event_id` chỉ gửi một email | Không thuộc phạm vi Identity | 0 | Chưa làm |

**3.2. Unit test**

- **`OrganizationPermissionMatrixTest` (44 ca).** 11 hành động × 4 vai trò (Người đại diện, Quản lý tổ chức, NV quản lý sự kiện, NV soát vé), bám đúng các dòng "Tổ chức" và "Nhân sự" của ma trận 6.2 cộng quyền riêng 6.3. Mỗi ca gọi service thật và chỉ chấm cổng phân quyền: bị chặn là `403 ERR_FORBIDDEN` hoặc `ORG_REPRESENTATIVE_REQUIRED`. Các hành động:
  - Sửa thông tin hiển thị, xem pháp lý: Quản lý được, hai vai trò nhân viên bị chặn.
  - Yêu cầu đổi pháp lý, chuyển tư cách Người đại diện, yêu cầu đóng tổ chức: chỉ Người đại diện.
  - Xem thành viên: Quản lý và NV quản lý sự kiện được, NV soát vé bị chặn.
  - Mời, đổi vai trò, gỡ nhân viên: chỉ Quản lý.
  - Hạ vai trò hoặc gỡ một Quản lý khác: chỉ Người đại diện.

  Đã kiểm chứng test bắt được lỗi: đảo 2 kỳ vọng thì đúng 2 ca báo đỏ. Luồng thành công đầy đủ đã có ở `OrganizationServiceTest`.
- **`PlatformStaffAccessTest` (19 ca).**
  - 5 ca cho `requireActiveStaff`: tài khoản hoạt động có vai trò PLATFORM được vào; không có vai trò, chỉ có vai trò phạm vi ORGANIZATION, tài khoản bị khóa nhưng còn dòng vai trò, hoặc tài khoản không tồn tại đều bị chặn `IDENTITY_PLATFORM_STAFF_REQUIRED`.
  - 14 ca cho 7 API duyệt hồ sơ BTC và 7 API duyệt thay đổi pháp lý: người không phải nhân sự nền tảng bị chặn trước khi đọc hay ghi bất kỳ repository, outbox hay nhật ký nào.
- **`OrganizationInvitationValidationTest` (17 ca).**
  - *Hết hạn:* chấp nhận đúng hoặc sau thời điểm hết hạn trả `ORG_INVITATION_EXPIRED` và không tạo membership; từ chối lời mời hết hạn; gửi lại lời mời còn hạn trả `ORG_INVITATION_NOT_EXPIRED`; tạo lời mời mới khi đang có lời mời mở trả `ORG_INVITATION_ALREADY_PENDING` và không ghi outbox.
  - *Thu hồi:* chấp nhận, từ chối, gửi lại hoặc thu hồi lần hai đều trả `ORG_INVITATION_REVOKED`, kể cả khi lời mời đã thu hồi cũng đã hết hạn; lời mời đã chấp nhận trả `ORG_INVITATION_ALREADY_RESPONDED`.
  - *Thuộc tổ chức khác:* chấp nhận hoặc được mời khi đang là thành viên tổ chức khác trả `ORG_INVITATION_ACCOUNT_IN_ORGANIZATION`, không tạo membership và không gửi email. Hai lời mời được chấp nhận cùng lúc thì unique index `ux_memberships_account_active` chặn bản ghi thứ hai và trả đúng mã này.
  - *Khác:* Quản lý nền tảng không được nhận lời mời; tài khoản khác email bị chặn `ORG_INVITATION_EMAIL_MISMATCH`; ca hợp lệ tham gia đúng vai trò được mời.

**3.3. Integration test**

- **`AdminReviewClaimConcurrencyIT` (2 × `@RepeatedTest(5)`).** Mỗi vòng tạo một hồ sơ hoặc một yêu cầu thay đổi mới, rồi thả cùng lúc 8 lời gọi `claim` (4 của mỗi admin) bằng `CountDownLatch` trên PostgreSQL thật. Kỳ vọng mỗi vòng:
  - Đúng một admin thắng; mọi lời gọi trùng của người thắng (bấm đúp) cũng trả thành công.
  - Mọi lời gọi của người thua trả `ADMIN_ORG_APP_ALREADY_CLAIMED` hoặc `ADMIN_ORG_CHANGE_ALREADY_CLAIMED`.
  - `claimed_by` là người thắng, `version` tăng đúng 1, nhật ký có đúng một mục `CLAIMED`.

  Qua 3 lần chạy (30 vòng) không có vòng nào sai.
- **`AdminReviewApproveOutboxIT` (4 ca).**
  - *Duyệt hồ sơ BTC:* tổ chức chuyển `APPROVED`/`ACTIVE`, tạo membership Người đại diện, ghi outbox `ORGANIZATION_APPROVED` và nhật ký `APPROVED`.
  - *Duyệt thay đổi pháp lý:* tổ chức nhận ngân hàng và số tài khoản mới, ghi outbox `ORGANIZATION_LEGAL_CHANGE_APPROVED` có `managerEmails` gồm mọi Quản lý tổ chức (mục 3.5).
  - *Kiểm tra trên Kafka:* với cả hai event, consumer đọc topic `account-events` của container Kafka và xác nhận:
    - envelope có đúng 8 trường `event_id`, `event_type`, `event_version` = 1, `occurred_at`, `producer` = `identity-service`, `correlation_id`, `causation_id`, `payload`;
    - key là id aggregate; header `event_id` khớp id dòng outbox;
    - dòng outbox chuyển `PUBLISHED`;
    - event không chứa số tài khoản dù ở dạng gốc hay đã mã hóa.
  - *Rollback:* với cả hai loại, gọi `approve` trong một transaction rồi ném lỗi trước commit. Kết quả là trạng thái, membership, dữ liệu pháp lý, outbox và nhật ký đều không còn dấu vết.
- **`RoleAuthorizationHttpIT` (33 ca).** Gọi HTTP thật với header danh tính như Gateway chuyển xuống, cho 6 vai trò (thêm Quản lý nền tảng và người mua) trên các API tổ chức, nhân sự và admin. Ngoài ra kiểm tra header `X-User-Role: PLATFORM_ADMIN` giả không mở được khu vực admin (vai trò đọc từ database), và request thiếu danh tính bị 401.
- **`run-s2-identity-authz.py` (23 ca qua Gateway).**
  - 19 cặp (API, vai trò) dùng JWT thật đều đúng status và mã lỗi.
  - Không có token, token bị thay chữ ký, hoặc chỉ gửi header `X-User-Id` và `X-User-Role` giả của admin đều bị Gateway trả 401.
  - Token người mua kèm header giả của admin nhận 403 `IDENTITY_PLATFORM_STAFF_REQUIRED`, chứng tỏ Gateway đã xóa header giả.

**3.4. Ca lỗi**

Không phát hiện lỗi trong mã sản phẩm. Các lỗi dưới đây nằm ở hạ tầng integration test có sẵn từ Sprint 1. Chúng khiến IT chưa từng thực sự chạy, và đã được sửa trong sprint này:

| Mã ca | Mô tả | Nguyên nhân | Xử lý |
|---|---|---|---|
| IT-INFRA-01 | Mọi IT báo không tìm thấy Docker, và `@Testcontainers(disabledWithoutDocker = true)` khiến chúng bị bỏ qua âm thầm. Kết quả IT "đạt" trong báo cáo Sprint 1 thực chất là chưa chạy | Docker Engine 29 yêu cầu API ≥ 1.40, Testcontainers mặc định dùng 1.32 | Đã sửa: chạy IT qua profile `persistence-validation` (`-Dapi.version=1.44`); bỏ `disabledWithoutDocker` để thiếu Docker thì báo lỗi rõ |
| IT-INFRA-02 | Lớp IT thứ hai trở đi lỗi "connection refused" | Container khai báo `@Container static` ở lớp base bị dừng sau lớp đầu, trong khi context Spring được cache vẫn trỏ cổng cũ | Đã sửa: container singleton khởi động một lần cho cả lượt chạy |
| IT-INFRA-03 | Context Spring của IT không khởi động được | Thiếu bean `ObjectStorageService` vì MinIO tắt trong profile test | Đã sửa: `@MockitoBean ObjectStorageService` ở lớp base |
| IT-INFRA-04 | 3 IT của Sprint 1 lỗi `StaleObjectStateException` | Test tự gán `id` cho entity rồi `save()`, JPA coi là bản ghi tách rời và `merge` thất bại | Đã sửa: để JPA sinh id |
| IT-INFRA-05 | Ca outbox xóa tài khoản có thể chập chờn | Khẳng định `status = PENDING` ngay sau commit trong khi relay quét mỗi 500 ms | Đã sửa: chấp nhận `PENDING` hoặc `PUBLISHED` |
| IT-INFRA-06 | IT phát event vào Kafka dev của lập trình viên (`localhost:9094`) | Bootstrap server lấy từ `application.yml` | Đã sửa: thêm container Kafka vào lớp base |

---

## 4. Kết luận

- **Kết quả:** đạt cả 5 mục kiểm thử của Identity trong checklist Sprint 2: 179/179 unit, 52/52 integration (ổn định qua 3 lần chạy), 23/23 ca qua Gateway. NFR06 đạt ở cả hai lớp: Gateway chỉ chuyển danh tính đã xác minh, Identity quyết định quyền theo dữ liệu trong database.
- **Việc cần làm tiếp:**
  - Mục "Notification nhận trùng `event_id`" thuộc Notification Service, chưa có test.
  - Coverage chưa đo vì dự án chưa cấu hình JaCoCo.
  - Ma trận vai trò mới phủ phần Identity của mục 6.2 (Tổ chức, Nhân sự). Các dòng Sự kiện, Báo cáo, Check-in do Catalog, Analytics và Ticketing thực thi, cần kiểm thử ở báo cáo của các service đó.
- **Tài liệu đính kèm:** [kịch bản phân quyền qua Gateway](../scripts/s2-identity-authz-case.md), [seed](../scripts/seed-s2-identity-authz.sql), [script](../scripts/run-s2-identity-authz.py); báo cáo surefire trong `services/identity/target/surefire-reports` sau khi chạy lệnh ở mục 2.
