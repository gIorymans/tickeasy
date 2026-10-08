# Tài liệu Database - Identity Service

## 1. Tổng quan
* **Mục đích:** Identity Service chịu trách nhiệm quản lý định danh người dùng (Accounts), xác thực (Authentication), phân quyền (RBAC), quản lý hồ sơ Ban tổ chức (Organizations/Legal Profiles) và các tiến trình đăng ký/duyệt hồ sơ KYC.
* **Nhóm bảng chính:**
  - Nhóm Tài khoản & Xác thực (accounts, auth_sessions, ...)
  - Nhóm Tổ chức & Hồ sơ Pháp lý (organizations, legal_profiles, organizer_applications, ...)
  - Nhóm Phân quyền RBAC (roles, permissions, organization_memberships, ...)
  - Nhóm Hệ thống (outbox_events, inbox_events, system_parameters, audit_logs)

## 2. Quan hệ giữa các bảng
* **Cách đọc:** Bắt đầu từ bảng trung tâm `accounts` (người dùng hệ thống), sau đó rẽ nhánh sang `organizations` (thực thể ban tổ chức) thông qua `organization_memberships`. Các quy trình như `organizer_applications` là luồng nghiệp vụ tạo ra `organizations`.
* **UUID ngoại lai (External References):** Các field như `event_id` trong `event_staff_assignments` hay `ref_events` là UUID trỏ sang service khác (Catalog), không tạo FK cross-service.
* **Khóa ngoại nội bộ (Internal FK):** Được thể hiện bằng toán tử `>` hoặc `-` trong DBML (VD: `account_auth_providers.account_id` > `accounts.id`).

## 3. Giải thích từng bảng
### Bảng `accounts`
**Mục đích:** Quản lý thông tin tài khoản người dùng cơ bản.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `email` | `varchar` | Có | Địa chỉ email |
| `email_verified_at` | `timestamptz` | Có | Thời điểm ghi nhận email_verified |
| `password_hash` | `varchar` | Có | Dữ liệu đã được mã hóa/băm bảo mật |
| `display_name` | `varchar` | Có | Tên hiển thị |
| `full_name` | `varchar` | Có | Tên hiển thị |
| `phone_enc` | `varchar` | Có | Dữ liệu đã được mã hóa/băm bảo mật |
| `phone_verified_at` | `timestamptz` | Có | Thời điểm ghi nhận phone_verified |
| `locale` | `varchar` | Có | Thông tin dữ liệu (chuỗi/số) |
| `status` | `varchar` | Có | Trạng thái vòng đời (Sử dụng Enum) |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |
| `anonymized_at` | `timestamptz` | Có | Thời điểm ghi nhận anonymized |

### Bảng `account_auth_providers`
**Mục đích:** Lưu thông tin đăng nhập qua bên thứ 3 (Google, Facebook...).

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `account_id` | `uuid` | Không | ID Tài khoản người dùng |
| `provider` | `varchar` | Có | Thông tin dữ liệu (chuỗi/số) |
| `provider_user_id` | `varchar` | Có | ID người dùng trả về từ Provider (Google/Facebook) |

### Bảng `platform_staff`
**Mục đích:** Quản lý nhân viên/quản trị viên của nền tảng.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `account_id` | `uuid` | Không | ID Tài khoản người dùng |
| `status` | `varchar` | Không | Trạng thái vòng đời (Sử dụng Enum) |
| `joined_at` | `timestamptz` | Có | Thời điểm ghi nhận joined |
| `left_at` | `timestamptz` | Có | Thời điểm ghi nhận left |

### Bảng `platform_staff_roles`
**Mục đích:** Phân quyền cho nhân viên nền tảng.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `account_id` | `uuid` | Không | ID Tài khoản người dùng |
| `role_code` | `varchar` | Không | Mã định danh vai trò (Role) |

### Bảng `auth_sessions`
**Mục đích:** Quản lý phiên đăng nhập (refresh tokens).

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `account_id` | `uuid` | Không | ID Tài khoản người dùng |
| `refresh_token_hash` | `varchar` | Có | Dữ liệu đã được mã hóa/băm bảo mật |
| `device_info` | `varchar` | Có | Thông tin dữ liệu (chuỗi/số) |
| `ip` | `varchar` | Có | Thông tin dữ liệu (chuỗi/số) |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |
| `expires_at` | `timestamptz` | Có | Thời điểm ghi nhận expires |
| `revoked_at` | `timestamptz` | Có | Thời điểm ghi nhận revoked |
| `revoked_reason` | `varchar` | Có | Lý do / Nguyên nhân |

