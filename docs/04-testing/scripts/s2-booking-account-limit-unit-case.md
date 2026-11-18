# Kịch bản kiểm thử: Hạn mức vé mỗi tài khoản (S2-BK-U2)

> Kiểm chứng hạn mức vé mỗi tài khoản trong một sự kiện được tính bằng vé `PAID` + `PENDING_PAYMENT` + vé `HELD`, và vượt hạn mức thì không giữ chỗ.

---

## 1. Phạm vi và mục đích

- **Sprint / loại test:** Sprint 2 — Unit.
- **Checklist:** [Sprint 2, nhóm Nguyên](../../09-apis/sprints.md) — "Hạn mức vé mỗi tài khoản tính cả vé `PAID`, `PENDING_PAYMENT` và `HELD`".
- **Ý nghĩa:** Phát hiện lỗi bỏ sót trạng thái khi đếm vé (người mua gom vé vượt hạn mức), đếm nhầm đơn đã hủy/nháp, đơn của tài khoản hoặc sự kiện khác, hoặc sai ở biên đúng bằng hạn mức.
- **Căn cứ:** [ticket-reservation-flow.md](../../03-architecture/ticket-reservation-flow.md) mục 2.3 và sơ đồ pha 1 mục 1.2; [booking-reservation-business.md](../../02-business/booking-reservation-business.md) mục 2.1 và 3.1 (giới hạn cứng 2-4 vé/tài khoản/sự kiện).

---

## 2. Chuẩn bị

- **Môi trường:** `services/booking`, JUnit 5.
  - H1-H6: Mockito; mock `SessionBookingCache`, `SessionInventoryRedisRepository`, `ReservationRedisRepository`, `OrderItemRepository`, chỉ chạy luật hạn mức của `ReservationServiceImpl.create`.
  - Q1-Q2: câu JPQL `OrderItemRepository.sumTicketQuantity` không chạy được trên mock nên dùng `@DataJpaTest` + Testcontainers `postgres:17` (Flyway migrate, như `BookingMigrationIT`); mỗi ca rollback. Cần Docker đang chạy.
- **Điều kiện và dữ liệu:** Sự kiện đang mở bán, `maxTicketsPerAccount = 4`, hạng ghế và hạng vé đứng `maxPerOrder = 10` (để luật mỗi đơn không chặn trước). Ghế không có hàng/cột nên không áp luật ghế trống đơn lẻ.

---

## 3. Thực hiện và kỳ vọng

| Bước | Thực hiện | Kết quả mong đợi |
|---|---|---|
| H1 | Đã có 1 vé, xin 1 vé đứng | `SaleRules.LIMITED_ORDER_STATUSES` đúng {`PAID`, `PENDING_PAYMENT`}; `sumTicketQuantity` được gọi với đúng tài khoản, sự kiện, hai trạng thái đó và loại dòng `CANCELLED` |
| H2 | `PAID` + `PENDING_PAYMENT` = 2, xin 2 vé đứng (biên = 4) | Giữ chỗ thành công `HELD`, `totalQuantity = 2` |
| H3 | `PAID` + `PENDING_PAYMENT` = 3, xin 2 vé đứng (5 > 4) | `BOOKING_TICKET_LIMIT_EXCEEDED`, không gọi Lua giữ chỗ |
| H4 | Đã có 2, xin 1 ghế + 2 vé đứng (5 > 4) | `BOOKING_TICKET_LIMIT_EXCEEDED`, không gọi Lua; ghế và vé đứng đều được cộng |
| H5 | Đã có 2, đang có phiên `HELD` 2 vé trong sự kiện, xin thêm 1 (5 > 4) | Bị từ chối (`BOOKING_TICKET_LIMIT_EXCEEDED` hoặc `BOOKING_RESERVATION_ALREADY_ACTIVE`), không gọi Lua |
| H6 | Kiểm tra trước không thấy phiên `HELD` nhưng Lua trả `ACTIVE_RESERVATION` (phiên vừa được tạo song song) | `BOOKING_RESERVATION_ALREADY_ACTIVE` |
| Q1 | Tài khoản chưa có đơn trong sự kiện | Tổng = 0 |
| Q2 | Đơn `PAID` (dòng `VALID` 1, dòng không trạng thái 1, dòng `CANCELLED` 1), đơn `PENDING_PAYMENT` 2 vé, đơn `CANCELLED` 3, đơn `DRAFT` 1, đơn `PAID` 5 của tài khoản khác, đơn `PAID` 5 ở sự kiện khác | Tổng = 4 |

- **Đạt khi:** Mọi assertion đúng; không đạt nếu vượt hạn mức vẫn gọi Lua, biên đúng bằng hạn mức bị từ chối, hoặc tổng đếm khác 4 ở Q2.
- **Dọn dữ liệu (nếu cần):** Q1-Q2 tự rollback và container PostgreSQL tự hủy.

Code test: `services/booking/src/test/java/com/tickeasy/booking/service/impl/ReservationAccountLimitTest.java`, `services/booking/src/test/java/com/tickeasy/booking/repository/OrderItemAccountLimitQueryTest.java`.

Chỉ mô tả kịch bản tại đây; ghi kết quả chạy và số liệu vào [báo cáo tương ứng](../reports/s2-booking-account-limit-unit-case.md).
