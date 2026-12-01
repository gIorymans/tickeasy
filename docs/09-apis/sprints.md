# Kế hoạch sprint triển khai API

> Kế hoạch triển khai API, tích hợp UI và kiểm thử trong 3 sprint cho 3 người. Phạm vi công việc giữ nguyên theo [sprint-plan.md](sprint-plan.md), API lấy từ [apis.md](apis.md), báo cáo kiểm thử theo [report-template.md](../04-testing/reports/report-template.md).

---

## Sprint 1: Nền tảng, tổ chức, sự kiện

<table>
<tr>
<th width="33%">Sang: Identity</th>
<th width="33%">Nguyên: Catalog</th>
<th width="33%">Đạt: Gateway, Booking, Payment</th>
</tr>
<tr>
<td valign="top">

**0. Phạm vi:** Xác thực, tài khoản và hồ sơ tổ chức

**1. Xây dựng codebase**

<details>
<summary>Danh sách công việc (2)</summary>

- [ ] Chốt schema event Kafka theo envelope chuẩn và proto trong `libs/tickeasy-contracts`
- [ ] Migration database `identity`

</details>

**2. Triển khai API**

<details>
<summary>Danh sách API (46)</summary>

- [ ] POST api/v1/registrations
- [ ] POST api/v1/email-verifications
- [ ] POST api/v1/email-verifications/confirm
- [ ] **POST api/v1/sessions** (!Important: rate limit, Redis)
- [ ] POST api/v1/sessions/current/refresh
- [ ] DELETE api/v1/sessions/current
- [x] GET api/v1/oauth/google/authorization
- [x] GET api/v1/oauth/google/callback
- [ ] POST api/v1/password-resets
- [ ] POST api/v1/password-resets/confirm
- [ ] GET api/v1/accounts/me
- [ ] PATCH api/v1/accounts/me
- [ ] **DELETE api/v1/accounts/me** (!Important: transaction, outbox, Kafka)
- [ ] GET api/v1/accounts/me/profile
- [ ] PATCH api/v1/accounts/me/profile
- [ ] PUT api/v1/accounts/me/avatar
- [ ] DELETE api/v1/accounts/me/avatar
- [ ] PUT api/v1/accounts/me/password
- [x] POST api/v1/accounts/me/verifications
- [x] POST api/v1/accounts/me/verifications/{verificationId}/confirmation
- [ ] GET api/v1/accounts/me/deletion-eligibility
- [ ] GET api/v1/cities
- [x] GET api/v1/banks
- [ ] GET api/v1/organizer-contracts/current
- [ ] POST api/v1/organizer-applications
- [ ] GET api/v1/organizer-applications/current
- [ ] PUT api/v1/organizer-applications/current
- [ ] POST api/v1/organizer-applications/current/submit
- [ ] POST api/v1/organizer-applications/documents
- [ ] GET api/v1/memberships/current
- [ ] DELETE api/v1/memberships/current
- [ ] GET api/v1/organizations/current
- [ ] PATCH api/v1/organizations/current
- [ ] GET api/v1/organizations/current/legal-profile
- [ ] GET api/v1/organizations/current/documents/{documentId}
- [ ] POST api/v1/organizations/current/documents
- [ ] GET api/v1/organizations/current/members
- [ ] GET api/v1/organizations/current/change-requests
- [ ] POST api/v1/organizations/current/change-requests
- [ ] POST api/v1/organizations/current/representative-transfers
- [ ] POST api/v1/organizations/current/representative-transfers/{transferId}/acceptance
- [ ] GET api/v1/organizations/current/representative-transfers/pending
- [ ] GET api/v1/organizations/current/closure-eligibility
- [ ] POST api/v1/organizations/current/closure-requests

</details>

**3. Tích hợp UI**

**4. Kiểm thử**

<details>
<summary>Unit test</summary>

- [ ] Đăng nhập: đếm lần sai, chặn theo rate limit, mở lại khi hết thời gian chặn
- [ ] Refresh token: cấp token mới, từ chối token cũ hoặc đã thu hồi
- [ ] Điều kiện xóa tài khoản: còn vé hợp lệ chưa diễn ra, còn hoàn tiền đang xử lý, đang là người đại diện

</details>

<details>
<summary>Integration test</summary>

- [ ] Đăng nhập qua Gateway, gọi API cần quyền, refresh, đăng xuất rồi dùng lại token cũ bị chặn
- [ ] `POST sessions` vượt rate limit trên Redis thật trả lỗi đúng format
- [ ] `DELETE accounts/me`: trạng thái tài khoản và outbox ghi cùng transaction, lỗi giữa chừng thì rollback cả hai

</details>

**5. Ghi lại số liệu test**

- [ ] Báo cáo `s1-identity.md`

</td>
<td valign="top">

**0. Phạm vi:** Tạo sự kiện và khám phá sự kiện

