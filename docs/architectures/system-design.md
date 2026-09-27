# System Design V1.0.0 (Bản Tạm - Rác - Agents code không được bám vào nội dung này)

> Tài liệu thiết kế hệ thống mức high-level cho nền tảng eTBM — marketplace bán vé sự kiện đa ban tổ chức. Tài liệu mô tả kiến trúc tổng thể, các thành phần chính, luồng dữ liệu cốt lõi và các quyết định kỹ thuật quan trọng.

---


## 1. Tổng quan kiến trúc

Hệ thống eTBM được thiết kế theo kiến trúc **Modular Monolith**, chia thành các module nghiệp vụ rõ ràng bên trong một ứng dụng duy nhất. Giao tiếp giữa các module thông qua in-process event bus, đảm bảo tính đơn giản trong triển khai và vận hành giai đoạn đầu, đồng thời giữ ranh giới module sạch để có thể tách thành microservices khi cần mở rộng.

**1.1. Sơ đồ kiến trúc tổng thể**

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
    %% Clients
    WebApp("Web Application<br/>React SPA — Buyer, Organizer, Admin")
    MobileApp("Mobile App<br/>React Native — Check-in Staff")

    %% Gateway
    APIGateway("API Gateway<br/>Routing, Auth, Rate Limit")

    %% Core Modules
    AuthModule("Auth Module<br/>OTP, OAuth, RBAC")
    EventModule("Event Module<br/>CRUD, Approval, Seat Map")
    BookingModule("Booking Module<br/>Reservation, Inventory Lock")
    PaymentModule("Payment Module<br/>MoMo Integration, Idempotent")
    TicketModule("Ticket Module<br/>Ticket Wallet, Dynamic QR")
    CheckinModule("Check-in Module<br/>QR Validate, Offline Sync")
    ReportModule("Report Module<br/>Dashboard, Settlement")
    NotificationModule("Notification Module<br/>Email, SMS, Push")

    %% Data Stores
    PostgreSQL[("PostgreSQL<br/>Primary Database")]
    Redis[("Redis<br/>Cache, Session, Lock")]
    ObjectStorage[("Object Storage<br/>S3-compatible")]

    %% External Services
    MoMo("MoMo<br/>Payment Gateway")
    GoogleOAuth("Google OAuth<br/>Social Login")
    GoogleMaps("Google Maps<br/>Map Embed")
    MailSMS("Mail / SMS Provider<br/>OTP, Notification")

    %% Client → Gateway
    WebApp -->|HTTPS REST / WS| APIGateway
    MobileApp -->|HTTPS REST| APIGateway

    %% Gateway → Modules
    APIGateway -->|Route request| AuthModule
    APIGateway -->|Route request| EventModule
    APIGateway -->|Route request| BookingModule
    APIGateway -->|Route request| PaymentModule
    APIGateway -->|Route request| TicketModule
    APIGateway -->|Route request| CheckinModule
    APIGateway -->|Route request| ReportModule

    %% Module → Data
    AuthModule -->|Read/Write| PostgreSQL
    EventModule -->|Read/Write| PostgreSQL
    BookingModule -->|Read/Write| PostgreSQL
    PaymentModule -->|Read/Write| PostgreSQL
    TicketModule -->|Read/Write| PostgreSQL
    CheckinModule -->|Read/Write| PostgreSQL
    ReportModule -->|Read only| PostgreSQL

    BookingModule <-->|Lock, Counter| Redis
    CheckinModule <-->|Realtime Counter| Redis
    EventModule <-->|Cache hot data| Redis
    AuthModule <-->|Session, OTP| Redis

    EventModule -->|Upload banner| ObjectStorage

    %% Module → External
    PaymentModule -.->|Payment, Refund API| MoMo
    AuthModule -.->|OAuth2 flow| GoogleOAuth
    EventModule -.->|Embed map| GoogleMaps
    NotificationModule -.->|Send email/SMS| MailSMS

    %% Inter-module events
    BookingModule -.->|OrderCreated| PaymentModule
    PaymentModule -.->|PaymentConfirmed| TicketModule
    TicketModule -.->|TicketIssued| NotificationModule
    EventModule -.->|EventCancelled| BookingModule
    BookingModule -.->|RefundRequested| PaymentModule
    PaymentModule -.->|RefundCompleted| NotificationModule

    %% Styles
    classDef client fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px,color:#01579b;
    classDef gateway fill:#fff3e0,stroke:#ff9800,stroke-width:2px,color:#e65100;
    classDef service fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef data fill:#f3e5f5,stroke:#9c27b0,stroke-width:2px,color:#4a148c;
    classDef external fill:#eceff1,stroke:#607d8b,stroke-width:2px,color:#263238;

    class WebApp,MobileApp client;
    class APIGateway gateway;
    class AuthModule,EventModule,BookingModule,PaymentModule,TicketModule,CheckinModule,ReportModule,NotificationModule service;
    class PostgreSQL,Redis,ObjectStorage data;
    class MoMo,GoogleOAuth,GoogleMaps,MailSMS external;