### Bảng `legal_documents`
**Mục đích:** Lưu trữ các văn bản pháp lý, điều khoản sử dụng.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `doc_type` | `varchar` | Có | Loại giấy tờ/văn bản (VD: CMND, CCCD, Điều khoản) |
| `version` | `varchar` | Có | Phiên bản dữ liệu |
| `published_at` | `timestamptz` | Có | Thời điểm ghi nhận published |
| `content_key` | `varchar` | Có | Thông tin dữ liệu (chuỗi/số) |

### Bảng `consent_records`
**Mục đích:** Ghi nhận sự đồng ý của user với các văn bản pháp lý.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `account_id` | `uuid` | Không | ID Tài khoản người dùng |
| `legal_document_id` | `uuid` | Không | ID của Tài liệu pháp lý |
| `org_id` | `uuid` | Có | ID Ban tổ chức |
| `accepted_at` | `timestamptz` | Có | Thời điểm ghi nhận accepted |
| `ip` | `varchar` | Có | Thông tin dữ liệu (chuỗi/số) |

### Bảng `account_status_history`
**Mục đích:** Lịch sử thay đổi trạng thái của account.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `account_id` | `uuid` | Không | ID Tài khoản người dùng |
| `from_status` | `varchar` | Có | Trạng thái trước khi thay đổi |
| `to_status` | `varchar` | Có | Trạng thái sau khi thay đổi |
| `reason` | `varchar` | Có | Lý do thay đổi/thực hiện |
| `admin_id` | `uuid` | Có | ID Admin nền tảng thực hiện thay đổi |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |

### Bảng `account_deletion_requests`
**Mục đích:** Yêu cầu xóa/ẩn danh tài khoản của user.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `account_id` | `uuid` | Không | ID Tài khoản người dùng |
| `status` | `varchar` | Có | Trạng thái vòng đời (Sử dụng Enum) |
| `blocked_reason_code` | `varchar` | Có | Lý do / Nguyên nhân |
| `requested_at` | `timestamptz` | Có | Thời điểm ghi nhận requested |
| `completed_at` | `timestamptz` | Có | Thời điểm ghi nhận completed |

### Bảng `banks`
**Mục đích:** Danh mục ngân hàng.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `code` | `varchar` | Không | Mã định danh duy nhất |
| `name` | `varchar` | Có | Tên hiển thị |

### Bảng `roles`
**Mục đích:** Danh mục các vai trò (roles).

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `code` | `varchar` | Không | Mã định danh duy nhất |
| `name` | `varchar` | Có | Tên hiển thị |
| `scope` | `varchar` | Có | Thông tin dữ liệu (chuỗi/số) |

### Bảng `permissions`
**Mục đích:** Danh mục các quyền (permissions).

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `code` | `varchar` | Không | Mã định danh duy nhất |
| `module` | `varchar` | Không | Thông tin dữ liệu (chuỗi/số) |
| `description` | `varchar` | Không | Mô tả chi tiết / Ghi chú |

### Bảng `role_permissions`
**Mục đích:** Bảng mapping giữa Role và Permission.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `role_code` | `varchar` | Không | Mã định danh vai trò (Role) |
| `permission_code` | `varchar` | Không | Mã định danh quyền (Permission) |

### Bảng `rejection_reasons`
**Mục đích:** Danh mục các lý do từ chối hồ sơ.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `code` | `varchar` | Không | Mã định danh duy nhất |
| `name` | `varchar` | Có | Tên hiển thị |

### Bảng `legal_profiles`
**Mục đích:** Hồ sơ pháp lý của tổ chức/cá nhân tổ chức sự kiện.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `org_type` | `varchar` | Có | Loại hình tổ chức (Cá nhân / Doanh nghiệp) |
| `legal_name` | `varchar` | Có | Tên pháp lý đầy đủ |
| `tax_code` | `varchar` | Có | Mã số thuế |
| `address` | `varchar` | Có | Địa chỉ liên hệ/trụ sở |
| `legal_rep_name` | `varchar` | Có | Tên người đại diện pháp luật |
| `legal_rep_id_enc` | `varchar` | Có | Số Căn cước công dân của người đại diện (Mã hóa) |
| `contact_email` | `varchar` | Có | Email liên hệ |
| `contact_phone_enc` | `varchar` | Có | Dữ liệu đã được mã hóa/băm bảo mật |
| `bank_code` | `varchar` | Không | Mã ngân hàng (BIC/BIN) |
| `bank_account_no_enc` | `varchar` | Có | Dữ liệu đã được mã hóa/băm bảo mật |
| `bank_account_holder` | `varchar` | Có | Tên chủ tài khoản ngân hàng |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |

### Bảng `legal_profile_documents`
**Mục đích:** Giấy tờ/tài liệu đính kèm hồ sơ pháp lý.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `legal_profile_id` | `uuid` | Không | ID của Hồ sơ pháp lý |
| `doc_type` | `varchar` | Có | Loại giấy tờ/văn bản (VD: CMND, CCCD, Điều khoản) |
| `object_key` | `varchar` | Có | Đường dẫn / Khóa lưu trữ file tài liệu |
| `expires_on` | `timestamptz` | Có | Ngày ghi nhận expires |

### Bảng `organizations`
**Mục đích:** Thông tin tổ chức (Ban tổ chức sự kiện).

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `current_legal_profile_id` | `uuid` | Không | ID của Hồ sơ pháp lý đang áp dụng hiện hành |
| `display_name` | `varchar` | Có | Tên hiển thị |
| `logo_key` | `varchar` | Có | Đường dẫn / Khóa lưu trữ ảnh logo |
| `description` | `varchar` | Có | Mô tả chi tiết / Ghi chú |
| `contact_email` | `varchar` | Có | Email liên hệ |
| `contact_phone` | `varchar` | Có | Số điện thoại liên hệ |
| `status` | `varchar` | Có | Trạng thái vòng đời (Sử dụng Enum) |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |

### Bảng `organizer_applications`
**Mục đích:** Đơn đăng ký trở thành Ban tổ chức.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `applicant_account_id` | `uuid` | Không | ID Tài khoản người nộp đơn |
| `legal_profile_id` | `uuid` | Không | ID của Hồ sơ pháp lý |
| `org_display_name` | `varchar` | Có | Tên hiển thị của tổ chức |
| `status` | `varchar` | Có | Trạng thái vòng đời (Sử dụng Enum) |
| `assigned_admin_id` | `uuid` | Không | ID Admin được giao duyệt đơn |
| `submitted_at` | `timestamptz` | Có | Thời điểm ghi nhận submitted |
| `sla_due_at` | `timestamptz` | Có | Thời điểm ghi nhận sla_due |
| `need_info_deadline_at` | `timestamptz` | Có | Thời điểm ghi nhận need_info_deadline |
| `rejection_reason_code` | `varchar` | Không | Mã lý do từ chối (tham chiếu) |
| `rejection_note` | `varchar` | Có | Ghi chú chi tiết lý do từ chối |
| `resulting_org_id` | `uuid` | Có | ID Tổ chức được sinh ra (nếu duyệt thành công) |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |

### Bảng `application_info_requests`
**Mục đích:** Yêu cầu bổ sung thông tin cho đơn đăng ký BTC.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `application_id` | `uuid` | Không | ID Đơn đăng ký Ban tổ chức |
| `field_key` | `varchar` | Có | Tên trường dữ liệu cần bổ sung |
| `note` | `varchar` | Có | Ghi chú bổ sung |
| `resolved_at` | `timestamptz` | Có | Thời điểm ghi nhận resolved |

### Bảng `application_status_history`
**Mục đích:** Lịch sử trạng thái đơn đăng ký BTC.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `application_id` | `uuid` | Không | ID Đơn đăng ký Ban tổ chức |
| `from_status` | `varchar` | Có | Trạng thái trước khi thay đổi |
| `to_status` | `varchar` | Có | Trạng thái sau khi thay đổi |
| `actor_id` | `uuid` | Có | ID người thực hiện hành động |
| `note` | `varchar` | Có | Ghi chú bổ sung |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |

### Bảng `legal_change_requests`
**Mục đích:** Yêu cầu thay đổi hồ sơ pháp lý của tổ chức hiện tại.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `org_id` | `uuid` | Không | ID Ban tổ chức |
| `requested_by_account_id` | `uuid` | Không | ID Tài khoản người yêu cầu thay đổi |
| `new_legal_profile_id` | `uuid` | Có | ID Hồ sơ pháp lý mới sẽ thay thế |
| `status` | `varchar` | Có | Trạng thái vòng đời (Sử dụng Enum) |
| `assigned_admin_id` | `uuid` | Có | ID Admin được giao duyệt đơn |
| `otp_verified_at` | `timestamptz` | Có | Thời điểm ghi nhận otp_verified |
| `submitted_at` | `timestamptz` | Có | Thời điểm ghi nhận submitted |
| `decided_at` | `timestamptz` | Có | Thời điểm ghi nhận decided |