**1. Xây dựng codebase**

<details>
<summary>Danh sách công việc (3)</summary>

- [x] Thêm dependency và kết nối Elasticsearch
- [x] Đồng bộ sự kiện MongoDB sang Elasticsearch
- [x] Seed phí mặc định

</details>

**2. Triển khai API**

<details>
<summary>Danh sách API (37)</summary>

- [x] GET api/v1/categories
- [x] GET api/v1/organizations/current/seat-maps
- [x] POST api/v1/organizations/current/seat-maps
- [x] GET api/v1/organizations/current/seat-maps/{seatMapId}
- [x] PUT api/v1/organizations/current/seat-maps/{seatMapId}
- [x] DELETE api/v1/organizations/current/seat-maps/{seatMapId}
- [x] POST api/v1/organizations/current/seat-maps/{seatMapId}/duplicates
- [x] GET api/v1/organizations/current/events
- [x] POST api/v1/organizations/current/events
- [x] GET api/v1/organizations/current/events/{eventId}
- [x] PATCH api/v1/organizations/current/events/{eventId}
- [x] DELETE api/v1/organizations/current/events/{eventId}
- [x] PUT api/v1/organizations/current/events/{eventId}/banner
- [x] GET api/v1/organizations/current/events/{eventId}/sessions
- [x] POST api/v1/organizations/current/events/{eventId}/sessions
- [x] PATCH api/v1/organizations/current/events/{eventId}/sessions/{sessionId}
- [x] DELETE api/v1/organizations/current/events/{eventId}/sessions/{sessionId}
- [x] PUT api/v1/organizations/current/events/{eventId}/seat-map
- [x] GET api/v1/organizations/current/events/{eventId}/ticket-types
- [x] POST api/v1/organizations/current/events/{eventId}/ticket-types
- [x] PATCH api/v1/organizations/current/events/{eventId}/ticket-types/{ticketTypeId}
- [x] DELETE api/v1/organizations/current/events/{eventId}/ticket-types/{ticketTypeId}
- [x] POST api/v1/organizations/current/events/{eventId}/ticket-types/{ticketTypeId}/price-tiers
- [x] PATCH api/v1/organizations/current/events/{eventId}/ticket-types/{ticketTypeId}/price-tiers/{priceTierId}
- [x] DELETE api/v1/organizations/current/events/{eventId}/ticket-types/{ticketTypeId}/price-tiers/{priceTierId}
- [x] GET api/v1/organizations/current/events/{eventId}/group-discounts
- [x] POST api/v1/organizations/current/events/{eventId}/group-discounts
- [x] PATCH api/v1/organizations/current/events/{eventId}/group-discounts/{groupDiscountId}
- [x] DELETE api/v1/organizations/current/events/{eventId}/group-discounts/{groupDiscountId}
- [x] GET api/v1/organizations/current/events/{eventId}/sales-policy
- [x] PUT api/v1/organizations/current/events/{eventId}/sales-policy
- [x] GET api/v1/organizations/current/events/{eventId}/refund-policy
- [x] PUT api/v1/organizations/current/events/{eventId}/refund-policy
- [x] GET api/v1/organizations/current/events/{eventId}/fee-preview
- [x] **GET api/v1/events** (!Important: tải cao, Elasticsearch, Redis cache)
- [x] **GET api/v1/events/suggestions** (!Important: tải cao, Elasticsearch)
- [x] **GET api/v1/events/{slug}** (!Important: tải cao, Redis cache)

</details>

**3. Tích hợp UI**

**4. Kiểm thử**

<details>
<summary>Unit test</summary>

- [ ] `fee-preview`: phí nền tảng, phí cổng thanh toán, số tiền BTC nhận, giá trị biên
- [ ] Giá ưu đãi và giảm nhóm: chọn đúng mức giá theo thời điểm và số lượng, từ chối khoảng thời gian chồng nhau

</details>

<details>
<summary>Integration test</summary>

- [ ] Tạo, sửa sự kiện trên MongoDB rồi tìm thấy qua `GET events` theo từ khóa, thành phố, ngày, danh mục
- [ ] `GET events/{slug}`: lần sau đọc từ Redis, sửa sự kiện thì cache bị xóa

</details>

<details>
<summary>Load test</summary>

- [ ] `GET events`, `events/suggestions`, `events/{slug}` với dữ liệu seed, mục tiêu NFR01: p95 < 200ms ở 1000 RPS

</details>

**5. Ghi lại số liệu test**

- [ ] Báo cáo `s1-catalog.md`

</td>
<td valign="top">

**0. Phạm vi:** Gateway, phòng chờ ảo và mã giảm giá

**1. Xây dựng codebase**

<details>
<summary>Danh sách công việc (5)</summary>

