# Thiết kế cơ sở dữ liệu Identity Service

> Tài liệu mô tả thiết kế cơ sở dữ liệu cho Identity Service của Tickeasy, bao gồm quản lý tài khoản người dùng, hồ sơ ban tổ chức, phân quyền vai trò (RBAC) và phân công nhân viên theo sự kiện.

---

## 1. Sơ đồ quan hệ thực thể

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
    %% Thành phần
    Account("accounts<br/>Tài khoản người dùng")
    Org("organizations<br/>Ban tổ chức & Pháp lý")

    Role("roles<br/>Vai trò hệ thống & BTC")
    Perm("permissions<br/>Danh mục quyền hệ thống")
    RolePerm[("role_permissions<br/>Gán quyền cho vai trò")]

    Member("organization_memberships<br/>Thành viên BTC & Vai trò")
    PlatformStaff("platform_staff_roles<br/>Phân quyền Admin nền tảng")
    EventStaff("event_staff_assignments<br/>Phân công nhân sự theo sự kiện")

    CatalogEvent("Catalog Service<br/>Sự kiện (Tham chiếu ngoài)")

    %% Tương tác
    Account -->|1 : N (Sở hữu BTC)| Org
    Account -->|1 : N (Tư cách thành viên)| Member
    Account -->|1 : N (Nhân sự sàn)| PlatformStaff

    Org -->|1 : N| Member
    Org -->|1 : N (Tạo vai trò riêng)| Role

    Role -->|1 : N| RolePerm
    Perm -->|1 : N| RolePerm

    Role -->|1 : N| Member
    Role -->|1 : N| PlatformStaff

    Member -->|1 : N| EventStaff
    CatalogEvent -.->|Tham chiếu event_id| EventStaff

    %% Màu nền nhạt, viền rõ
    classDef client fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px,color:#01579b;
    classDef gateway fill:#fff3e0,stroke:#ff9800,stroke-width:2px,color:#e65100;
    classDef service fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef data fill:#f3e5f5,stroke:#9c27b0,stroke-width:2px,color:#4a148c;
    classDef external fill:#eceff1,stroke:#607d8b,stroke-width:2px,color:#263238;

    class Account client;
    class Org,Member service;
    class Role,Perm,RolePerm data;
    class PlatformStaff,EventStaff gateway;
    class CatalogEvent external;
```

---

## 2. Thiết kế DBML

```dbml
Enum account_status {
  ACTIVE
  INACTIVE
}

Enum verification_status {
  PENDING
  APPROVED
  REJECTED
}

Enum organization_status {
  ACTIVE
  SUSPENDED
}

Enum membership_status {
  ACTIVE
  IN_ACTIVE
}

Enum role_scope {
  PLATFORM
  ORGANIZATION
  EVENT
}

// ──────────────────────────────────────
// 1. Tài khoản người dùng (Authentication)
// ──────────────────────────────────────
Table accounts {
  id uuid [pk]
  email varchar [unique, not null]
  password_hash varchar
  google_id varchar [unique]
  display_name varchar
  full_name varchar
  phone varchar
  avatar_key varchar
  status account_status [not null, default: 'ACTIVE']
  terms_accepted_at timestamptz
  created_at timestamptz [not null]
  updated_at timestamptz
}

// ──────────────────────────────────────
// 2. Ban tổ chức & Hồ sơ pháp lý
// ──────────────────────────────────────
Table organizations {
  id uuid [pk]
  owner_account_id uuid [not null, ref: > accounts.id]

  // Hiển thị
  display_name varchar [not null]
  logo_key varchar
  description varchar

  // Pháp lý
  org_type varchar [not null]         // INDIVIDUAL | BUSINESS
  legal_name varchar [not null]
  tax_code varchar
  address varchar
  id_card_number_enc varchar
  id_card_front_key varchar
  id_card_back_key varchar
  business_license_key varchar

  // Ngân hàng nhận quyết toán
  bank_name varchar
  bank_account_no_enc varchar
  bank_account_holder varchar

  // Thỏa thuận phí riêng của BTC (nếu có)
  platform_fee_rate_bp int
  platform_fee_note varchar
  platform_fee_updated_by uuid [ref: > accounts.id]
  platform_fee_updated_at timestamptz

  // Liên hệ
  contact_email varchar
  contact_phone varchar

  // Kiểm duyệt
  verification_status verification_status [not null, default: 'PENDING']
  verification_note varchar
  verified_by uuid [ref: > accounts.id]
  verified_at timestamptz

  // Trạng thái vận hành
  status organization_status [not null, default: 'ACTIVE']
  created_at timestamptz [not null]
  updated_at timestamptz
}

