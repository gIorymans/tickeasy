# Báo cáo unit test Sprint 2: Booking, Payment, Ticketing (Nguyên)

- **Ngày chạy:** 2026-11-18, branch `main`, có thay đổi chưa commit. JDK 21, `mvn -o`, không cần Docker.
- **Phạm vi:** chỉ unit test. Integration, E2E, load chưa chạy trong báo cáo này.

## Kết quả

| Checklist (sprints.md, Unit test) | Test | Số test | Kết quả |
|---|---|---|---|
| Tính tiền checkout | `CheckoutPricingTest` (19, kịch bản [s2-booking-checkout-pricing-unit-case](../scripts/s2-booking-checkout-pricing-unit-case.md)), `CheckoutServicePricingTest` (5) | 24 | 24 pass, 0 fail |
| QR động (một phần) | `TicketQrSecretTest` ([kịch bản](../scripts/s2-ticketing-qr-secret-unit-case.md)) | 3 | 3 pass, 0 fail |
| Webhook MoMo | không viết | 0 | Chưa triển khai (chưa có sandbox) |
| Lua giữ chỗ, hạn mức tài khoản | đã có từ trước, không chạy lại | - | - |

- **QR động:** chỉ có hàm sinh khóa `qr_secret_hash`; chưa có hàm verify theo `ticketId` + `step` và lệch ±1 bước (chữ ký theo step do Web App tạo). Phần này chưa test, dòng sprint chưa tick.
- **Catalog:** sửa test-compile cho ID session/ticket type chuyển sang UUID string; chạy unit test catalog (không chạy IT): 56 test, 0 fail, 0 error. `SprintOneCatalogIT` chỉ biên dịch, không chạy.
- **Ghi chú môi trường:** chạy `-pl services/catalog` không có `-am` dùng jar `common-core` cũ trong `~/.m2` nên lỗi `NoSuchFieldError` giả (5 test); chạy với `-am` thì pass. Không phải lỗi sản phẩm.
- **Bug production phát hiện:** không.

## Lệnh chạy

```
export JAVA_HOME="/c/Program Files/Eclipse Adoptium/jdk-21.0.12.8-hotspot"; export PATH="$JAVA_HOME/bin:$PATH"
mvn -o -pl services/booking,services/ticketing -am test -Dsurefire.failIfNoSpecifiedTests=false -Dtest='TicketQrSecretTest,CheckoutPricingTest,CheckoutServicePricingTest'
mvn -o -pl services/catalog -am test -Dsurefire.failIfNoSpecifiedTests=false -Dtest='com.tickeasy.catalog.**.*Test'
```