- [x] Thư viện outbox và idempotency trong `libs/tickeasy-common`
- [x] Gateway: định tuyến cho các service, rate limit
- [ ] Booking: migration, tồn kho trên Redis
- [ ] Spike MoMo sandbox
- [ ] Chốt schema event `ORDER_*`, `PAYMENT_*`

</details>

**2. Triển khai API**

<details>
<summary>Danh sách API (19)</summary>

- [x] **POST api/v1/waiting-room-entries** (!Important: tải cao, Redis, Lua script)
- [x] **GET api/v1/waiting-room-entries/{entryId}** (!Important: tải cao, Redis)
- [x] **GET api/v1/waiting-room-entries/{entryId}/events** (!Important: SSE, tải cao, Redis)
- [x] POST api/v1/admin/waiting-room/sessions/{sessionId}/toggle
- [x] **POST api/v1/internal/waiting-room/trigger** (!Important: SigNoz webhook, Redis)
- [x] GET api/v1/organizations/current/events/{eventId}/vouchers
- [x] POST api/v1/organizations/current/events/{eventId}/vouchers
- [x] GET api/v1/organizations/current/events/{eventId}/vouchers/{voucherId}
- [x] PATCH api/v1/organizations/current/events/{eventId}/vouchers/{voucherId}
- [x] POST api/v1/organizations/current/events/{eventId}/vouchers/{voucherId}/pause
- [x] POST api/v1/organizations/current/events/{eventId}/vouchers/{voucherId}/activate
- [x] GET api/v1/admin/vouchers
- [x] POST api/v1/admin/vouchers
- [x] GET api/v1/admin/vouchers/{voucherId}
- [x] PATCH api/v1/admin/vouchers/{voucherId}
- [x] POST api/v1/admin/vouchers/{voucherId}/pause
- [x] POST api/v1/admin/vouchers/{voucherId}/activate
- [x] GET api/v1/admin/vouchers/{voucherId}/usages
- [x] GET api/v1/payment-methods

</details>

**3. Tích hợp UI**

**4. Kiểm thử**

<details>
<summary>Unit test</summary>

- [ ] Phòng chờ: xếp hàng, cấp `passId` theo đợt, hết TTL, đóng hàng khi tồn kho về 0, chế độ xả dần, lệnh thủ công ghi đè chế độ tự động
- [ ] Quy tắc voucher: thời gian hiệu lực, giới hạn lượt, tạm dừng và kích hoạt, ngân sách sàn tài trợ

</details>

<details>
<summary>Integration test</summary>

- [ ] Gateway: thiếu hoặc sai JWT bị chặn, định tuyến đúng service, vượt rate limit trả lỗi đúng format
- [ ] Phòng chờ trên Redis thật: vào hàng, SSE nhận vị trí, `ADMITTED` kèm `passId`, `SOLD_OUT`; `trigger` sai secret bị từ chối
- [ ] Voucher của BTC và sàn qua Gateway: tạo, sửa, tạm dừng, kích hoạt, xem lượt dùng

</details>

<details>
<summary>Load test</summary>

- [x] `POST waiting-room-entries` và SSE `waiting-room-entries/{entryId}/events` khi đông người vào cùng lúc: p95, tỷ lệ lỗi, số kết nối SSE giữ được; ngưỡng tham chiếu NFR02 và mục 2.1 [ticket-reservation-flow.md](../03-architecture/ticket-reservation-flow.md)

</details>

**5. Ghi lại số liệu test**

- [ ] Báo cáo `s1-gateway-booking.md`

</td>
</tr>
</table>

**1.1. Cuối sprint**
- Cả nhóm demo luồng đăng nhập, tạo sự kiện nháp, tìm sự kiện, vào phòng chờ, rồi retro.

---

## Sprint 2: Duyệt và luồng mua vé lõi

<table>
<tr>
<th width="33%">Đạt: Identity</th>
<th width="33%">Sang: Catalog</th>
<th width="33%">Nguyên: Booking, Payment, Ticketing</th>
</tr>
<tr>
<td valign="top">

**0. Phạm vi:** Nhân sự tổ chức, khung admin và duyệt hồ sơ ban tổ chức

**1. Xây dựng codebase**

<details>
<summary>Danh sách công việc (3)</summary>

- [ ] Review contract Kafka cùng cả nhóm
- [ ] Notification: consumer `ORDER_*`, `PAYMENT_*`
- [ ] Mẫu email xác nhận đơn và vé

</details>

**2. Triển khai API**

<details>
<summary>Danh sách API (29)</summary>

