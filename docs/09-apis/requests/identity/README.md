# Request REST Client - Identity

> Kiểm tra thủ công nhóm API nhân sự tổ chức, lời mời và khung làm việc Quản lý nền tảng của Identity qua Gateway.

## 1. Chuẩn bị dữ liệu

Chạy [seed-test-data.sql](seed-test-data.sql) trên database `identity` local (cần migration V001-V005). Script chạy lại được nhiều lần và đưa dữ liệu test về trạng thái ban đầu, nên chạy lại trước mỗi lượt kiểm thử:

```bash
docker exec -i tickeasy-infra-postgres-1 psql -U tickeasy -d identity -v ON_ERROR_STOP=1 < docs/09-apis/requests/identity/seed-test-data.sql
```

Tài khoản (mật khẩu `P@ssw0rd`):

| Email | Vai trò | membershipId |
|---|---|---|
| `rep@tickeasy.test` | ORG_MANAGER, Người đại diện, tổ chức A | `00000000-0000-4000-8000-0000000000c1` |
| `manager@tickeasy.test` | ORG_MANAGER, tổ chức A | `00000000-0000-4000-8000-0000000000c2` |
| `event-manager@tickeasy.test` | EVENT_MANAGER, tổ chức A | `00000000-0000-4000-8000-0000000000c3` |
| `checker@tickeasy.test` | CHECKIN_STAFF, tổ chức A | `00000000-0000-4000-8000-0000000000c4` |
| `other-org-owner@tickeasy.test` | ORG_MANAGER, Người đại diện, tổ chức B | `00000000-0000-4000-8000-0000000000d1` |
| `invitee@tickeasy.test` | Chưa thuộc tổ chức, là người được mời | |
| `other-user@tickeasy.test` | Chưa thuộc tổ chức | |
| `admin@tickeasy.test` | Quản lý nền tảng | |

Tổ chức A `00000000-0000-4000-8000-0000000000a1` (Tickeasy Test Org), tổ chức B `00000000-0000-4000-8000-0000000000b1` (Tickeasy Other Org).

Lời mời có token biết trước (token dùng trực tiếp cho `/api/v1/invitations/{invitationToken}`):

| id | Tổ chức | Email | Trạng thái | Token |
|---|---|---|---|---|
| `...000101` | A | invitee | PENDING | `seed-invitee-pending` |
| `...000102` | A | invitee | EXPIRED | `seed-invitee-expired` |
| `...000103` | A | invitee | REVOKED | `seed-invitee-revoked` |
| `...000104` | B | invitee | PENDING | `seed-invitee-other-org` |
| `...000105` | A | expired-staff@tickeasy.test | PENDING đã quá hạn (gửi lại được) | `seed-expired-staff` |
| `...000106` | A | rejected-staff@tickeasy.test | REJECTED | `seed-rejected-staff` |
| `...000107` | A | checker (nay đã là thành viên) | EXPIRED | `seed-checker-expired` |
| `...000108` | B | other-org-staff@tickeasy.test | PENDING | `seed-other-org-staff` |

Id đầy đủ có dạng `00000000-0000-4000-8000-000000000101`. Lời mời tạo mới qua API vẫn có token ngẫu nhiên; lấy từ outbox khi cần:

```sql
SELECT aggregate_id AS invitation_id, payload->>'email' AS email, payload->>'invitationUrl' AS url
FROM outbox_events WHERE event_type = 'ORGANIZATION_INVITATION_SENT'
ORDER BY created_at DESC LIMIT 5;
```

Nhóm API khung làm việc admin (11-15) dùng seed riêng [seed-admin-workspace-data.sql](seed-admin-workspace-data.sql), cần thêm migration V006 và chạy lại được nhiều lần:

```bash
docker exec -i tickeasy-infra-postgres-1 psql -U tickeasy -d identity -v ON_ERROR_STOP=1 < docs/09-apis/requests/identity/seed-admin-workspace-data.sql
```

| Email | Vai trò |
|---|---|
| `platform-admin@tickeasy.test` | Quản lý nền tảng |
| `platform-admin-2@tickeasy.test` | Quản lý nền tảng, đang xử lý hồ sơ `...0222` |
| `ws-buyer@tickeasy.test` | Người mua vé, không có vai trò nền tảng |

Hồ sơ: `...0221` PENDING quá hạn SLA (doanh nghiệp, đủ giấy tờ), `...0222` REVIEWING (cá nhân), `...0223` DRAFT (admin không thấy), `...0224` tổ chức APPROVED. Yêu cầu thay đổi của `...0224`: `...0231` thay đổi pháp lý có giấy tờ mới, `...0232` đóng tổ chức không có giấy tờ.

Nhóm API duyệt hồ sơ ban tổ chức (16-22) dùng seed riêng [seed-organizer-applications-data.sql](seed-organizer-applications-data.sql), cần thêm migration V007-V008 và chạy lại được nhiều lần (đưa hồ sơ về trạng thái ban đầu, xóa cả hồ sơ mà tài khoản seed tạo qua API):

```bash
docker exec -i tickeasy-infra-postgres-1 psql -U tickeasy -d identity -v ON_ERROR_STOP=1 < docs/09-apis/requests/identity/seed-organizer-applications-data.sql
```

| Email | Vai trò |
|---|---|
| `oa-admin@tickeasy.test` | Quản lý nền tảng (`...0311`) |
| `oa-admin-2@tickeasy.test` | Quản lý nền tảng (`...0312`), đang xử lý hồ sơ `...0303` |
| `oa-buyer@tickeasy.test` | Người mua vé, không có vai trò nền tảng |

