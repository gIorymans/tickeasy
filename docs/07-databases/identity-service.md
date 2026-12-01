# Thiết kế cơ sở dữ liệu Identity Service

> Tài liệu mô tả thiết kế cơ sở dữ liệu PostgreSQL cho Identity Service, bao gồm tài khoản người dùng, hồ sơ ban tổ chức, phân quyền vai trò (RBAC) và phân công nhân viên theo sự kiện.

---

## 1. Bảng/Collections tổng hợp

| Bảng/Collections | Trách nhiệm chính |
|---|---|
| `accounts` | Lưu trữ định danh người dùng và xác thực đăng nhập |
| `organizations` | Quản lý thông tin ban tổ chức, hồ sơ pháp lý và tài khoản nhận tiền |
| `roles` | Danh mục vai trò dùng chung cho hệ thống hoặc tạo riêng cho ban tổ chức |
| `permissions` | Danh mục toàn bộ quyền hạn chức năng trong hệ thống |
| `role_permissions` | Liên kết quyền hạn cho từng vai trò |
| `organization_memberships` | Xác định tư cách thành viên, chức vụ và trạng thái của nhân sự trong ban tổ chức |
| `platform_staff_roles` | Phân quyền cho nhân sự quản trị nền tảng Tickeasy |
| `event_staff_assignments` | Phân công nhân viên ban tổ chức phụ trách hoặc soát vé theo từng sự kiện |
| `system_parameters` | Tham số hệ thống nhóm duyệt hồ sơ & nhân sự (`review`) do admin cấu hình |
| `system_parameter_changes` | Nhật ký append-only lịch sử thay đổi tham số hệ thống của Identity |

---

## 2. Giải thích chi tiết các bảng / collection

**2.1. Bảng accounts**

Lưu tài khoản người dùng, mặc định mọi tài khoản có quyền của người mua vé.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `email` | varchar | Có | Email đăng nhập duy nhất |
| `password_hash` | varchar | Không | Mật khẩu băm (null nếu đăng nhập Google) |
| `google_id` | varchar | Không | Google OAuth ID, duy nhất |
| `display_name` | varchar | Không | Tên hiển thị người dùng |
| `full_name` | varchar | Không | Họ tên đầy đủ |
| `phone` | varchar | Không | Số điện thoại liên hệ |
| `avatar_key` | varchar | Không | Object key ảnh đại diện trên MinIO |
| `status` | account_status | Có | `ACTIVE`, `INACTIVE` |
| `terms_accepted_at` | timestamptz | Không | Thời điểm chấp thuận điều khoản nền tảng |
| `created_at` | timestamptz | Có | Thời điểm khởi tạo tài khoản |
| `updated_at` | timestamptz | Không | Thời điểm cập nhật gần nhất |

**2.2. Bảng organizations**

Lưu thông tin ban tổ chức cùng hồ sơ pháp lý, tài khoản nhận quyết toán và thỏa thuận phí riêng.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `owner_account_id` | uuid | Có | Khóa ngoại |
| `display_name` | varchar | Có | Tên hiển thị công khai của BTC |
| `logo_key` | varchar | Không | Object key ảnh logo trên MinIO |
| `description` | varchar | Không | Giới thiệu về BTC |
| `org_type` | varchar | Có | `INDIVIDUAL`, `BUSINESS` |
| `legal_name` | varchar | Có | Tên pháp lý cá nhân hoặc doanh nghiệp |
| `tax_code` | varchar | Không | Mã số thuế (bắt buộc đối với `BUSINESS`) |
| `address` | varchar | Không | Địa chỉ trụ sở hoặc liên hệ |
| `id_card_number_enc` | varchar | Không | Số CCCD người đại diện (đã mã hóa) |
| `id_card_front_key` | varchar | Không | Object key ảnh CCCD mặt trước |
| `id_card_back_key` | varchar | Không | Object key ảnh CCCD mặt sau |
| `business_license_key` | varchar | Không | Giấy phép kinh doanh (dành cho `BUSINESS`) |
| `bank_name` | varchar | Không | Tên ngân hàng nhận thanh toán |
| `bank_account_no_enc` | varchar | Không | Số tài khoản ngân hàng (đã mã hóa) |
| `bank_account_holder` | varchar | Không | Tên chủ tài khoản nhận quyết toán |
| `platform_fee_rate_bp` | int | Không | Tỷ lệ phí nền tảng riêng của BTC, tính theo basis point; null nghĩa là dùng phí mặc định toàn nền tảng |
| `platform_fee_note` | varchar | Không | Ghi chú nội bộ về thỏa thuận phí riêng với BTC |
| `platform_fee_updated_by` | uuid | Không | Khóa ngoại |
| `platform_fee_updated_at` | timestamptz | Không | Thời điểm cập nhật thỏa thuận phí riêng |
| `contact_email` | varchar | Không | Email liên hệ phục vụ công việc |
| `contact_phone` | varchar | Không | Số điện thoại liên hệ phục vụ công việc |
| `verification_status` | verification_status | Có | `PENDING`, `APPROVED`, `REJECTED` |
| `verification_note` | varchar | Không | Lý do từ chối nếu không đạt |
| `verified_by` | uuid | Không | Khóa ngoại |
| `verified_at` | timestamptz | Không | Thời điểm hoàn tất kiểm duyệt |
| `status` | organization_status | Có | `ACTIVE`, `SUSPENDED` |
| `created_at` | timestamptz | Có | Thời điểm tạo tổ chức |
| `updated_at` | timestamptz | Không | Thời điểm cập nhật tổ chức |

**2.3. Bảng roles**

Định nghĩa vai trò mẫu của hệ thống (`org_id` null) và vai trò riêng do từng BTC tự tạo.