// ──────────────────────────────────────
// 3. Danh mục vai trò
// ──────────────────────────────────────
// org_id IS NULL  -> Vai trò mẫu hệ thống (Platform Admin, Org Manager, Staff, Scanner)
// org_id NOT NULL -> Vai trò tuỳ biến do BTC tự tạo riêng cho nhân viên
Table roles {
  id uuid [pk]
  code varchar [unique, not null]
  name varchar [not null]
  scope role_scope [not null, default: 'ORGANIZATION']
  org_id uuid [ref: > organizations.id]
  description varchar
  created_at timestamptz [not null]
}

// ──────────────────────────────────────
// 4. Danh mục quyền hạn hệ thống
// ──────────────────────────────────────
Table permissions {
  code varchar [pk]
  module varchar [not null]
  description varchar [not null]
}

// ──────────────────────────────────────
// 5. Gán quyền cho vai trò
// ──────────────────────────────────────
Table role_permissions {
  role_id uuid [not null, ref: > roles.id]
  permission_code varchar [not null, ref: > permissions.code]

  Indexes {
    (role_id, permission_code) [pk]
  }
}

// ──────────────────────────────────────
// 6. Thành viên ban tổ chức (BTC Membership)
// ──────────────────────────────────────
Table organization_memberships {
  id uuid [pk]
  org_id uuid [not null, ref: > organizations.id]
  account_id uuid [not null, ref: > accounts.id]
  role_id uuid [not null, ref: > roles.id]
  is_representative boolean [not null, default: false]
  status membership_status [not null, default: 'ACTIVE']
  joined_at timestamptz [not null]
  left_at timestamptz

  Indexes {
    (org_id, account_id) [unique]
  }
}

// ──────────────────────────────────────
// 7. Nhân viên quản trị nền tảng (Platform Staff)
// ──────────────────────────────────────
Table platform_staff_roles {
  account_id uuid [not null, ref: > accounts.id]
  role_id uuid [not null, ref: > roles.id]
  assigned_at timestamptz [not null]

  Indexes {
    (account_id, role_id) [pk]
  }
}

