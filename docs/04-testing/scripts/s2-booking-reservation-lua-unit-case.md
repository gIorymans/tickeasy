# Kịch bản kiểm thử: Lua script giữ chỗ và nhả chỗ (S2-BK-U1)

> Kiểm chứng script HOLD/RELEASE của `ReservationRedisRepository` từ chối ghế đã giữ, không để tồn kho vé đứng âm và nhả chỗ gọi lặp không lỗi, không hoàn kho lần hai.

---

## 1. Phạm vi và mục đích

- **Sprint / loại test:** Sprint 2 — Unit.
- **Checklist:** [Sprint 2, nhóm Nguyên](../../09-apis/sprints.md) — "Lua script giữ chỗ: ghế đã giữ bị từ chối, tồn kho vé đứng không âm, nhả chỗ gọi lặp không lỗi".
- **Ý nghĩa:** Phát hiện lỗi bán trùng ghế, trừ kho vé đứng xuống dưới 0, ghi dở khi một mục bị từ chối, và hoàn kho nhiều lần khi DELETE giữ chỗ bị gọi lặp.
- **Căn cứ:** [booking-reservation-business.md](../../02-business/booking-reservation-business.md) mục 1.2, 2.2; [ticket-reservation-flow.md](../../03-architecture/ticket-reservation-flow.md) mục 1.2, 2.2.

---

## 2. Chuẩn bị

- **Môi trường:** `services/booking`, JUnit 5. Lua chỉ chạy được trên Redis thật nên dùng Testcontainers `redis:7.4` (cùng bản với `infra/compose`), không dựng Spring context. Ca L4 gọi `ReservationServiceImpl` với repository Redis thật; read model Catalog (`SessionBookingCache`) và `OrderItemRepository` được mock. Cần Docker đang chạy.
- **Điều kiện và dữ liệu:** Redis được `FLUSHALL` trước mỗi ca. Tồn kho khởi tạo bằng `SessionInventoryRedisRepository` (`inventory_ga`, `seat_state`, `inventory_total`) với suất `…401`, hạng vé đứng `…302`, ghế `…601`, `…602`; mỗi lượt giữ dùng tài khoản và `reservationId` ngẫu nhiên.

---

## 3. Thực hiện và kỳ vọng

| Bước | Thực hiện | Kết quả mong đợi |
|---|---|---|
| L1 | Kho 10 vé đứng, 2 ghế. Người A giữ ghế A1. Người B giữ [A2, A1] + 1 vé đứng | B nhận `SEAT_UNAVAILABLE`, `itemIndex = 1`; khóa A1 vẫn của A; A2 không bị khóa; vé đứng còn 10; tổng còn 11; không có `reservation:{B}`, `reservation_active` của B; `reservation_expiry` chỉ có 1 phần tử |
| L2 | Kho 3 vé đứng, 1 ghế. Lần lượt xin 4, 3, 1 vé đứng; sau đó xin ghế A1 + 1 vé đứng | 4 vé: `SOLD_OUT`, remaining 3, kho 3. 3 vé: `HELD`, kho 0. 1 vé: `SOLD_OUT`, remaining 0, kho 0. Ghế + vé đứng: `SOLD_OUT`, A1 không bị khóa, kho 0, tổng 1 |
| L3 | Kho 5 vé đứng, 1 ghế. A giữ A1 + 2 vé; nhả 1 lần; B giữ A1 + 1 vé; A nhả thêm 2 lần | Lần nhả đầu `RELEASED`, kho về 5, tổng 6, khóa A1 và `reservation_active` bị xóa, bỏ khỏi `reservation_expiry`. Hai lần nhả sau vẫn trả `RELEASED`, kho giữ 4, tổng 4, khóa A1 vẫn của B, bản ghi A ở `RELEASED` |
| L4 | Qua `ReservationServiceImpl`: tạo giữ chỗ A1 + 2 vé đứng, gọi `release` hai lần | Cả hai lần trả `RELEASED`, không ném lỗi; kho vé đứng về 5, tổng 6, A1 không bị khóa |

- **Đạt khi:** Mọi assertion của 4 ca đúng; không đạt nếu có ghế bị khóa trùng, kho âm, ghi dở hoặc kho tăng ở lần nhả lặp.
- **Dọn dữ liệu (nếu cần):** Container Redis tự hủy sau khi chạy; không đụng Redis dùng chung.

Code test: `services/booking/src/test/java/com/tickeasy/booking/repository/ReservationLuaScriptTest.java`.

Chỉ mô tả kịch bản tại đây; ghi kết quả chạy và số liệu vào [báo cáo tương ứng](../reports/s2-booking-reservation-lua-unit-case.md).