- [x] PATCH api/v1/organizations/current/members/{memberId}
- [x] DELETE api/v1/organizations/current/members/{memberId}
- [x] GET api/v1/organizations/current/invitations
- [x] POST api/v1/organizations/current/invitations
- [x] POST api/v1/organizations/current/invitations/{invitationId}/resend
- [x] DELETE api/v1/organizations/current/invitations/{invitationId}
- [x] POST api/v1/organizations/current/invitations/revocations
- [x] GET api/v1/invitations/{invitationToken}
- [x] POST api/v1/invitations/{invitationToken}/acceptance
- [x] POST api/v1/invitations/{invitationToken}/rejection
- [x] GET api/v1/platform-staff/me
- [x] GET api/v1/admin/queue-counts
- [x] GET api/v1/admin/search
- [x] GET api/v1/admin/audit-logs
- [x] POST api/v1/admin/document-views
- [x] GET api/v1/admin/organizer-applications
- [x] GET api/v1/admin/organizer-applications/{applicationId}
- [x] **POST api/v1/admin/organizer-applications/{applicationId}/claim** (!Important: optimistic lock, concurrency)
- [x] POST api/v1/admin/organizer-applications/{applicationId}/release
- [x] **POST api/v1/admin/organizer-applications/{applicationId}/approve** (!Important: transaction, outbox, Kafka)
- [x] POST api/v1/admin/organizer-applications/{applicationId}/supplement-requests
- [x] POST api/v1/admin/organizer-applications/{applicationId}/rejections
- [x] GET api/v1/admin/organization-change-requests
- [x] GET api/v1/admin/organization-change-requests/{changeRequestId}
- [x] **POST api/v1/admin/organization-change-requests/{changeRequestId}/claim** (!Important: optimistic lock, concurrency)
- [x] POST api/v1/admin/organization-change-requests/{changeRequestId}/release
- [x] **POST api/v1/admin/organization-change-requests/{changeRequestId}/approve** (!Important: transaction, outbox, Kafka)
- [x] POST api/v1/admin/organization-change-requests/{changeRequestId}/supplement-requests
- [x] POST api/v1/admin/organization-change-requests/{changeRequestId}/rejections

</details>

**3. Tích hợp UI**

**4. Kiểm thử**

<details>
<summary>Unit test</summary>

- [x] Ma trận phân quyền theo vai trò trong tổ chức và vai trò nhân sự nền tảng (NFR06)
- [x] Lời mời: hết hạn, đã thu hồi, người được mời đang thuộc tổ chức khác

</details>

<details>
<summary>Integration test</summary>

- [x] `claim` hồ sơ BTC và thay đổi pháp lý: hai admin claim cùng lúc, chỉ một người thành công
- [x] `approve` hồ sơ BTC và thay đổi pháp lý: trạng thái và outbox cùng transaction, event lên Kafka đúng schema
- [x] Phân quyền Gateway và Identity: mỗi vai trò chỉ gọi được API của mình
- [ ] Notification nhận trùng `event_id` của `ORDER_*`, `PAYMENT_*` chỉ gửi một email

</details>

**5. Ghi lại số liệu test**

- [x] Báo cáo `s2-identity.md`

</td>
<td valign="top">

**0. Phạm vi:** Gửi duyệt, duyệt sự kiện, tạm dừng bán và cấu hình phí

**1. Xây dựng codebase**

<details>
<summary>Danh sách công việc (2)</summary>

- [ ] Phát `EVENT_APPROVED` qua outbox ngay đầu sprint
- [ ] Đồng bộ Elasticsearch sau khi sự kiện được duyệt

</details>

**2. Triển khai API**

<details>
<summary>Danh sách API (30)</summary>

- [x] GET api/v1/organizations/current/events/{eventId}/submissions/current
- [x] POST api/v1/organizations/current/events/{eventId}/submissions
- [x] GET api/v1/organizations/current/events/{eventId}/change-requests
- [x] POST api/v1/organizations/current/events/{eventId}/change-requests
- [x] **POST api/v1/organizations/current/events/{eventId}/sales-pause** (!Important: Kafka, outbox, Redis)
- [x] **DELETE api/v1/organizations/current/events/{eventId}/sales-pause** (!Important: Kafka, outbox, Redis)
- [x] GET api/v1/admin/event-submissions
- [x] GET api/v1/admin/event-submissions/{submissionId}
- [x] **POST api/v1/admin/event-submissions/{submissionId}/claim** (!Important: optimistic lock, concurrency)
- [x] POST api/v1/admin/event-submissions/{submissionId}/release
- [x] **POST api/v1/admin/event-submissions/{submissionId}/approve** (!Important: transaction, outbox, Kafka)
- [x] POST api/v1/admin/event-submissions/{submissionId}/reject
- [x] GET api/v1/admin/event-change-requests
- [x] GET api/v1/admin/event-change-requests/{changeRequestId}
- [x] **POST api/v1/admin/event-change-requests/{changeRequestId}/claim** (!Important: optimistic lock, concurrency)
- [x] POST api/v1/admin/event-change-requests/{changeRequestId}/release
- [x] **POST api/v1/admin/event-change-requests/{changeRequestId}/approve** (!Important: transaction, outbox, Kafka)
- [x] POST api/v1/admin/event-change-requests/{changeRequestId}/reject
- [x] GET api/v1/admin/event-review-counts
- [x] GET api/v1/admin/events
- [x] GET api/v1/admin/events/{eventId}
- [x] POST api/v1/admin/events/{eventId}/content-removals
- [x] GET api/v1/admin/fee-rates/default
- [x] PUT api/v1/admin/fee-rates/default
- [x] GET api/v1/admin/fee-rates/overrides
- [x] POST api/v1/admin/fee-rates/overrides
- [x] PUT api/v1/admin/fee-rates/overrides/{overrideId}
- [x] DELETE api/v1/admin/fee-rates/overrides/{overrideId}
- [x] GET api/v1/admin/fee-rates/history
- [x] GET api/v1/admin/system-parameters
- [x] PUT api/v1/admin/system-parameters
- [x] GET api/v1/admin/system-parameters/review
- [x] PUT api/v1/admin/system-parameters/review
- [x] GET api/v1/admin/system-parameters/review/history
- [x] GET api/v1/admin/system-parameters/finance
- [x] PUT api/v1/admin/system-parameters/finance
- [x] GET api/v1/admin/system-parameters/finance/history
- [x] GET api/v1/admin/system-parameters/operations
- [x] PUT api/v1/admin/system-parameters/operations
- [x] GET api/v1/admin/system-parameters/operations/history
- [x] GET api/v1/admin/system-parameters/settlement
- [x] PUT api/v1/admin/system-parameters/settlement
- [x] GET api/v1/admin/system-parameters/settlement/history