```

**1.2. Nguyên tắc thiết kế**

Hệ thống tuân theo các nguyên tắc cốt lõi sau:

- **Modular Monolith**: Mỗi module có domain boundary rõ ràng, giao tiếp qua event bus nội bộ (in-process). Không gọi trực tiếp vào internal của module khác — chỉ sử dụng public API hoặc domain event.
- **Database-per-module schema**: Tất cả module dùng chung một instance PostgreSQL nhưng mỗi module sở hữu schema riêng. Điều này đảm bảo ranh giới dữ liệu sạch và hỗ trợ tách service sau này.
- **Event-driven cho side effects**: Các hành động phụ (gửi thông báo, phát vé, hoàn tiền) được trigger bằng domain event thay vì gọi đồng bộ, giảm coupling giữa các module.
- **Idempotent by design**: Mọi endpoint xử lý thanh toán và webhook đều idempotent — nhận cùng một request nhiều lần không gây side effect trùng lặp (FR11, NFR05).
- **Offline-first cho check-in**: Module check-in trên mobile được thiết kế hoạt động độc lập khi mất mạng, đồng bộ khi có kết nối (FR26).


---


## 2. Thành phần hệ thống

**2.1. Client Applications**

Web Application là React SPA phục vụ bốn nhóm người dùng: khách (Guest), người mua vé, ban tổ chức, và quản trị nền tảng. Giao diện hỗ trợ tiếng Việt và tiếng Anh (NFR08). Web app giao tiếp với backend qua REST API và WebSocket (cho realtime counter check-in).

Mobile App là ứng dụng React Native dành riêng cho nhân viên soát vé. App tải trước dữ liệu vé của suất diễn, lưu vào local database (SQLite), thực hiện xác thực QR offline và đồng bộ kết quả khi có mạng (FR26). Giao diện phản hồi quét dưới 1 giây kể cả khi offline (NFR04).

**2.2. API Gateway**

API Gateway là điểm vào duy nhất cho mọi request từ client. Chịu trách nhiệm:

- **Xác thực (Authentication)**: Validate JWT token trên mỗi request, trừ các endpoint public (trang chủ, chi tiết sự kiện, tìm kiếm).
- **Phân quyền (Authorization)**: Kiểm tra vai trò người dùng (Guest, Buyer, Organizer Staff, Organizer Manager, Platform Admin) trước khi forward request đến module (NFR06).
- **Rate Limiting**: Giới hạn request theo IP và user ID. CAPTCHA được bật động khi phát hiện dấu hiệu bot (NFR06).
- **Request Routing**: Forward request đến module xử lý tương ứng dựa trên URL prefix.

**2.3. Core Modules**

Mỗi module đóng gói một bounded context nghiệp vụ. Dưới đây là mô tả trách nhiệm và mapping với yêu cầu chức năng.

| Module | Trách nhiệm | FR liên quan |
|---|---|---|
| Auth Module | Đăng ký, đăng nhập OTP/Google OAuth, quản lý hồ sơ, phân quyền RBAC, quản lý tổ chức và vai trò nhân sự | FR01 – FR04 |
| Event Module | CRUD sự kiện, cấu hình hạng vé, sơ đồ ghế, quy trình duyệt sự kiện, tìm kiếm và khám phá | FR05 – FR07, FR15 – FR20 |
| Booking Module | Giữ chỗ tạm thời, kiểm tra tồn kho, tạo đơn hàng, hoàn vé, đảm bảo không bán vượt | FR09 – FR10, FR14, FR19 |
| Payment Module | Tích hợp MoMo (tạo giao dịch, nhận callback, hoàn tiền), xử lý idempotent, đối soát | FR11, FR28 |
| Ticket Module | Phát vé sau thanh toán, quản lý ví vé, sinh mã QR động mỗi 30 giây | FR12 – FR13 |
| Check-in Module | Xác thực QR, check-in online/offline, bộ đếm realtime, tìm vé thủ công | FR22 – FR26 |
| Report Module | Dashboard BTC (doanh thu, vé bán, check-in), dashboard admin (GMV, tổng quan), báo cáo quyết toán | FR27 – FR29, FR31 – FR32 |
| Notification Module | Gửi email xác nhận đơn, thông báo hoàn tiền, nhắc lịch trước 24h, thông báo BTC đến người mua | FR20, FR33 – FR35 |

**2.4. Data Stores**

PostgreSQL là cơ sở dữ liệu chính, lưu trữ toàn bộ dữ liệu nghiệp vụ. Mỗi module sở hữu một schema riêng (ví dụ: `auth`, `event`, `booking`, `payment`, `ticket`, `checkin`, `report`). Sử dụng row-level locking và database constraint để đảm bảo tính toàn vẹn dữ liệu, đặc biệt cho tồn kho vé (BR02, NFR03).

Redis phục vụ nhiều mục đích:

- **Session & OTP**: Lưu session đăng nhập và mã OTP với TTL tương ứng.
- **Distributed Lock**: Sử dụng Redlock cho việc giữ chỗ (seat reservation), đảm bảo không có race condition khi nhiều người cùng đặt một ghế (BR01, BR02).
- **Cache**: Cache dữ liệu sự kiện hot (trang chủ, chi tiết sự kiện) để giảm tải database.
- **Realtime Counter**: Lưu bộ đếm check-in (số người đã vào / tổng) và broadcast qua WebSocket (FR25).

Object Storage (S3-compatible) lưu trữ các file tĩnh: banner sự kiện, ảnh hồ sơ, file xuất báo cáo. Truy cập qua CDN để tối ưu tốc độ tải.

**2.5. Hệ thống bên ngoài**

| Hệ thống | Vai trò | Giao tiếp |
|---|---|---|
| MoMo | Thanh toán và hoàn tiền | REST API — callback webhook |
| Google OAuth | Đăng nhập bằng tài khoản Google | OAuth 2.0 Authorization Code |
| Google Maps | Hiển thị bản đồ địa điểm sự kiện | JavaScript SDK embed |
| Mail / SMS Provider | Gửi OTP, email xác nhận, thông báo | REST API — async queue |


---


## 3. Luồng dữ liệu cốt lõi

**3.1. Luồng đặt vé và thanh toán**

Đây là luồng nghiệp vụ quan trọng nhất, liên quan đến BR01, BR02, BR03, BR05, NFR03, NFR05.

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
    Buyer("Người mua<br/>Chọn vé, nhập thông tin")
    BookingAPI("Booking Module<br/>Kiểm tra tồn kho, giữ chỗ")
    RedisLock("Redis<br/>Distributed Lock + TTL 10 phút")
    PaymentAPI("Payment Module<br/>Tạo giao dịch MoMo")
    MoMoGW("MoMo Gateway<br/>Xử lý thanh toán")
    PaymentCallback("Payment Module<br/>Nhận callback idempotent")
    TicketIssue("Ticket Module<br/>Phát vé, sinh QR seed")
    NotifySend("Notification Module<br/>Email xác nhận + vé")
    RefundCheck("Payment Module<br/>Hoàn tiền nếu hết chỗ")

    Buyer -->|POST /bookings| BookingAPI
    BookingAPI <-->|Acquire lock, set TTL| RedisLock
    BookingAPI -->|Tạo order PENDING| PaymentAPI
    PaymentAPI -->|Redirect thanh toán| MoMoGW
    MoMoGW -->|Callback kết quả| PaymentCallback
    PaymentCallback -->|Còn chỗ: PaymentConfirmed| TicketIssue
    PaymentCallback -->|Hết chỗ: AutoRefund| RefundCheck
    TicketIssue -->|TicketIssued event| NotifySend
    RefundCheck -->|RefundCompleted event| NotifySend

    classDef client fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px,color:#01579b;
    classDef service fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef data fill:#f3e5f5,stroke:#9c27b0,stroke-width:2px,color:#4a148c;
    classDef external fill:#eceff1,stroke:#607d8b,stroke-width:2px,color:#263238;

    class Buyer client;
    class BookingAPI,PaymentAPI,PaymentCallback,TicketIssue,NotifySend,RefundCheck service;
    class RedisLock data;
    class MoMoGW external;
```