### Bảng `organization_memberships`
**Mục đích:** Thành viên thuộc tổ chức (BTC).

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `org_id` | `uuid` | Không | ID Ban tổ chức |
| `account_id` | `uuid` | Không | ID Tài khoản người dùng |
| `role_code` | `varchar` | Không | Mã định danh vai trò (Role) |
| `is_representative` | `boolean` | Có | Cờ đánh dấu người đại diện (Boolean) |
| `status` | `varchar` | Có | Trạng thái vòng đời (Sử dụng Enum) |
| `joined_at` | `timestamptz` | Có | Thời điểm ghi nhận joined |
| `left_at` | `timestamptz` | Có | Thời điểm ghi nhận left |

### Bảng `organization_invitations`
**Mục đích:** Lời mời tham gia tổ chức.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `org_id` | `uuid` | Không | ID Ban tổ chức |
| `email` | `varchar` | Có | Địa chỉ email |
| `role_code` | `varchar` | Không | Mã định danh vai trò (Role) |
| `invited_by_membership_id` | `uuid` | Không | ID Thành viên đã gửi lời mời |
| `token_hash` | `varchar` | Có | Dữ liệu đã được mã hóa/băm bảo mật |
| `status` | `varchar` | Có | Trạng thái vòng đời (Sử dụng Enum) |
| `expires_at` | `timestamptz` | Có | Thời điểm ghi nhận expires |
| `accepted_account_id` | `uuid` | Không | ID Tài khoản đã chấp nhận lời mời |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |

### Bảng `event_staff_assignments`
**Mục đích:** Phân công nhân viên của tổ chức vào sự kiện cụ thể.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `membership_id` | `uuid` | Không | ID Thành viên của Ban tổ chức |
| `event_id` | `uuid` | Không | ID Sự kiện (Tham chiếu Catalog) |
| `assigned_by_membership_id` | `uuid` | Không | ID Thành viên đã cấp quyền |
| `assigned_at` | `timestamptz` | Có | Thời điểm ghi nhận assigned |

### Bảng `representative_transfers`
**Mục đích:** Yêu cầu chuyển đổi người đại diện hợp pháp của tổ chức.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `org_id` | `uuid` | Không | ID Ban tổ chức |
| `from_membership_id` | `uuid` | Không | ID Thành viên chuyển giao quyền lực |
| `to_membership_id` | `uuid` | Không | ID Thành viên nhận quyền chuyển giao |
| `status` | `varchar` | Có | Trạng thái vòng đời (Sử dụng Enum) |
| `from_otp_verified_at` | `timestamptz` | Có | Thời điểm ghi nhận from_otp_verified |
| `to_otp_verified_at` | `timestamptz` | Có | Thời điểm ghi nhận to_otp_verified |
| `to_contract_consent_id` | `uuid` | Không | ID Tài liệu hợp đồng đã ký |
| `legal_change_request_id` | `uuid` | Có | ID Yêu cầu thay đổi pháp lý |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |
| `completed_at` | `timestamptz` | Có | Thời điểm ghi nhận completed |

### Bảng `organization_status_history`
**Mục đích:** Lịch sử thay đổi trạng thái của tổ chức.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `org_id` | `uuid` | Không | ID Ban tổ chức |
| `from_status` | `varchar` | Có | Trạng thái trước khi thay đổi |
| `to_status` | `varchar` | Có | Trạng thái sau khi thay đổi |
| `reason` | `varchar` | Có | Lý do thay đổi/thực hiện |
| `admin_id` | `uuid` | Có | ID Admin nền tảng thực hiện thay đổi |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |

### Bảng `system_parameters`
**Mục đích:** Cấu hình tham số hệ thống.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `key` | `varchar` | Không | Khóa cấu hình (System Key) |
| `value` | `varchar` | Có | Giá trị cấu hình |
| `description` | `varchar` | Có | Mô tả chi tiết / Ghi chú |
| `updated_by` | `uuid` | Có | ID người cập nhật |
| `updated_at` | `timestamptz` | Có | Thời điểm cập nhật bản ghi |