</details>

**3. Tích hợp UI**

**4. Kiểm thử**

<details>
<summary>Unit test</summary>

- [ ] Điều kiện gửi duyệt: thiếu suất diễn, hạng vé hoặc chính sách thì từ chối; phân loại thay đổi nào phải duyệt lại
- [ ] Chọn tỷ lệ phí theo thứ tự sự kiện, tổ chức, mặc định và chốt tỷ lệ khi duyệt

</details>

<details>
<summary>Integration test</summary>

- [ ] `claim` sự kiện mới và thay đổi quan trọng: hai admin claim cùng lúc, chỉ một người thành công
- [ ] `approve` sự kiện: trạng thái và outbox cùng transaction, `EVENT_APPROVED` lên Kafka, Elasticsearch có sự kiện
- [ ] `sales-pause` bật và tắt: cờ Redis và event qua outbox khớp với trạng thái sự kiện

</details>

<details>
<summary>Load test</summary>

- [ ] Chạy lại load test `GET events` theo NFR01 với sự kiện đi qua luồng duyệt thật, so sánh với sprint 1

</details>

**5. Ghi lại số liệu test**

- [ ] Báo cáo `s2-catalog.md`

</td>
<td valign="top">

**0. Phạm vi:** Giữ chỗ, đơn hàng, thanh toán và phát vé

**1. Xây dựng codebase**

<details>
<summary>Danh sách công việc (4)</summary>

- [x] Consumer `EVENT_APPROVED` dựng read model và tồn kho Redis
- [x] Worker hết hạn giữ chỗ, thời gian ân hạn và đền bù khi thanh toán thất bại
- [x] Ticketing: phát vé sau thanh toán
- [x] Consumer ghi sổ cho Analytics

</details>

**2. Triển khai API**

<details>
<summary>Danh sách API (17)</summary>

- [x] **GET api/v1/event-sessions/{sessionId}/booking-context** (!Important: tải cao, Redis cache)
- [x] **GET api/v1/event-sessions/{sessionId}/seats** (!Important: tải cao, Redis, realtime)
- [x] **POST api/v1/reservations** (!Important: Lua script, Redis, concurrency)
- [x] GET api/v1/reservations/{reservationId}
- [x] **DELETE api/v1/reservations/{reservationId}** (!Important: Lua script, Redis, idempotent)
- [x] GET api/v1/reservations/{reservationId}/checkout
- [x] PUT api/v1/reservations/{reservationId}/recipient
- [x] **PUT api/v1/reservations/{reservationId}/voucher** (!Important: concurrency, Redis)
- [x] DELETE api/v1/reservations/{reservationId}/voucher
- [x] **POST api/v1/orders** (!Important: idempotency key, transaction, outbox)
- [x] GET api/v1/orders
- [x] GET api/v1/orders/{orderId}
- [x] **POST api/v1/orders/{orderId}/payment-sessions** (!Important: idempotency key, gRPC, MoMo)
- [ ] **POST api/v1/payments/webhook/momo** (!Important: idempotent, saga, Kafka)
- [x] GET api/v1/accounts/me/tickets
- [x] GET api/v1/tickets/{ticketId}
- [x] GET api/v1/tickets/{ticketId}/qr-credential

</details>

**3. Tích hợp UI**

**4. Kiểm thử**