Mô tả luồng chi tiết:

1. Người mua chọn hạng vé, số lượng (và ghế nếu có sơ đồ), nhấn "Đặt vé".
2. **Booking Module** kiểm tra giới hạn vé mỗi tài khoản (BR03), kiểm tra tồn kho trong PostgreSQL, và acquire distributed lock trên Redis cho các ghế/slot được chọn. Lock có TTL = 10 phút (BR01). Nếu tồn kho không đủ hoặc lock thất bại, trả về lỗi ngay.
3. **Booking Module** tạo đơn hàng trạng thái `PENDING` và gửi event `OrderCreated` đến **Payment Module**.
4. **Payment Module** gọi MoMo API tạo phiên thanh toán với thời gian hết hạn = thời gian giữ chỗ còn lại (BR05). Trả redirect URL cho client.
5. Người mua hoàn tất thanh toán trên MoMo. MoMo gửi callback về **Payment Module**.
6. **Payment Module** xử lý callback idempotent (dùng `requestId` + `orderId` làm idempotency key, NFR05). Nếu thanh toán thành công và giữ chỗ vẫn còn hiệu lực, phát event `PaymentConfirmed`.
7. Nếu giữ chỗ đã hết hạn khi callback về: với vé có ghế, kiểm tra ghế gốc — còn trống thì phát vé, đã có người khác thì hoàn 100%. Với vé không số ghế, còn đủ thì phát, không đủ thì hoàn 100% (BR05).
8. **Ticket Module** nhận event `PaymentConfirmed`, tạo bản ghi vé với QR seed, phát event `TicketIssued`.
9. **Notification Module** nhận event và gửi email xác nhận kèm thông tin vé.

