# Kịch bản kiểm thử: QR động, khóa HMAC của vé (S2-TK-U1)

- **Sprint / loại test:** Sprint 2, Unit, nhóm Nguyên.
- **Checklist:** [sprints.md](../../09-apis/sprints.md): "QR động: HMAC theo `ticketId` và `step`, chấp nhận lệch ±1 bước".
- **Phạm vi thực tế:** Ticketing chỉ có hàm sinh khóa `qr_secret_hash = Base64(HMAC-SHA256(secretKey, ticketId + sessionId))` khi phát vé. Chữ ký theo `step` do Web App tạo và chưa có hàm verify (±1 bước) nên chưa test được.
- **Ý nghĩa:** Phát hiện khóa QR sai công thức, trùng giữa các vé, hoặc phát vé khi thiếu khóa hệ thống.
- **Căn cứ:** dynamic-qr-flow.md mục 2, ticket-reservation-flow.md 1.4.
- **Môi trường:** `services/ticketing`, JUnit 5 + Mockito (mock `TicketRepository`, `OutboxWriter`, `Clock` cố định).
- **Ca:** Q1 khớp HMAC tính độc lập; Q2 khác nhau theo vé và theo khóa; Q3 thiếu khóa (null/rỗng) thì ném lỗi và không lưu.
- **Code test:** `services/ticketing/src/test/java/com/tickeasy/ticketing/service/impl/TicketQrSecretTest.java`.
- **Báo cáo:** [s2-booking-payment.md](../reports/s2-booking-payment.md).