<details>
<summary>Unit test</summary>

- [x] Lua script giữ chỗ: ghế đã giữ bị từ chối, tồn kho vé đứng không âm, nhả chỗ gọi lặp không lỗi
- [x] Hạn mức vé mỗi tài khoản tính cả vé `PAID`, `PENDING_PAYMENT` và `HELD`
- [x] Tính tiền checkout: giá ưu đãi, giảm nhóm, voucher, phí, giá trị biên
- [ ] Webhook MoMo: sai chữ ký bị từ chối, chỉ chuyển trạng thái từ `PENDING`
- [ ] QR động: HMAC theo `ticketId` và `step`, chấp nhận lệch ±1 bước

</details>

<details>
<summary>Integration test</summary>

- [x] Nhiều request giữ cùng ghế hoặc tranh vé cuối cùng lúc trên Redis thật: không bán vượt (NFR03)
- [ ] Áp cùng voucher đồng thời khi mã còn ít lượt: không dùng vượt giới hạn
- [ ] `POST orders` gửi lặp cùng idempotency key chỉ tạo một đơn; đơn và outbox cùng transaction
- [ ] Webhook MoMo gửi trùng chỉ phát một event và một lần phát vé (NFR05)
- [ ] Hết hạn giữ chỗ và hết ân hạn: nhả chỗ, hủy đơn sau khi Payment xác nhận không còn phiên thanh toán chờ

</details>

<details>
<summary>End to End test</summary>

- [ ] Chủ trì cùng cả nhóm, chạy cuối sprint: BTC đăng ký, admin duyệt hồ sơ, BTC tạo và gửi duyệt sự kiện, admin duyệt, người mua tìm sự kiện, giữ chỗ, áp mã, thanh toán MoMo sandbox, nhận vé QR

</details>

**5. Ghi lại số liệu test**

- [ ] Báo cáo `s2-booking-payment.md`

</td>
</tr>
</table>

**2.1. Mốc đồng bộ**
- Sang dùng producer giả `EVENT_APPROVED` ở đầu sprint. Nguyên phát bản thật ngay đầu sprint, Sang chuyển sang bản thật ngay sau đó.

**2.2. Cuối sprint**
- Cả nhóm chạy E2E từ BTC, sự kiện, duyệt, mua vé đến vé QR, demo, retro.

---

## Sprint 3: Check-in, hoàn tiền, thông báo, báo cáo

<table>
<tr>
<th width="33%">Nguyên: Identity, Notification</th>
<th width="33%">Đạt: Catalog, Analytics BTC</th>
<th width="33%">Sang: Ticketing, Booking, Analytics</th>
</tr>
<tr>
<td valign="top">

**0. Phạm vi:** Nhân sự sự kiện, quản trị tổ chức và người dùng, thông báo

**1. Xây dựng codebase**

<details>
<summary>Danh sách công việc (1)</summary>

- [x] Mẫu email hoàn tiền và hủy đơn

</details>

**2. Triển khai API**

<details>
<summary>Danh sách API (22)</summary>

- [x] GET api/v1/organizations/current/events/{eventId}/staff
- [x] POST api/v1/organizations/current/events/{eventId}/staff
- [x] DELETE api/v1/organizations/current/events/{eventId}/staff/{memberId}
- [x] GET api/v1/admin/organizations
- [x] GET api/v1/admin/organizations/{organizationId}
- [x] GET api/v1/admin/organizations/{organizationId}/members
- [x] **POST api/v1/admin/organizations/{organizationId}/suspend** (!Important: saga, Kafka, outbox)
- [x] POST api/v1/admin/organizations/{organizationId}/reactivate
- [x] PUT api/v1/admin/organizations/{organizationId}/representative
- [x] POST api/v1/admin/organizations/{organizationId}/content-removals
- [x] GET api/v1/admin/accounts
- [x] GET api/v1/admin/accounts/{accountId}
- [x] **POST api/v1/admin/accounts/{accountId}/lock** (!Important: Kafka, outbox, Redis)
- [x] POST api/v1/admin/accounts/{accountId}/unlock
- [x] GET api/v1/notifications
- [x] PATCH api/v1/notifications
- [x] PATCH api/v1/notifications/{notificationId}
- [x] **POST api/v1/orders/{orderId}/ticket-emails** (!Important: Kafka, rate limit)
- [x] GET api/v1/organizations/current/events/{eventId}/broadcasts
- [x] **POST api/v1/organizations/current/events/{eventId}/broadcasts** (!Important: Kafka, async batch, scheduling)
- [x] GET api/v1/organizations/current/events/{eventId}/broadcasts/audience
- [x] DELETE api/v1/organizations/current/events/{eventId}/broadcasts/{broadcastId}

</details>

**3. Tích hợp UI**

**4. Kiểm thử**

<details>
<summary>Integration test</summary>