// ──────────────────────────────────────
// 8. Phân công nhân viên vào sự kiện cụ thể
// ──────────────────────────────────────
Table event_staff_assignments {
  membership_id uuid [not null, ref: > organization_memberships.id]
  event_id uuid [not null]
  assigned_by uuid [ref: > organization_memberships.id]
  assigned_at timestamptz [not null]

  Indexes {
    (membership_id, event_id) [pk]
  }
}
```

---

## 3. Giải thích chi tiết các bảng

**3.1. Bảng accounts**

Bảng quản lý tài khoản người dùng hệ thống. Bất kỳ người dùng nào đăng ký đều là một bản ghi trong bảng này. Mặc định mọi tài khoản đều có quyền của Người mua vé (xem sự kiện, mua vé, nhận mã QR, yêu cầu hoàn vé).

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `email` | varchar | Có | Email đăng nhập duy nhất |
| `password_hash` | varchar | Không | Mật khẩu băm (null nếu đăng nhập Google) |
| `google_id` | varchar | Không | Google OAuth ID |
| `display_name` | varchar | Không | Tên hiển thị người dùng |
| `full_name` | varchar | Không | Họ tên đầy đủ |
| `phone` | varchar | Không | Số điện thoại liên hệ |
| `avatar_key` | varchar | Không | Object key ảnh đại diện trên MinIO |
| `status` | account_status | Có | Trạng thái tài khoản (ACTIVE, INACTIVE) |
| `terms_accepted_at` | timestamptz | Không | Thời điểm chấp thuận điều khoản nền tảng |
| `created_at` | timestamptz | Có | Thời điểm khởi tạo tài khoản |
| `updated_at` | timestamptz | Không | Thời điểm cập nhật gần nhất |

**3.2. Bảng organizations**

Bảng lưu trữ thông tin Ban tổ chức (BTC) cùng toàn bộ hồ sơ pháp lý và thông tin ngân hàng phục vụ quyết toán tiền bán vé.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `owner_account_id` | uuid | Có | Khóa ngoại trỏ đến accounts.id (chủ sở hữu BTC) |
| `display_name` | varchar | Có | Tên hiển thị công khai của BTC |
| `logo_key` | varchar | Không | Object key ảnh logo trên MinIO |
| `description` | varchar | Không | Giới thiệu về BTC |
| `org_type` | varchar | Có | Loại hình tổ chức (INDIVIDUAL hoặc BUSINESS) |
| `legal_name` | varchar | Có | Tên pháp lý cá nhân hoặc doanh nghiệp |
| `tax_code` | varchar | Không | Mã số thuế (bắt buộc đối với BUSINESS) |
| `address` | varchar | Không | Địa chỉ trụ sở hoặc liên hệ |
| `id_card_number_enc` | varchar | Không | Số CCCD người đại diện (đã mã hóa) |
| `id_card_front_key` | varchar | Không | Object key ảnh CCCD mặt trước |
| `id_card_back_key` | varchar | Không | Object key ảnh CCCD mặt sau |
| `business_license_key` | varchar | Không | Giấy phép kinh doanh (dành cho BUSINESS) |
| `bank_name` | varchar | Không | Tên ngân hàng nhận thanh toán |
| `bank_account_no_enc` | varchar | Không | Số tài khoản ngân hàng (đã mã hóa) |
| `bank_account_holder` | varchar | Không | Tên chủ tài khoản nhận quyết toán |
| `platform_fee_rate_bp` | int | Không | Tỷ lệ phí nền tảng riêng của BTC, tính theo basis point; null nghĩa là dùng phí mặc định toàn nền tảng |
| `platform_fee_note` | varchar | Không | Ghi chú nội bộ về thỏa thuận phí riêng với BTC |
| `platform_fee_updated_by` | uuid | Không | Admin cập nhật thỏa thuận phí riêng |
| `platform_fee_updated_at` | timestamptz | Không | Thời điểm cập nhật thỏa thuận phí riêng |
| `contact_email` | varchar | Không | Email liên hệ phục vụ công việc |
| `contact_phone` | varchar | Không | Số điện thoại liên hệ phục vụ công việc |
| `verification_status` | verification_status | Có | Trạng thái xét duyệt (PENDING, APPROVED, REJECTED) |
| `verification_note` | varchar | Không | Lý do từ chối nếu không đạt |
| `verified_by` | uuid | Không | Khóa ngoại trỏ accounts.id (admin kiểm duyệt) |
| `verified_at` | timestamptz | Không | Thời điểm hoàn tất kiểm duyệt |
| `status` | organization_status | Có | Trạng thái vận hành của ban tổ chức (ACTIVE, SUSPENDED) |
| `created_at` | timestamptz | Có | Thời điểm tạo tổ chức |
| `updated_at` | timestamptz | Không | Thời điểm cập nhật tổ chức |

**3.3. Bảng roles**

Bảng định nghĩa các vai trò. Bảng này hỗ trợ cả vai trò hệ thống dùng chung lẫn vai trò riêng do từng BTC tự thiết lập.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `code` | varchar | Có | Mã vai trò duy nhất (PLATFORM_ADMIN, ORG_MANAGER...) |
| `name` | varchar | Có | Tên hiển thị của vai trò |
| `scope` | role_scope | Có | Phạm vi áp dụng (PLATFORM: Toàn sàn, ORGANIZATION: Toàn BTC, EVENT: Theo sự kiện được gán) |
| `org_id` | uuid | Không | null: vai trò hệ thống; có giá trị: vai trò do BTC tự tạo |
| `description` | varchar | Không | Mô tả nhiệm vụ vai trò |
| `created_at` | timestamptz | Có | Thời điểm tạo vai trò |

**3.4. Bảng permissions**

Danh mục tất cả quyền hạn có trong hệ thống do Tickeasy cố định sẵn. BTC và Admin không tạo quyền mới mà chỉ gán quyền vào vai trò.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `code` | varchar | Có | Mã quyền (EVENT_CREATE, TICKET_SCAN...) |
| `module` | varchar | Có | Phân nhóm chức năng (EVENT, TICKET, ORG, SYSTEM) |
| `description` | varchar | Có | Mô tả hành động được phép thực hiện |

**3.5. Bảng role_permissions**

Bảng nối quan hệ Nhiều - Nhiều giữa bảng roles và permissions.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `role_id` | uuid | Có | Khóa ngoại trỏ đến roles.id |
| `permission_code` | varchar | Có | Khóa ngoại trỏ đến permissions.code |

**3.6. Bảng organization_memberships**

Bảng quản lý tư cách thành viên của một tài khoản trong một Ban tổ chức cụ thể. Đây là điểm mấu chốt để phân quyền đa tổ chức mà không làm thay đổi bản ghi tài khoản gốc.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | uuid | Có | Khóa chính |
| `org_id` | uuid | Có | Khóa ngoại trỏ đến organizations.id |
| `account_id` | uuid | Có | Khóa ngoại trỏ đến accounts.id |
| `role_id` | uuid | Có | Khóa ngoại trỏ đến roles.id |
| `is_representative` | boolean | Có | Đánh dấu người đại diện pháp luật của BTC |
| `status` | membership_status | Có | Trạng thái (ACTIVE: đang làm việc, IN_ACTIVE: đã nghỉ) |
| `joined_at` | timestamptz | Có | Thời điểm gia nhập tổ chức |
| `left_at` | timestamptz | Không | Thời điểm rời tổ chức |

**3.7. Bảng platform_staff_roles**

Bảng gán vai trò quản trị cho nhân sự nội bộ của nền tảng Tickeasy. Bảng này độc lập hoàn toàn với hoạt động của Ban tổ chức.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `account_id` | uuid | Có | Khóa ngoại trỏ đến accounts.id |
| `role_id` | uuid | Có | Khóa ngoại trỏ đến roles.id (chỉ trỏ role hệ thống) |
| `assigned_at` | timestamptz | Có | Thời điểm cấp quyền quản trị |

**3.8. Bảng event_staff_assignments**

Bảng phân công nhân sự của BTC vào sự kiện cụ thể. Nhân viên quản lý sự kiện và nhân viên soát vé chỉ có quyền làm việc trên các sự kiện được phân công tại bảng này.

| Trường | Kiểu dữ liệu | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `membership_id` | uuid | Có | Khóa ngoại trỏ đến organization_memberships.id |
| `event_id` | uuid | Có | Khóa ngoại tham chiếu sự kiện từ Catalog Service |
| `assigned_by` | uuid | Không | Khóa ngoại trỏ membership_id người thực hiện phân công |
| `assigned_at` | timestamptz | Có | Thời điểm phân công |

---

## 4. Vòng đời và trạng thái

**4.1. Trạng thái tài khoản (account_status)**

- Danh sách trạng thái: ACTIVE, INACTIVE.
- Khởi tạo: ACTIVE ngay sau khi đăng ký tài khoản thành công qua email hoặc Google.
- Chuyển tiếp: ACTIVE chuyển sang INACTIVE khi tài khoản bị vô hiệu hóa do vi phạm chính sách hoặc yêu cầu khóa tài khoản; INACTIVE chuyển về ACTIVE khi admin mở lại.

**4.2. Trạng thái duyệt ban tổ chức (verification_status)**

- Danh sách trạng thái: PENDING, APPROVED, REJECTED.
- Khởi tạo: PENDING khi người dùng nộp hồ sơ đăng ký ban tổ chức.
- Chuyển tiếp:
  - PENDING sang APPROVED: Admin kiểm tra tính hợp lệ và phê duyệt.
  - PENDING sang REJECTED: Admin từ chối kèm ghi chú lý do.
  - REJECTED sang PENDING: Người dùng chỉnh sửa thông tin sai sót và nộp lại.

**4.3. Trạng thái tổ chức (organization_status)**

- Danh sách trạng thái: ACTIVE, SUSPENDED.
- Khởi tạo: ACTIVE ngay sau khi hồ sơ đạt trạng thái APPROVED.
- Chuyển tiếp: ACTIVE sang SUSPENDED khi ban tổ chức bị tạm dừng quyền tạo/mở bán sự kiện do tranh chấp, công nợ hoặc vi phạm chính sách; SUSPENDED sang ACTIVE khi đã xử lý xong lý do tạm dừng.

**4.4. Thỏa thuận phí riêng của BTC**

- `platform_fee_rate_bp` chỉ là cấu hình mặc định riêng cho các sự kiện mới của BTC.
- Khi một sự kiện được duyệt lần đầu, Catalog Service snapshot mức phí áp dụng vào sự kiện.
- Việc admin sửa phí riêng của BTC không làm thay đổi các sự kiện đã được duyệt trước đó.

**4.5. Trạng thái thành viên ban tổ chức (membership_status)**

- Danh sách trạng thái: ACTIVE, IN_ACTIVE.
- Khởi tạo: ACTIVE khi được thêm vào tổ chức hoặc chấp nhận lời mời.
- Chuyển tiếp: Chuyển sang IN_ACTIVE khi thành viên rời tổ chức hoặc bị người quản trị gỡ vai trò, giúp bảo lưu toàn bộ lịch sử phân công và thao tác trước đó.

**4.6. Phạm vi vai trò (role_scope)**

- PLATFORM: Quyền cấp toàn sàn, dành riêng cho quản trị viên nội bộ sàn Tickeasy.
- ORGANIZATION: Quyền cấp tổ chức, có hiệu lực trên toàn bộ các sự kiện và hoạt động của Ban tổ chức.
- EVENT: Quyền cấp sự kiện, chỉ có hiệu lực trên các sự kiện cụ thể được phân công tại bảng event_staff_assignments.

---

## 5. Luồng phân quyền chính

**5.1. Luồng người mua vé thông thường**

Người dùng đăng ký và đăng nhập bình thường. Hệ thống chỉ đọc dữ liệu từ bảng accounts. Người dùng có đầy đủ quyền xem sự kiện, đặt vé, thanh toán, quản lý vé và yêu cầu hoàn vé mà không cần cấp bất kỳ vai trò nào.

**5.2. Luồng ban tổ chức và nhân sự ban tổ chức**

1. Người dùng gửi hồ sơ đăng ký BTC vào bảng organizations với trạng thái PENDING.
2. Admin duyệt hồ sơ thành APPROVED. Hệ thống tự động tạo bản ghi trong organization_memberships cho tài khoản của chủ BTC với vai trò Quản lý tổ chức và cờ is_representative bằng true.
3. Chủ BTC có thể sử dụng các vai trò mẫu của hệ thống hoặc tạo thêm vai trò mới trong bảng roles với org_id tương ứng, sau đó gán quyền tại role_permissions.
4. Chủ BTC mời nhân sự vào tổ chức. Khi nhân sự chấp thuận, hệ thống thêm một bản ghi mới vào organization_memberships.
5. Đối với nhân viên quản lý sự kiện và nhân viên soát vé, quản lý tiến hành gán nhân sự vào từng sự kiện cụ thể thông qua bảng event_staff_assignments.

**5.3. Luồng quản trị viên nền tảng**

Tài khoản quản trị là tài khoản nội bộ Tickeasy được cấp quyền trực tiếp qua bảng platform_staff_roles. Tài khoản này sở hữu các vai trò hệ thống có org_id bằng null (như PLATFORM_ADMIN) và không tham gia vào bảng organization_memberships để tránh xung đột lợi ích.

---

## 6. Bảng tổng hợp

| Bảng | Trách nhiệm chính |
|---|---|
| `accounts` | Lưu trữ định danh người dùng và xác thực đăng nhập |
| `organizations` | Quản lý thông tin ban tổ chức, hồ sơ pháp lý và tài khoản nhận tiền |
| `roles` | Danh mục vai trò dùng chung cho hệ thống hoặc tạo riêng cho ban tổ chức |
| `permissions` | Danh mục toàn bộ quyền hạn chức năng trong hệ thống |
| `role_permissions` | Liên kết quyền hạn cho từng vai trò |
| `organization_memberships` | Xác định tư cách thành viên, chức vụ và trạng thái của nhân sự trong ban tổ chức |
| `platform_staff_roles` | Phân quyền cho nhân sự quản trị nền tảng Tickeasy |
| `event_staff_assignments` | Phân công nhân viên ban tổ chức phụ trách hoặc soát vé theo từng sự kiện |