### Bảng `ref_events`
**Mục đích:** Bảng tham chiếu (snapshot) sự kiện từ Catalog Service.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `event_id` | `uuid` | Không | ID Sự kiện (Tham chiếu Catalog) |
| `org_id` | `uuid` | Có | ID Ban tổ chức |
| `status` | `varchar` | Có | Trạng thái vòng đời (Sử dụng Enum) |
| `name` | `varchar` | Có | Tên hiển thị |

### Bảng `outbox_events`
**Mục đích:** Bảng Outbox pattern để gửi event ra Message Broker.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `aggregate_type` | `varchar` | Có | Loại Aggregate Root (VD: Order, Ticket) |
| `aggregate_id` | `uuid` | Có | ID của Domain Aggregate gốc |
| `event_type` | `varchar` | Có | Loại event |
| `payload` | `jsonb` | Có | Dữ liệu JSON của event |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |
| `published_at` | `timestamptz` | Có | Thời điểm ghi nhận published |

### Bảng `inbox_events`
**Mục đích:** Bảng Inbox pattern để chống xử lý lặp event.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `consumer` | `varchar` | Không | Tên service hoặc worker tiêu thụ event |
| `event_id` | `uuid` | Không | ID Sự kiện (Tham chiếu Catalog) |
| `received_at` | `timestamptz` | Có | Thời điểm ghi nhận received |

### Bảng `audit_logs`
**Mục đích:** Lưu vết lịch sử thay đổi quan trọng.

| Field | Type | Nullable | Ý nghĩa |
|-------|------|----------|---------|
| `id` | `uuid` | Không | Khóa chính (Primary Key) |
| `actor_type` | `varchar` | Có | Loại chủ thể thực hiện hành động (User, System) |
| `actor_id` | `uuid` | Có | ID người thực hiện hành động |
| `action` | `varchar` | Có | Hành động được thực hiện (CREATE, UPDATE, DELETE) |
| `object_type` | `varchar` | Có | Loại đối tượng bị tác động |
| `object_id` | `uuid` | Có | ID đối tượng bị tác động |
| `before` | `jsonb` | Có | Dữ liệu trước khi thay đổi (JSON) |
| `after` | `jsonb` | Có | Dữ liệu sau khi thay đổi (JSON) |
| `reason` | `varchar` | Có | Lý do thay đổi/thực hiện |
| `source` | `varchar` | Có | Nguồn gốc phát sinh (IP, Device, Service) |
| `correlation_id` | `varchar` | Có | ID để Trace log giữa các microservices |
| `created_at` | `timestamptz` | Có | Thời điểm tạo bản ghi |

## 4. State / Status / Type

Dưới đây là các State Machine được định nghĩa chặt chẽ trong DBML thông qua kiểu Enum, bao gồm vòng đời và luồng chuyển đổi trạng thái của từng đối tượng:

### 4.1. Trạng thái Tài khoản (`account_status`)
- **Các trạng thái:** `IN_ACTIVE`, `ACTIVE`, `LOCKED`, `DELETED`
- **Bắt đầu:** `IN_ACTIVE` (Tài khoản vừa khởi tạo, chờ xác thực email/SĐT) hoặc `ACTIVE` (Nếu đăng nhập lần đầu qua Google/Facebook).
- **Luồng chuyển đổi:**
  - `IN_ACTIVE` ➔ `ACTIVE`: Người dùng xác thực tài khoản thành công.
  - `ACTIVE` ➔ `LOCKED`: Admin khóa tài khoản (lưu lý do vào `account_status_history`), mọi phiên đăng nhập sẽ bị thu hồi.
  - `LOCKED` ➔ `ACTIVE`: Admin mở khóa tài khoản.
  - `ACTIVE` / `IN_ACTIVE` / `LOCKED` ➔ `DELETED`: Tài khoản bị xóa (sau khi hoàn tất quy trình xóa và ẩn danh hóa dữ liệu).
- **Kết thúc:** `DELETED`.