- [ ] `suspend` tổ chức: saga qua outbox và Kafka chạy đủ các bước, `reactivate` khôi phục đúng trạng thái
- [ ] `lock` tài khoản: phiên trên Redis bị thu hồi, request kế tiếp qua Gateway bị chặn; `unlock` đăng nhập lại được
- [ ] Rà soát phân quyền toàn bộ route qua Gateway với từng vai trò (NFR06)

</details>

<details>
<summary>End to End test</summary>

- [ ] Người mua hủy đơn, hoàn tiền MoMo sandbox, nhận thông báo trong ứng dụng và email (chạy khi API hủy đơn và hoàn tiền đã xong)
- [ ] Check-in offline trên Scanner App: tải dữ liệu vé, mất mạng, quét, có mạng lại thì đồng bộ, `checkin-stats` khớp số lượt quét (chạy khi API check-in và UI Scanner App đã xong)

</details>

**5. Ghi lại số liệu test**

- [ ] Báo cáo `s3-identity-notification.md`

</td>
<td valign="top">

**0. Phạm vi:** Nội dung trang chủ, hoàn tiền từ ban tổ chức, quyết toán của ban tổ chức

**1. Xây dựng codebase**

<details>
<summary>Danh sách công việc (3)</summary>

- [x] Package `organizer` riêng trong Analytics cho quyết toán và công nợ của BTC
- [ ] Dashboard và alert rule trên SigNoz
- [ ] Cập nhật tài liệu API

</details>

**2. Triển khai API**

<details>
<summary>Danh sách API (22)</summary>

- [x] GET api/v1/admin/categories
- [x] POST api/v1/admin/categories
- [x] PATCH api/v1/admin/categories/{categoryId}
- [x] PUT api/v1/admin/categories/order
- [x] GET api/v1/admin/featured-events
- [x] POST api/v1/admin/featured-events
- [x] DELETE api/v1/admin/featured-events/{eventId}
- [x] PUT api/v1/admin/featured-events/order
- [x] GET api/v1/organizations/current/events/{eventId}/refund-impact
- [x] GET api/v1/organizations/current/events/{eventId}/refund-requests
- [x] **POST api/v1/organizations/current/events/{eventId}/refund-requests** (!Important: transaction, lock, outbox)
- [x] GET api/v1/organizations/current/events/{eventId}/refund-requests/{refundRequestId}
- [x] GET api/v1/admin/refund-requests
- [x] GET api/v1/admin/refund-requests/{refundRequestId}
- [x] **POST api/v1/admin/refund-requests/{refundRequestId}/approve** (!Important: saga, Kafka, outbox)
- [x] POST api/v1/admin/refund-requests/{refundRequestId}/rejections
- [x] GET api/v1/organizations/current/settlements
- [x] GET api/v1/organizations/current/settlements/{settlementId}
- [x] GET api/v1/organizations/current/settlements/{settlementId}/statement
- [x] GET api/v1/organizations/current/debts
- [x] GET api/v1/organizations/current/debts/{debtId}
- [x] POST api/v1/organizations/current/debts/{debtId}/payments

</details>

**3. Tích hợp UI**

**4. Kiểm thử**

<details>
<summary>Unit test</summary>

- [ ] `refund-impact`: số vé, số tiền hoàn, phí và công nợ BTC dự kiến khi hủy suất hoặc hủy sự kiện

</details>

<details>
<summary>Integration test</summary>

- [ ] Saga hoàn tiền với Booking: gửi yêu cầu, admin duyệt, Booking và Ticketing xử lý `ORGANIZER_REFUND_APPROVED` idempotent, không phụ thuộc thứ tự nhận
- [ ] Yêu cầu hoàn của BTC và hủy đơn của người mua cùng lúc trên một order: không hoàn hai lần, tổng hoàn không vượt số đã thanh toán

</details>

<details>
<summary>Load test</summary>

- [ ] `GET events` lần cuối trên hệ thống đầy đủ, mục tiêu NFR01
- [ ] Luồng ghi: `POST reservations`, `PUT reservations/{id}/voucher`, `POST orders` ở 1000 RPS, mục tiêu p95 < 500ms (NFR02); đối soát tồn kho sau test, không bán vượt (NFR03)

</details>

**5. Ghi lại số liệu test**

- [ ] Báo cáo `s3-catalog.md`

</td>
<td valign="top">

**0. Phạm vi:** Check-in, hủy đơn, báo cáo, quyết toán và công nợ phía admin

**2. Triển khai API**

<details>
<summary>Danh sách API (34)</summary>