Hồ sơ: `...0301` PENDING quá hạn SLA (doanh nghiệp, đủ giấy tờ), `...0302` PENDING vừa nộp (cá nhân), `...0303` REVIEWING do `oa-admin-2` giữ, `...0304` PENDING nhưng người nộp đã là thành viên tổ chức `...0307` (duyệt bị chặn), `...0305` DRAFT (admin không thấy), `...0306` REJECTED, `...0307` tổ chức đang hoạt động. Id đầy đủ có dạng `00000000-0000-4000-8000-000000000301`.

Hành vi hệ thống đi kèm, không có API riêng:

- Hồ sơ NEED_INFO nộp lại được giao thẳng cho admin đã yêu cầu bổ sung (REVIEWING, nhật ký `ASSIGNED`, actor null) nếu người này còn là Quản lý nền tảng; nếu không, hồ sơ về hàng đợi PENDING.
- Job hạn bổ sung chạy mỗi `ADMIN_SUPPLEMENT_JOB_DELAY` (mặc định 5 phút): gửi một lần sự kiện `ORGANIZER_APPLICATION_SUPPLEMENT_REMINDER` khi còn dưới 3 ngày, và chuyển hồ sơ quá hạn sang EXPIRED (sự kiện `ORGANIZER_APPLICATION_EXPIRED`, nhật ký `EXPIRED`). Để thử nhanh, đặt `supplement_deadline_at` của một hồ sơ NEED_INFO về quá khứ hoặc trong 3 ngày tới rồi chờ một chu kỳ.

Sau khi sửa `libs/tickeasy-common`, khởi động lại service bằng `.\run.ps1 identity notification -Install`; nếu không, service vẫn dùng JAR `common-core` cũ trong `~/.m2` và các lỗi nghiệp vụ mới trả `ERR_INTERNAL`.

Bản Postman có kiểm tra tự động: [identity-members-invitations.postman_collection.json](../../postman/identity-members-invitations.postman_collection.json). Biến của collection đã trỏ vào dữ liệu seed ở trên. Mọi request gửi token của tài khoản đăng nhập gần nhất; Runner tự chèn bước đăng nhập đúng vai trò ghi trong tên request.

## 2. Danh sách request

| # | API | File |
|---|---|---|
| 01 | PATCH api/v1/organizations/current/members/{memberId} | [01-patch-current-organization-member-request.md](01-patch-current-organization-member-request.md) |
| 02 | DELETE api/v1/organizations/current/members/{memberId} | [02-delete-current-organization-member-request.md](02-delete-current-organization-member-request.md) |
| 03 | GET api/v1/organizations/current/invitations | [03-get-current-organization-invitations-request.md](03-get-current-organization-invitations-request.md) |
| 04 | POST api/v1/organizations/current/invitations | [04-post-current-organization-invitations-request.md](04-post-current-organization-invitations-request.md) |
| 05 | POST api/v1/organizations/current/invitations/{invitationId}/resend | [05-post-current-organization-invitation-resend-request.md](05-post-current-organization-invitation-resend-request.md) |
| 06 | DELETE api/v1/organizations/current/invitations/{invitationId} | [06-delete-current-organization-invitation-request.md](06-delete-current-organization-invitation-request.md) |
| 07 | POST api/v1/organizations/current/invitations/revocations | [07-post-current-organization-invitation-revocations-request.md](07-post-current-organization-invitation-revocations-request.md) |
| 08 | GET api/v1/invitations/{invitationToken} | [08-get-invitation-request.md](08-get-invitation-request.md) |
| 09 | POST api/v1/invitations/{invitationToken}/acceptance | [09-post-invitation-acceptance-request.md](09-post-invitation-acceptance-request.md) |
| 10 | POST api/v1/invitations/{invitationToken}/rejection | [10-post-invitation-rejection-request.md](10-post-invitation-rejection-request.md) |
| 11 | GET api/v1/platform-staff/me | [11-get-platform-staff-me-request.md](11-get-platform-staff-me-request.md) |
| 12 | GET api/v1/admin/queue-counts | [12-get-admin-queue-counts-request.md](12-get-admin-queue-counts-request.md) |
| 13 | GET api/v1/admin/search | [13-get-admin-search-request.md](13-get-admin-search-request.md) |
| 14 | GET api/v1/admin/audit-logs | [14-get-admin-audit-logs-request.md](14-get-admin-audit-logs-request.md) |
| 15 | POST api/v1/admin/document-views | [15-post-admin-document-views-request.md](15-post-admin-document-views-request.md) |
| 16 | GET api/v1/admin/organizer-applications | [16-get-admin-organizer-applications-request.md](16-get-admin-organizer-applications-request.md) |
| 17 | GET api/v1/admin/organizer-applications/{applicationId} | [17-get-admin-organizer-application-request.md](17-get-admin-organizer-application-request.md) |
| 18 | POST api/v1/admin/organizer-applications/{applicationId}/claim | [18-post-admin-organizer-application-claim-request.md](18-post-admin-organizer-application-claim-request.md) |
| 19 | POST api/v1/admin/organizer-applications/{applicationId}/release | [19-post-admin-organizer-application-release-request.md](19-post-admin-organizer-application-release-request.md) |
| 20 | POST api/v1/admin/organizer-applications/{applicationId}/approve | [20-post-admin-organizer-application-approve-request.md](20-post-admin-organizer-application-approve-request.md) |
| 21 | POST api/v1/admin/organizer-applications/{applicationId}/supplement-requests | [21-post-admin-organizer-application-supplement-requests-request.md](21-post-admin-organizer-application-supplement-requests-request.md) |
| 22 | POST api/v1/admin/organizer-applications/{applicationId}/rejections | [22-post-admin-organizer-application-rejections-request.md](22-post-admin-organizer-application-rejections-request.md) |