### 4.2. Trạng thái Đơn đăng ký BTC (`application_status`)
- **Các trạng thái:** `PENDING`, `REVIEWING`, `NEED_INFO`, `APPROVED`, `REJECTED`
- **Bắt đầu:** `PENDING` (User vừa nộp đơn kèm hồ sơ pháp lý).
- **Luồng chuyển đổi:**
  - `PENDING` ➔ `REVIEWING`: Admin bắt đầu tiếp nhận và kiểm tra hồ sơ.
  - `REVIEWING` ➔ `NEED_INFO`: Admin phát hiện thiếu sót, yêu cầu bổ sung thông tin (lưu chi tiết vào `application_info_requests`).
  - `NEED_INFO` ➔ `REVIEWING`: User cập nhật thông tin và nộp lại.
  - `REVIEWING` ➔ `REJECTED`: Hồ sơ không hợp lệ và bị từ chối vĩnh viễn (lưu mã từ chối vào `rejection_reason_code`).
  - `REVIEWING` ➔ `APPROVED`: Hồ sơ hợp lệ. Trạng thái này tự động kích hoạt tiến trình sinh ra dữ liệu trong bảng `organizations`.
- **Kết thúc:** `APPROVED` hoặc `REJECTED`.

### 4.3. Trạng thái Tổ chức / Ban Tổ Chức (`organization_status`)
- **Các trạng thái:** `ACTIVE`, `LOCKED`, `DELETED`
- **Bắt đầu:** `ACTIVE` (Được cấp ngay sau khi đơn đăng ký BTC chuyển sang `APPROVED`).
- **Luồng chuyển đổi:**
  - `ACTIVE` ➔ `LOCKED`: Admin khóa tổ chức do vi phạm chính sách hoặc nợ tiền nền tảng.
  - `LOCKED` ➔ `ACTIVE`: Admin mở khóa sau khi giải quyết xong vi phạm/nợ.
  - `ACTIVE` / `LOCKED` ➔ `DELETED`: Tổ chức ngừng hoạt động, giải thể.
- **Kết thúc:** `DELETED`.

### 4.4. Trạng thái Yêu cầu xóa tài khoản (`account_deletion_status`)
- **Các trạng thái:** `PENDING`, `BLOCKED`, `COMPLETED`
- **Bắt đầu:** `PENDING` (User gửi yêu cầu xóa tài khoản).
- **Luồng chuyển đổi:**
  - `PENDING` ➔ `BLOCKED`: Yêu cầu bị chặn (VD: user vẫn còn nợ chưa quyết toán, hoặc còn vé sự kiện sắp diễn ra).
  - `BLOCKED` ➔ `PENDING`: User giải quyết xong các rào cản, yêu cầu tiếp tục được xử lý.
  - `PENDING` ➔ `COMPLETED`: Đã xóa và ẩn danh hóa (anonymize) dữ liệu thành công.

### 4.5. Trạng thái Lời mời vào Tổ chức (`invitation_status`)
- **Các trạng thái:** `PENDING`, `ACCEPTED`, `EXPIRED`, `CANCELLED`
- **Bắt đầu:** `PENDING` (Lời mời kèm token_hash vừa được tạo và gửi qua email).
- **Luồng chuyển đổi:**
  - `PENDING` ➔ `ACCEPTED`: Người được mời click link xác nhận và tạo tài khoản thành công. (Sinh ra bản ghi ở `organization_memberships`).
  - `PENDING` ➔ `EXPIRED`: Quá thời hạn hiệu lực của lời mời (VD: 7 ngày).
  - `PENDING` ➔ `CANCELLED`: Admin/Chủ tổ chức chủ động thu hồi lời mời.

### 4.6. Trạng thái Yêu cầu đổi người đại diện (`transfer_status`)
- **Các trạng thái:** `PENDING`, `COMPLETED`, `CANCELLED`
- **Bắt đầu:** `PENDING` (Chủ tổ chức tạo yêu cầu chuyển nhượng quyền đại diện pháp luật cho người khác).
- **Luồng chuyển đổi:**
  - `PENDING` ➔ `COMPLETED`: Hai bên (người cũ và người mới) xác thực OTP và ký kết thỏa thuận thành công. Vai trò được chuyển giao.
  - `PENDING` ➔ `CANCELLED`: Một bên từ chối xác thực hoặc yêu cầu bị hủy bỏ.

### 4.7. Trạng thái Yêu cầu cập nhật hồ sơ pháp lý (`legal_change_status`)
- **Các trạng thái:** `PENDING`, `APPROVED`, `REJECTED`
- **Bắt đầu:** `PENDING` (Tổ chức nộp hồ sơ yêu cầu cập nhật thông tin pháp lý/số tài khoản ngân hàng).
- **Luồng chuyển đổi:**
  - `PENDING` ➔ `APPROVED`: Admin duyệt. Hồ sơ pháp lý mới sẽ đè lên hồ sơ hiện tại.
  - `PENDING` ➔ `REJECTED`: Admin từ chối do giấy tờ chứng minh không hợp lệ.

