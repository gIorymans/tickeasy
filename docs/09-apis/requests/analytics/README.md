# Request REST Client - Analytics

> Kiểm tra thủ công nhóm API quyết toán và công nợ của ban tổ chức (Analytics) qua Gateway.

## 1. Chuẩn bị dữ liệu

1. Chạy seed Identity ([identity/README.md](../identity/README.md) mục 1) để có tài khoản và tổ chức A `...00a1`, B `...00b1`.
2. Chạy [seed-test-data.sql](seed-test-data.sql) trên database `analytics` local (cần migration V001-V002). Script chạy lại được nhiều lần và đưa dữ liệu về trạng thái ban đầu:

```bash
docker exec -i tickeasy-infra-postgres-1 psql -U tickeasy -d analytics -v ON_ERROR_STOP=1 < docs/09-apis/requests/analytics/seed-test-data.sql
```

3. Analytics gọi Identity qua gRPC (`IDENTITY_GRPC_TARGET`) để kiểm tra vai trò hiện tại; Identity phải đang chạy. API gửi thanh toán công nợ cần `MINIO_ENABLED=true`.

Tài khoản (mật khẩu `P@ssw0rd`): `rep@tickeasy.test` là Quản lý tổ chức A; `event-manager@tickeasy.test` là Nhân viên quản lý sự kiện tổ chức A, không được xem quyết toán.

Id đầy đủ có dạng `00000000-0000-4000-8000-000000000501`.

| Settlement | Tổ chức | Trạng thái | Ghi chú |
|---|---|---|---|
| `...0501` | A | PARTIALLY_PAID | Có bảng kê 5 dòng, đã chi 5.000.000 trên 9.200.000 |
| `...0502` | A | ON_HOLD | Hold `REFUND_REQUEST` tham chiếu `...0d01` |
| `...0503` | A | APPROVED | Không giải ngân, công nợ `...0601` |
| `...0504` | B | CALCULATED | Công nợ `...0602`, tổ chức A không thấy |
| `...0505` | A | APPROVED | Công nợ `...0603` đã trả |
| `...0506` | A | APPROVED | Công nợ `...0604` có lần gửi chờ xác minh |

| Công nợ | Trạng thái | Thanh toán đã gửi |
|---|---|---|
| `...0601` | UNPAID, 150.000 | `TEST-DEBT-REJECTED` bị từ chối, được gửi lại |
| `...0602` | UNPAID, tổ chức B | |
| `...0603` | PAID, 30.000 | `TEST-DEBT-VERIFIED` đã xác minh |
| `...0604` | UNPAID, 90.000 | `TEST-DEBT-PENDING` đang chờ xác minh |

## 2. Danh sách request

| # | API | File |
|---|---|---|
| 01 | `GET api/v1/organizations/current/settlements` | [01-get-current-organization-settlements-request.md](01-get-current-organization-settlements-request.md) |
| 02 | `GET api/v1/organizations/current/settlements/{settlementId}` | [02-get-current-organization-settlement-request.md](02-get-current-organization-settlement-request.md) |
| 03 | `GET api/v1/organizations/current/settlements/{settlementId}/statement` | [03-get-current-organization-settlement-statement-request.md](03-get-current-organization-settlement-statement-request.md) |
| 04 | `GET api/v1/organizations/current/debts` | [04-get-current-organization-debts-request.md](04-get-current-organization-debts-request.md) |
| 05 | `GET api/v1/organizations/current/debts/{debtId}` | [05-get-current-organization-debt-request.md](05-get-current-organization-debt-request.md) |
| 06 | `POST api/v1/organizations/current/debts/{debtId}/payments` | [06-post-current-organization-debt-payments-request.md](06-post-current-organization-debt-payments-request.md) |

## 3. Hành vi đi kèm, không có API REST

gRPC `tickeasy.analytics.v1.SettlementHold` (cổng `ANALYTICS_GRPC_PORT`, mặc định 9096) cho Catalog gọi khi tiếp nhận yêu cầu hoàn tiền của BTC: `CheckRefundEligibility`, `PlaceRefundHold`, `ReleaseRefundHold`. Hợp đồng nằm ở `libs/tickeasy-common/common-grpc/src/main/proto/analytics/settlement_hold.proto`. Thử nhanh bằng grpcurl (server không bật reflection nên phải trỏ tới file proto):

```bash
grpcurl -plaintext -import-path libs/tickeasy-common/common-grpc/src/main/proto -proto analytics/settlement_hold.proto -d '{"organization_id":"00000000-0000-4000-8000-0000000000a1","event_id":"00000000-0000-4000-8000-000000000e03","refund_request_id":"00000000-0000-4000-8000-000000000d02"}' localhost:9096 tickeasy.analytics.v1.SettlementHold/PlaceRefundHold
```

Với `...0503` (APPROVED, chưa chi), lệnh trên thu hồi approval: `settlement_approval_revocations` có một dòng, settlement chuyển ON_HOLD. Gọi `ReleaseRefundHold` với `...0d02` đưa settlement về CALCULATED (không trở lại APPROVED). Với `...0501` (đã chi), `PlaceRefundHold` trả FAILED_PRECONDITION, trailer `error-code` = `ANALYTICS_SETTLEMENT_ALREADY_PAID_OUT`.