**3.2. Luồng check-in online và offline**

Thiết kế offline-first đảm bảo soát vé không bị gián đoạn khi mạng không ổn định tại sự kiện (FR26, BR04, NFR04).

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
    Staff("Nhân viên soát vé<br/>Quét QR bằng app")
    LocalDB("SQLite Local<br/>Dữ liệu vé đã tải trước")
    QRValidate("QR Validator<br/>Xác thực chữ ký + timestamp")
    ResultUI("Kết quả check-in<br/>Màu sắc, âm thanh, rung")
    SyncQueue("Sync Queue<br/>Hàng đợi lượt quét offline")
    CheckinAPI("Check-in Module<br/>Server-side validation")
    RedisCounter("Redis<br/>Realtime counter")
    WSBroadcast("WebSocket<br/>Broadcast counter update")

    Staff -->|Quét QR| QRValidate
    QRValidate -->|Offline: tra cứu local| LocalDB
    QRValidate -->|Online: gọi API| CheckinAPI
    QRValidate -->|Trả kết quả| ResultUI
    QRValidate -->|Offline: lưu pending| SyncQueue
    SyncQueue -->|Khi có mạng: batch sync| CheckinAPI
    CheckinAPI -->|Cập nhật counter| RedisCounter
    RedisCounter -->|Push update| WSBroadcast

    classDef client fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px,color:#01579b;
    classDef service fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef data fill:#f3e5f5,stroke:#9c27b0,stroke-width:2px,color:#4a148c;
    classDef external fill:#eceff1,stroke:#607d8b,stroke-width:2px,color:#263238;

    class Staff client;
    class QRValidate,CheckinAPI service;
    class LocalDB,SyncQueue,RedisCounter data;
    class ResultUI,WSBroadcast external;