### 4.8. Trạng thái Thành viên / Nhân viên nền tảng (`membership_status`, `platform_staff_status`)
- **Các trạng thái:** `ACTIVE`, `IN_ACTIVE`
- **Bắt đầu:** `ACTIVE` (Khi được thêm vào hệ thống).
- **Luồng chuyển đổi:** 
  - `ACTIVE` ➔ `IN_ACTIVE` và ngược lại. Đây là hai trạng thái bật/tắt (Toggle) quản lý quyền truy cập. Nếu chuyển sang `IN_ACTIVE`, nhân viên sẽ bị tước quyền thao tác nghiệp vụ, đóng vai trò như việc khóa/tạm ngưng hoạt động mà không cần xóa vật lý dữ liệu lịch sử.


## 5. Flow chính
```text
accounts (User đăng ký)
   ↓
organizer_applications (Nộp đơn làm BTC kèm legal_profiles)
   ↓
organizations (Đơn được duyệt, tạo Tổ chức)
   ↓
organization_memberships (Tạo quyền thành viên)
```
- Người dùng tạo `accounts`.
- Gửi `organizer_applications` kèm hồ sơ pháp lý.
- Khi ứng tuyển được duyệt, hệ thống sinh ra `organizations` và cấp quyền cho user vào `organization_memberships`.

## 6. Tóm tắt

| Table | Mục đích |
|-------|----------|
| `accounts` | Quản lý thông tin tài khoản người dùng cơ bản. |
| `account_auth_providers` | Lưu thông tin đăng nhập qua bên thứ 3 (Google, Facebook...). |
| `platform_staff` | Quản lý nhân viên/quản trị viên của nền tảng. |
| `platform_staff_roles` | Phân quyền cho nhân viên nền tảng. |
| `auth_sessions` | Quản lý phiên đăng nhập (refresh tokens). |
| `legal_documents` | Lưu trữ các văn bản pháp lý, điều khoản sử dụng. |
| `consent_records` | Ghi nhận sự đồng ý của user với các văn bản pháp lý. |
| `account_status_history` | Lịch sử thay đổi trạng thái của account. |
| `account_deletion_requests` | Yêu cầu xóa/ẩn danh tài khoản của user. |
| `banks` | Danh mục ngân hàng. |
| `roles` | Danh mục các vai trò (roles). |
| `permissions` | Danh mục các quyền (permissions). |
| `role_permissions` | Bảng mapping giữa Role và Permission. |
| `rejection_reasons` | Danh mục các lý do từ chối hồ sơ. |
| `legal_profiles` | Hồ sơ pháp lý của tổ chức/cá nhân tổ chức sự kiện. |
| `legal_profile_documents` | Giấy tờ/tài liệu đính kèm hồ sơ pháp lý. |
| `organizations` | Thông tin tổ chức (Ban tổ chức sự kiện). |
| `organizer_applications` | Đơn đăng ký trở thành Ban tổ chức. |
| `application_info_requests` | Yêu cầu bổ sung thông tin cho đơn đăng ký BTC. |
| `application_status_history` | Lịch sử trạng thái đơn đăng ký BTC. |
| `legal_change_requests` | Yêu cầu thay đổi hồ sơ pháp lý của tổ chức hiện tại. |
| `organization_memberships` | Thành viên thuộc tổ chức (BTC). |
| `organization_invitations` | Lời mời tham gia tổ chức. |
| `event_staff_assignments` | Phân công nhân viên của tổ chức vào sự kiện cụ thể. |
| `representative_transfers` | Yêu cầu chuyển đổi người đại diện hợp pháp của tổ chức. |
| `organization_status_history` | Lịch sử thay đổi trạng thái của tổ chức. |
| `system_parameters` | Cấu hình tham số hệ thống. |
| `ref_events` | Bảng tham chiếu (snapshot) sự kiện từ Catalog Service. |
| `outbox_events` | Bảng Outbox pattern để gửi event ra Message Broker. |
| `inbox_events` | Bảng Inbox pattern để chống xử lý lặp event. |
| `audit_logs` | Lưu vết lịch sử thay đổi quan trọng. |
