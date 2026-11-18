# Kịch bản kiểm thử: Tranh chấp giữ chỗ đồng thời trên Redis thật (S2-BK-I1)

> Kiểm chứng 1.000 request giữ chỗ đồng thời cho cùng một ghế hoặc cùng lượng vé đứng cuối không làm bán vượt.

---

## 1. Phạm vi và mục đích

- **Sprint / loại test:** Sprint 2 — Integration.
- **Checklist:** [Sprint 2, nhóm Nguyên](../../09-apis/sprints.md) — "Nhiều request giữ cùng ghế hoặc tranh vé cuối cùng lúc trên Redis thật: không bán vượt (NFR03)".
- **Ý nghĩa:** Phát hiện race condition giữa kiểm tra và ghi trong luồng giữ chỗ (bán trùng ghế, kho vé đứng âm, tổng tồn kho lệch, bản ghi giữ chỗ thừa) khi nhiều người mua cùng bấm.
- **Căn cứ:** [software-requirement.md](../../01-requirement/software-requirement.md) NFR03 (không bán vượt khi có ≥ 1.000 request đặt vé đồng thời); [booking-reservation-business.md](../../02-business/booking-reservation-business.md) mục 1.2, 2.2; [ticket-reservation-flow.md](../../03-architecture/ticket-reservation-flow.md) mục 2.2.

---

## 2. Chuẩn bị

- **Môi trường:** `services/booking`, JUnit 5 + Testcontainers `redis:7.4`. Chạy thật `ReservationServiceImpl`, `ReservationRedisRepository`, `SessionInventoryRedisRepository` và Lua script trên Redis container. Mock read model Catalog (`SessionBookingCache`) và số vé đã mua (`OrderItemRepository` trả 0) vì không tham gia tranh chấp. Cần Docker đang chạy.
- **Điều kiện và dữ liệu:** Redis `FLUSHALL` trước mỗi ca. Sự kiện đang mở bán, hạn mức 10 vé/tài khoản. Mỗi request dùng một tài khoản ngẫu nhiên khác nhau (không bị luật một phiên giữ chỗ/tài khoản chặn).
- **Mô hình đồng thời:** 1.000 request trên 1.000 luồng nền tảng, chờ đủ cả 1.000 luồng sẵn sàng rồi mở cùng một cổng (`CountDownLatch`). Đo số request đang chạy cùng lúc lớn nhất phía client và thời gian từ lúc mở cổng đến khi xong.

---

## 3. Thực hiện và kỳ vọng

| Bước | Thực hiện | Kết quả mong đợi |
|---|---|---|
| C1 | Kho 1 ghế A1 (tổng 1). 1.000 request cùng giữ A1 | Đúng 1 `HELD`, 999 `BOOKING_SEAT_UNAVAILABLE`, không lỗi khác; `seat_lock` A1 là `reservationId` của người thắng; tổng còn 0; đúng 1 khóa `reservation:*` |
| C2 | Kho 1 vé đứng (tổng 1). 1.000 request mỗi request 1 vé | Đúng 1 `HELD`, 999 `BOOKING_TICKETS_SOLD_OUT`; kho vé đứng 0; tổng 0; đúng 1 `reservation:*` |
| C3 | Kho 50 vé đứng. 1.000 request số lượng 1-4 (seed cố định `20261112`) | Tổng vé được giữ ≤ 50; kho vé đứng = 50 − tổng giữ và ≥ 0; tổng tồn kho khớp; mọi request bị từ chối đều là `BOOKING_TICKETS_SOLD_OUT`; số giữ + số từ chối = 1.000; số `reservation:*` = số giữ thành công |

- **Đạt khi:** Cả 3 ca đúng mọi assertion; không đạt nếu có hơn 1 người giữ cùng ghế/vé cuối, kho âm, tổng lệch hoặc có lỗi ngoài mã nghiệp vụ mong đợi.
- **Dọn dữ liệu (nếu cần):** Container Redis tự hủy; không chạy trên Redis dùng chung.

Code test: `services/booking/src/test/java/com/tickeasy/booking/integration/ReservationConcurrencyRedisIT.java`.

Chỉ mô tả kịch bản tại đây; ghi kết quả chạy và số liệu vào [báo cáo tương ứng](../reports/s2-booking-reservation-concurrency-integration-case.md).