```

Cơ chế hoạt động:

- **Trước sự kiện**, nhân viên chọn sự kiện, suất diễn và cổng (FR22). App tải toàn bộ danh sách vé hợp lệ của suất diễn đó về SQLite local, bao gồm mã vé, QR public key, và trạng thái check-in hiện tại.
- **Khi online**, mỗi lượt quét gọi API server để validate và đánh dấu check-in. Server cập nhật Redis counter và broadcast qua WebSocket.
- **Khi offline**, QR được validate local bằng cách kiểm tra chữ ký HMAC và timestamp (QR chỉ valid trong 30 giây — BR10). Trạng thái check-in tra cứu trong SQLite. Lượt quét thành công được lưu vào sync queue.
- **Khi có mạng trở lại**, sync queue gửi batch lên server. Server xử lý conflict (vé đã được quét bởi máy khác) và trả kết quả đồng bộ. App cập nhật SQLite local.

**3.3. Luồng hoàn vé**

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
    Buyer("Người mua<br/>Yêu cầu hoàn vé")
    BookingRefund("Booking Module<br/>Kiểm tra chính sách hoàn")
    CalcRefund("Booking Module<br/>Tính số tiền hoàn")
    PaymentRefund("Payment Module<br/>Gọi MoMo Refund API")
    MoMoRefund("MoMo<br/>Xử lý hoàn tiền")
    TicketCancel("Ticket Module<br/>Hủy vé, trả tồn kho")
    NotifyRefund("Notification Module<br/>Thông báo hoàn tiền")

    Buyer -->|POST /refund-requests| BookingRefund
    BookingRefund -->|Đúng chính sách| CalcRefund
    CalcRefund -->|RefundRequested event| PaymentRefund
    PaymentRefund -->|Refund API| MoMoRefund
    MoMoRefund -->|Callback| PaymentRefund
    PaymentRefund -->|RefundCompleted event| TicketCancel
    TicketCancel -->|Trả slot/ghế vào tồn kho| TicketCancel
    PaymentRefund -->|RefundCompleted event| NotifyRefund

    classDef client fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px,color:#01579b;
    classDef service fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,color:#1b5e20;
    classDef data fill:#f3e5f5,stroke:#9c27b0,stroke-width:2px,color:#4a148c;
    classDef external fill:#eceff1,stroke:#607d8b,stroke-width:2px,color:#263238;

    class Buyer client;
    class BookingRefund,CalcRefund,PaymentRefund,TicketCancel,NotifyRefund service;
    class MoMoRefund external;
```

Điểm quan trọng: Phí dịch vụ nền tảng luôn được hoàn đầy đủ trong mọi trường hợp hoàn vé (BR07). Booking Module áp dụng chính sách hoàn do BTC cấu hình từ các mẫu có sẵn (BR06). Nếu BTC hủy sự kiện, hệ thống tự động hoàn 100% cho toàn bộ vé (BR06).


---


## 4. Cơ chế đảm bảo tồn kho vé

Không bán vượt số lượng vé (BR02, NFR03) là ràng buộc quan trọng nhất của hệ thống. Cơ chế đảm bảo sử dụng hai lớp bảo vệ:

**4.1. Lớp 1 — Redis Distributed Lock (fast path)**

Khi người mua chọn vé, Booking Module acquire lock trên Redis cho từng ghế (vé có số ghế) hoặc decrease atomic counter (vé không số ghế). Lock/counter có TTL = 10 phút (BR01). Nếu acquire thất bại, trả lỗi ngay lập tức mà không cần truy vấn database. Điều này đảm bảo thời gian phản hồi nhanh dưới tải cao.

**4.2. Lớp 2 — PostgreSQL constraint (source of truth)**

Khi confirm đơn hàng (sau khi thanh toán thành công), Booking Module thực hiện trong một database transaction:

- `SELECT ... FOR UPDATE` trên row tồn kho của hạng vé.
- Kiểm tra `remaining_qty >= requested_qty`.
- Nếu đủ: `UPDATE remaining_qty = remaining_qty - requested_qty` và insert bản ghi vé.
- Nếu không đủ: rollback và trigger hoàn tiền.

PostgreSQL constraint (`remaining_qty >= 0` CHECK constraint) là lớp bảo vệ cuối cùng, đảm bảo tuyệt đối không bao giờ bán vượt kể cả khi Redis gặp sự cố.


---


## 5. Cơ chế QR động

Mã QR check-in đổi mỗi 30 giây (BR10) và chỉ hiển thị trong 48 giờ trước giờ diễn. Cơ chế sinh QR sử dụng HMAC-based TOTP (Time-based One-Time Password):