Vai trò chuẩn: `ORG_MANAGER`, `EVENT_MANAGER`, `CHECKIN_STAFF`.
Người đại diện là `ORG_MANAGER` có `organization_memberships.is_representative = true`.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `code` | varchar | Có | Mã vai trò duy nhất (`PLATFORM_ADMIN`, `ORG_MANAGER`...) |
| `name` | varchar | Có | Tên hiển thị của vai trò |
| `scope` | role_scope | Có | `PLATFORM`, `ORGANIZATION`, `EVENT` |
| `org_id` | uuid | Không | Khóa ngoại |
| `description` | varchar | Không | Mô tả nhiệm vụ vai trò |
| `created_at` | timestamptz | Có | Thời điểm tạo vai trò |

**2.4. Bảng permissions**

Danh mục quyền hạn cố định do Tickeasy định nghĩa sẵn để gán vào vai trò.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `code` | varchar | Có | Khóa chính, mã quyền (`EVENT_CREATE`, `TICKET_SCAN`...) |
| `module` | varchar | Có | Phân nhóm chức năng (`EVENT`, `TICKET`, `ORG`, `SYSTEM`) |
| `description` | varchar | Có | Mô tả hành động được phép thực hiện |

**2.5. Bảng role_permissions**

Bảng nối nhiều - nhiều giữa `roles` và `permissions`.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `role_id` | uuid | Có | Khóa chính, Khóa ngoại |
| `permission_code` | varchar | Có | Khóa chính, Khóa ngoại |

**2.6. Bảng organization_memberships**

Quản lý tư cách thành viên của một tài khoản trong một BTC, mỗi cặp (`org_id`, `account_id`) là duy nhất.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `org_id` | uuid | Có | Khóa ngoại |
| `account_id` | uuid | Có | Khóa ngoại |
| `role_id` | uuid | Có | Khóa ngoại |
| `is_representative` | boolean | Có | Đánh dấu người đại diện pháp luật của BTC, mặc định `false` |
| `status` | membership_status | Có | `ACTIVE`, `IN_ACTIVE` |
| `joined_at` | timestamptz | Có | Thời điểm gia nhập tổ chức |
| `left_at` | timestamptz | Không | Thời điểm rời tổ chức |

**2.7. Bảng platform_staff_roles**

Gán vai trò quản trị hệ thống cho nhân sự nội bộ Tickeasy, độc lập với hoạt động của BTC.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `account_id` | uuid | Có | Khóa chính, Khóa ngoại |
| `role_id` | uuid | Có | Khóa chính, Khóa ngoại |
| `assigned_at` | timestamptz | Có | Thời điểm cấp quyền quản trị |

**2.8. Bảng event_staff_assignments**

Phân công nhân sự BTC vào từng sự kiện cụ thể mà họ được phép làm việc.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `membership_id` | uuid | Có | Khóa chính, Khóa ngoại |
| `event_id` | uuid | Có | Khóa chính, tham chiếu sự kiện từ Catalog Service |
| `assigned_by` | uuid | Không | Khóa ngoại |
| `assigned_at` | timestamptz | Có | Thời điểm phân công |

**2.9. Bảng system_parameters**

Lưu tham số cấu hình nhóm `review` của Identity Service (`organizerApplicationSlaBusinessDays=2`, `supplementDeadlineDays=14`, `supplementReminderDays=3`, `invitationExpiryDays=7`). Cặp (`param_group`, `param_key`) là duy nhất.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `param_group` | varchar(40) | Có | Mã nhóm tham số (`review`) |
| `param_key` | varchar(80) | Có | Tên tham số (camelCase khớp DTO API) |
| `param_value` | int | Có | Giá trị nguyên hiện hành |
| `updated_by` | uuid | Không | Khóa ngoại `accounts(id)` — admin cập nhật gần nhất |
| `updated_at` | timestamptz | Có | Thời điểm cập nhật gần nhất |

**2.10. Bảng system_parameter_changes**

Nhật ký bất biến (append-only) ghi lại từng thay đổi tham số hệ thống của Identity, đánh index `(param_group, occurred_at DESC)`.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `param_group` | varchar(40) | Có | Mã nhóm tham số |
| `param_key` | varchar(80) | Có | Tên tham số thay đổi |
| `previous_value` | int | Không | Giá trị trước khi đổi |
| `new_value` | int | Có | Giá trị sau khi đổi |
| `actor_account_id` | uuid | Không | Khóa ngoại `accounts(id)` — admin thực hiện |
| `occurred_at` | timestamptz | Có | Thời điểm thay đổi (cùng giá trị cho các key trong 1 lượt lưu) |

---

## 3. Trạng thái & State Machine.

**3.1. Xét duyệt hồ sơ ban tổ chức (organizations.verification_status)**

Danh sách trạng thái: `PENDING`, `APPROVED`, `REJECTED`

Luồng chuyển trạng thái:
```mermaid
stateDiagram-v2
    [*] --> PENDING: Người dùng nộp hồ sơ đăng ký BTC

    PENDING --> APPROVED: Admin phê duyệt hồ sơ
    PENDING --> REJECTED: Admin từ chối kèm lý do
    REJECTED --> PENDING: Người dùng sửa thông tin và nộp lại

    APPROVED --> [*]
```

**3.2. Vận hành ban tổ chức (organizations.status)**

Danh sách trạng thái: `ACTIVE`, `SUSPENDED`

Luồng chuyển trạng thái:
```mermaid
stateDiagram-v2
    [*] --> ACTIVE: Hồ sơ đạt APPROVED

    ACTIVE --> SUSPENDED: Tạm dừng do tranh chấp, công nợ hoặc vi phạm
    SUSPENDED --> ACTIVE: Đã xử lý xong lý do tạm dừng
```