- [ ] GET api/v1/accounts/me/checkin-events
- [ ] GET api/v1/accounts/me/checkin-events/{eventId}/sessions
- [ ] GET api/v1/tickets
- [ ] GET api/v1/tickets/search
- [ ] **POST api/v1/checkin-scans** (!Important: idempotent, concurrency, Redis counter)
- [ ] **POST api/v1/checkin-scan-batches** (!Important: idempotent, transaction, Kafka)
- [ ] **GET api/v1/event-sessions/{sessionId}/checkin-stats** (!Important: realtime, Redis counter)
- [ ] GET api/v1/organizations/current/events/{eventId}/attendees
- [ ] **POST api/v1/organizations/current/events/{eventId}/attendee-exports** (!Important: async job, MinIO)
- [ ] GET api/v1/organizations/current/events/{eventId}/attendee-exports/{exportId}
- [ ] GET api/v1/orders/{orderId}/cancellation-quote
- [ ] **POST api/v1/orders/{orderId}/cancellations** (!Important: idempotency key, saga, Kafka)
- [ ] GET api/v1/orders/{orderId}/cancellation
- [ ] GET api/v1/admin/refund-batches/{refundBatchId}
- [ ] **POST api/v1/admin/refund-batches/{refundBatchId}/items/{itemId}/retry** (!Important: idempotency key, saga, Kafka)
- [ ] GET api/v1/organizations/current/events/{eventId}/overview
- [ ] GET api/v1/organizations/current/events/{eventId}/sales-daily
- [ ] GET api/v1/organizations/current/events/{eventId}/checkin-stats
- [ ] GET api/v1/admin/dashboard/summary
- [ ] GET api/v1/admin/dashboard/gmv
- [ ] GET api/v1/admin/dashboard/top-events
- [x] GET api/v1/admin/settlements (trả thêm `settlementNumber`, `eventNameVi`, `eventNameEn`, `organizerName`; hỗ trợ lọc `keyword`)
- [x] GET api/v1/admin/settlements/{settlementId}
- [ ] **POST api/v1/admin/settlements/{settlementId}/approve** (!Important: transaction, gRPC)
- [ ] **POST api/v1/admin/settlements/{settlementId}/holds** (!Important: transaction, lock)
- [ ] DELETE api/v1/admin/settlements/{settlementId}/holds/{holdId}
- [ ] **POST api/v1/admin/settlements/{settlementId}/payouts** (!Important: transaction, lock, Kafka)
- [ ] POST api/v1/admin/settlements/{settlementId}/notes
- [ ] POST api/v1/admin/settlement-exports
- [x] GET api/v1/admin/debts (trả thêm `settlementNumber`, `eventNameVi`, `eventNameEn`, `organizerName`)
- [x] GET api/v1/admin/debts/{debtId}
- [ ] POST api/v1/admin/debts/{debtId}/payments
- [ ] **POST api/v1/admin/debt-payments/{paymentId}/verify** (!Important: transaction, Kafka)
- [ ] POST api/v1/admin/debt-payments/{paymentId}/rejections
- [ ] Sửa lỗi cuối sprint

</details>

**3. Tích hợp UI**

**4. Kiểm thử**

<details>
<summary>Unit test</summary>

- [ ] Kết quả lượt quét: kiểm chữ ký QR trước mọi điều kiện, lệch ±1 bước, vé `VOIDED` trả `INVALID`
- [ ] First-Scan Wins: lượt đến sau nhưng `scannedAt` sớm hơn thành `ACCEPTED`, bộ đếm check-in không đổi
- [ ] `cancellation-quote`: số tiền hoàn theo snapshot chính sách và mốc thời gian
- [ ] Số tiền quyết toán: doanh thu, giảm giá tài trợ, phí, hoàn tiền, bù trừ công nợ

</details>

<details>
<summary>Integration test</summary>

- [ ] Hai thiết bị quét cùng một vé đồng thời: chỉ một `ACCEPTED`; gửi lại cùng `scanId` nhận đúng kết quả cũ
- [ ] `checkin-scan-batches`: lô gửi lặp chỉ ghi một lần, một lượt lỗi không hỏng cả lô, trả `accessRevoked` khi đã bị gỡ quyền
- [ ] Hủy đơn: cùng idempotency key chỉ tạo một cancellation, Ticketing từ chối khi có vé `CHECKED_IN`, tổng hoàn không vượt số đã thanh toán
- [ ] Retry refund item cùng idempotency key không hoàn hai lần
- [ ] Quyết toán: `approve` gọi gRPC, `holds` và `payouts` chạy dưới khóa, settlement giữ `ON_HOLD` khi còn hold `ACTIVE`

</details>

<details>
<summary>Load test</summary>

- [ ] `POST checkin-scans` với nhiều thiết bị quét đồng thời trong một suất diễn, mục tiêu NFR04: dưới 1 giây mỗi lượt quét

</details>

**5. Ghi lại số liệu test**

- [ ] Báo cáo `s3-ticketing-booking.md`

</td>
</tr>
</table>

**3.1. Cuối sprint**
- Cả nhóm chạy E2E toàn hệ thống, demo, tổng kết.