- Mỗi vé được gán một `qr_secret` (random 256-bit) khi phát vé, lưu trong database.
- Client tính QR payload = `HMAC-SHA256(qr_secret, floor(current_timestamp / 30))` + `ticket_id` + `timestamp`.
- Server (hoặc app offline) validate bằng cách tính lại HMAC với cùng `qr_secret` và chấp nhận window ±1 (tức 3 giá trị valid: t-1, t, t+1) để chống lệch đồng hồ.
- QR payload được encode dưới dạng QR code hiển thị trên màn hình.

Cơ chế này đảm bảo ảnh chụp QR sẽ hết hiệu lực sau tối đa 90 giây, chống gian lận chia sẻ vé.


---


## 6. Xử lý thanh toán idempotent

MoMo callback có thể gửi nhiều lần cho cùng một giao dịch (NFR05). Hệ thống xử lý idempotent bằng cách:

- Mỗi giao dịch có `idempotency_key` = `momo_request_id + order_id`, lưu trong bảng `payment_transactions` với UNIQUE constraint.
- Khi nhận callback, Payment Module thực hiện `INSERT ... ON CONFLICT DO NOTHING`. Nếu insert thành công, xử lý giao dịch. Nếu conflict (đã tồn tại), bỏ qua và trả response thành công.
- Đối soát định kỳ (reconciliation job) chạy hàng ngày, so khớp danh sách giao dịch giữa hệ thống và MoMo để phát hiện giao dịch lệch.


---


## 7. Phân quyền RBAC

Hệ thống phân quyền theo vai trò, mỗi vai trò có tập permission rõ ràng (NFR06).

| Vai trò | Phạm vi | Permission chính |
|---|---|---|
| Guest | Public | Xem sự kiện, tìm kiếm |
| Buyer | Tài khoản cá nhân | Mua vé, quản lý vé, hoàn vé |
| Organizer Manager | Tổ chức | Tạo sự kiện, mời nhân sự, xem báo cáo, quản lý quyết toán |
| Organizer Event Staff | Sự kiện được gán | Chỉnh sửa sự kiện, xem báo cáo sự kiện |
| Organizer Check-in Staff | Sự kiện + suất diễn + cổng | Quét vé, tìm vé thủ công, xem counter |
| Platform Admin | Toàn hệ thống | Duyệt BTC, duyệt sự kiện, cấu hình phí, quyết toán, quản lý user |

Permission được kiểm tra tại API Gateway (coarse-grained) và tại từng module (fine-grained). Organizer staff chỉ thấy dữ liệu thuộc tổ chức và sự kiện mà họ được gán, đảm bảo data isolation giữa các ban tổ chức.


---


## 8. Chiến lược triển khai

**8.1. Hạ tầng**

Giai đoạn đầu triển khai trên một cloud provider duy nhất (AWS hoặc GCP) với setup đơn giản:

- **Application Server**: 2+ instances chạy backend (Modular Monolith), đặt sau load balancer. Auto-scaling dựa trên CPU/memory.
- **PostgreSQL**: Managed database service (RDS/Cloud SQL) với read replica cho Report Module.
- **Redis**: Managed Redis (ElastiCache/Memorystore) cluster mode.
- **Object Storage + CDN**: S3 + CloudFront hoặc GCS + Cloud CDN cho static files.
- **Web App**: Deploy SPA lên CDN (Vercel/Netlify hoặc S3 + CloudFront).

**8.2. Khả năng mở rộng**

Kiến trúc Modular Monolith cho phép tách module thành service độc lập khi cần:

- **Module nên tách đầu tiên**: Booking Module và Payment Module — đây là hai module chịu tải cao nhất khi flash sale và cần scale độc lập.
- **Event bus**: Chuyển từ in-process sang message broker (RabbitMQ/Kafka) khi tách service.
- **Database**: Tách schema thành database riêng cho từng service.

**8.3. Bảo mật dữ liệu cá nhân**

Tuân thủ Nghị định 13/2023/NĐ-CP và Luật Bảo vệ dữ liệu cá nhân (NFR07):

- Xin đồng ý xử lý dữ liệu khi đăng ký tài khoản.
- Cho phép người dùng yêu cầu xóa tài khoản và dữ liệu cá nhân.
- Số điện thoại và email hiển thị cho BTC luôn được che một phần (ví dụ: `090****123`, `abc***@gmail.com`).
- Dữ liệu nhạy cảm (mật khẩu, OTP, qr_secret) được hash/encrypt at rest.
