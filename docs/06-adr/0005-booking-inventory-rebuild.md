# ADR-0005: Dựng lại tồn kho vé của Booking khi Redis mất dữ liệu

- **Trạng thái**: Proposed
- **Ngày**: 2026-11-28
- **Người quyết định**: Team Tickeasy

---

## Bối cảnh

Booking giữ số vé còn lại (`inventory_ga`, `inventory_total`) và trạng thái ghế (`seat_state`) chỉ trên Redis, để trừ kho nguyên tử bằng Lua script khi mở bán lớn ([luồng giữ chỗ](../03-architecture/ticket-reservation-flow.md) mục 2.2). Các key này chỉ được tạo một lần, khi Booking nhận `EVENT_APPROVED` từ Catalog.

Khi Redis bị xóa (bật lại production từ profile `off` theo [ADR-0004](0004-production-deployment.md), hoặc Redis mất dữ liệu):

- Mọi suất đã duyệt trước đó báo hết vé, vì không còn key tồn kho. Đã gặp trên production ngày 2026-11-28.
- Nếu sau đó Catalog gửi lại snapshot của sự kiện, kho được tạo lại đủ số vé mà không trừ vé đã bán, dẫn tới bán vượt số ghế.

Database PostgreSQL của Booking vẫn đủ dữ liệu để tính lại: tổng vé và ghế (`catalog_ticket_types`, `catalog_session_seats`) và vé đã đặt (`orders`, `order_items`).

## Quyết định

Giữ Redis làm nơi trừ kho, coi PostgreSQL của Booking là nguồn sự thật, và dựng lại kho khi Redis thiếu:

- Khi Booking khởi động, mỗi suất `SCHEDULED` chưa có `inventory_total` được dựng lại: tổng vé và ghế trừ vé, ghế thuộc đơn `PENDING_PAYMENT` hoặc `PAID`. Ghế đã đặt không trả về trạng thái trống.
- Có thể thêm job đối soát định kỳ, so Redis với PostgreSQL và ghi log khi lệch.

Đến khi hiện thực, sau mỗi lần bật lại từ `off` phải dựng lại kho bằng tay ([runbook đổi profile](../05-deployment/runbooks/profile-switch.md)).

## Phương án đã cân nhắc

### Phương án A: Dựng lại kho từ PostgreSQL khi Redis thiếu (chọn)

- **Ưu**: giữ tốc độ trừ kho trên Redis; tự hồi phục sau mỗi lần Redis trống; không cần sao lưu Redis.
- **Nhược**: thêm logic khởi động; nếu dựng lại trong lúc đang có người giữ chỗ thì các lượt giữ chưa thành đơn bị bỏ qua (chấp nhận được, chúng tự hết hạn sau vài phút).

### Phương án B: Lưu tồn kho trong PostgreSQL

- **Ưu**: không mất dữ liệu khi Redis mất.
- **Nhược**: mọi lượt giữ chỗ khóa cùng một dòng, không đạt p95 < 50 ms ở ≥ 1.000 request/giây (NFR02, NFR03).

### Phương án C: Bật lưu trữ bền vững cho Redis (RDB/AOF, sao lưu)

- **Ưu**: không đổi code.
- **Nhược**: không giúp khi Redis bị xóa hẳn ở profile `off`; tăng chi phí; khôi phục từ bản sao lưu cũ vẫn lệch với đơn mới.

## Hệ quả

- Bật lại từ `off` không còn bước dựng kho bằng tay, và không còn rủi ro bán vượt sau khi Redis trống.
- Tồn kho trên Redis trở thành dữ liệu dẫn xuất; mọi thay đổi trạng thái đơn ảnh hưởng tới kho phải ghi được vào PostgreSQL trước.
