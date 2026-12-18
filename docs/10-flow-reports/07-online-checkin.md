# Báo cáo luồng xử lý một lượt quét vé online

> Diễn giải điều gì xảy ra khi nhân viên soát vé quét QR của người mua trong lúc có mạng: kiểm tra quyền, khung giờ, chữ ký QR, ghi nhận check-in đúng một lần và trả kết quả. Nguồn thiết kế: [online-checkin-flow.md](../03-architecture/online-checkin-flow.md).

---

## 1. Tổng quan

**1.1. Mục tiêu**

- Trả kết quả trong dưới 1 giây (NFR04).
- Mỗi vé chỉ được check-in đúng một lần, kể cả khi nhiều cổng quét cùng lúc.
- Nhân viên bị thu hồi quyền phải bị chặn ngay ở lượt quét kế tiếp.

**1.2. Các kết quả có thể trả về**

| `result` | Khi nào |
|---|---|
| `ACCEPTED` | Vé hợp lệ, check-in thành công |
| `ALREADY_CHECKED_IN` | Vé đã được check-in trước đó |
| `WRONG_EVENT` | Vé thuộc sự kiện khác |
| `WRONG_SESSION` | Vé thuộc suất diễn khác |
| `INVALID` | Không có vé, sai chữ ký, mã quá hạn hoặc vé đã bị hủy |

Scanner App hiển thị mỗi kết quả bằng màu sắc, âm thanh và kiểu rung khác nhau.

**1.3. Thành phần tham gia**

| Thành phần | Vai trò |
|---|---|
| Scanner App | Quét QR, gửi lượt quét, hiển thị kết quả, cập nhật dữ liệu cục bộ |
| SQLite trên thiết bị | Dữ liệu vé dự phòng cho chế độ offline |
| API Gateway | Xác thực JWT, giới hạn tốc độ |
| Ticketing Service | Kiểm tra và ghi nhận check-in |
| Identity Service | Kiểm tra quyền `TICKET_SCAN` theo sự kiện |
| Catalog Service | Cho biết khung giờ soát vé của suất |
| PostgreSQL, Redis, Kafka | Lưu lượt quét, bộ đếm check-in, sự kiện `TICKET_CHECKED_IN` |

---

## 2. Luồng chính

Luồng chính: nhân viên còn quyền, suất đang trong giờ soát vé, mã QR hợp lệ, vé `VALID`.

```mermaid
---
config:
  theme: neutral
  look: classic
  sequence:
    mirrorActors: false
---
sequenceDiagram
    autonumber
    actor Staff as Nhân viên soát vé
    participant App as Scanner App
    participant Local as SQLite
    participant GW as API Gateway
    participant TK as Ticketing Service
    participant ID as Identity Service
    participant CT as Catalog Service
    participant DB as PostgreSQL
    participant RD as Redis
    participant KF as Kafka

    Staff->>App: Quét QR của người mua
    App->>App: Sinh scanId, scannedAt bằng giờ thiết bị cộng clockOffset
    App->>GW: POST /checkin-scans gồm scanId, qrPayload, eventId, sessionId, scannedAt
    GW->>TK: Chuyển tiếp kèm accountId
    par Kiểm tra quyền
        TK->>ID: gRPC CheckEventPermission TICKET_SCAN
        ID-->>TK: allowed
    and Lấy khung giờ
        TK->>CT: gRPC GetSession
        CT-->>TK: checkinOpensAt, checkinClosesAt
    end
    TK->>DB: Tìm checkin_scans theo scanId, chưa có
    TK->>TK: Tách qrPayload thành ticketId, step, signature
    TK->>DB: Đọc vé theo ticketId
    TK->>TK: Chữ ký đúng, step lệch không quá 1, đúng sự kiện và suất, vé VALID
    TK->>DB: UPDATE vé CHECKED_IN WHERE status VALID, cập nhật 1 dòng
    TK->>DB: INSERT checkin_scans ACCEPTED, commit
    TK->>RD: INCR checkin_count theo sessionId
    TK-)KF: TICKET_CHECKED_IN
    TK-->>App: ACCEPTED, hạng vé, ghế, tên khách đã che
    App->>Local: Cập nhật vé thành CHECKED_IN
    App-->>Staff: Màu xanh, âm thanh, rung báo thành công
```

**Diễn giải từng bước**

1. **Tạo lượt quét.** Scanner App sinh `scanId` (UUID) và `scannedAt = giờ thiết bị + clockOffset`. `clockOffset` lấy từ lần tải dữ liệu vé gần nhất.
2. **Gửi lên server.** `POST /api/v1/checkin-scans` kèm `scanId`, `qrPayload`, `eventId`, `sessionId`, `scannedAt`.
3. **Kiểm tra song song.** Ticketing gọi cùng lúc Identity (quyền `TICKET_SCAN` với sự kiện) và Catalog (khung giờ soát vé), để tổng thời gian dưới 1 giây.
4. **Chống trùng lượt quét.** Ticketing tìm `checkin_scans` có `id = scanId`. Chưa có thì xử lý tiếp.
5. **Kiểm tra QR và vé theo thứ tự cố định:**
   1. Chữ ký QR: `HMAC-SHA256(qr_secret_hash, ticketId + step)` khớp và `step` lệch không quá ±1 so với giờ server;
   2. Đúng sự kiện;
   3. Đúng suất diễn;
   4. Trạng thái vé.

   Chữ ký được kiểm tra trước để mã giả không làm lộ thông tin gì về vé.
6. **Ghi nhận check-in nguyên tử.** `UPDATE tickets SET status = CHECKED_IN, checked_in_at = scannedAt WHERE id = ticketId AND status = VALID`. Cập nhật được 1 dòng thì ghi `checkin_scans` với `ACCEPTED`, `method = QR_SCAN`. Hai việc này nằm trong cùng một transaction.
7. **Sau khi commit.** Ticketing tăng bộ đếm `checkin_count:{sessionId}` trên Redis và phát `TICKET_CHECKED_IN`.
8. **Phản hồi.** Ticketing trả kết quả kèm hạng vé, ghế và tên khách đã che. Scanner App cập nhật vé trong SQLite thành `CHECKED_IN` và báo hiệu cho nhân viên.

---

## 3. Các trường hợp riêng

**3.1. Nhân viên không có hoặc vừa bị thu hồi quyền soát vé**

- **Khi nào xảy ra:** Identity trả về không có quyền `TICKET_SCAN` với sự kiện.
- **Cách xử lý:** Ticketing trả `403 CHECKIN_ACCESS_DENIED`. Scanner App xóa dữ liệu vé offline của sự kiện và đóng phiên soát vé.
- **Kết quả:** quyền được kiểm tra ở **mỗi** lượt quét, nên nhân viên bị gỡ quyền bị chặn ngay ở thao tác kế tiếp.

**3.2. Suất diễn không trong giờ soát vé**

- **Khi nào xảy ra:** suất không thuộc `eventId`, đã bị hủy, hoặc thời điểm quét nằm ngoài `checkinOpensAt` đến `checkinClosesAt`.
- **Cách xử lý:** Ticketing trả `409 CHECKIN_SESSION_UNAVAILABLE`.
- **Kết quả:** nhân viên thấy thông báo suất chưa mở hoặc đã đóng soát vé.

**3.3. Gửi lại cùng một lượt quét**

- **Khi nào xảy ra:** request bị timeout và Scanner App gửi lại với cùng `scanId`.
- **Cách xử lý:** `scanId` chính là `checkin_scans.id`. Nếu đã có, Ticketing trả lại đúng kết quả đã ghi lần trước.
- **Kết quả:** không sinh lượt quét mới, không check-in hai lần.

**3.4. Mã QR không hợp lệ**

- **Khi nào xảy ra:** sai chữ ký (mã giả), `step` lệch quá ±1 (ảnh chụp cũ, mã hết hạn), không tìm thấy vé, hoặc vé `VOIDED`.
- **Cách xử lý:** kết quả là `INVALID`. Nếu tìm thấy vé thì lượt quét được ghi vào `checkin_scans`. Nếu không xác định được vé thì chỉ ghi log kèm `trace_id`, vì `checkin_scans` bắt buộc có `ticket_id`.
- **Kết quả:** người mua không được vào. Vé đã hủy cũng trả `INVALID`, vì nghiệp vụ không định nghĩa kết quả riêng cho vé hủy.

**3.5. Vé của sự kiện hoặc suất khác**

- **Khi nào xảy ra:** chữ ký đúng nhưng `event_id` hoặc `session_id` của vé khác với phiên đang soát.
- **Cách xử lý:** trả `WRONG_EVENT` hoặc `WRONG_SESSION` và ghi `checkin_scans` với kết quả tương ứng.
- **Kết quả:** nhân viên hướng dẫn người mua sang đúng suất hoặc đúng cổng.

**3.6. Vé đã được check-in**

- **Khi nào xảy ra:** vé đang `CHECKED_IN`.
- **Cách xử lý:** trả `ALREADY_CHECKED_IN` kèm `firstCheckedInAt`, ghi `checkin_scans`. Scanner App cũng cập nhật vé cục bộ thành `CHECKED_IN`.
- **Kết quả:** nhân viên biết vé đã vào lúc nào để xử lý tranh chấp.

**3.7. Hai cổng quét cùng một vé cùng lúc**

- **Khi nào xảy ra:** hai thiết bị gửi lượt quét cho cùng vé gần như đồng thời, và cả hai đều đọc thấy vé `VALID`.
- **Cách xử lý:** kết quả `ACCEPTED` chỉ được quyết định bởi câu lệnh `UPDATE ... WHERE status = VALID`, không dựa trên trạng thái vừa đọc. Chỉ một request cập nhật được dòng. Request kia cập nhật 0 dòng, ghi `ALREADY_CHECKED_IN` rồi đọc lại `checked_in_at` để trả về.
- **Kết quả:** một vé không bao giờ cho hai người vào.

**3.8. Server phản hồi chậm hơn 1 giây**

- **Khi nào xảy ra:** mạng yếu hoặc server quá tải.
- **Cách xử lý:** Scanner App gửi lại với cùng `scanId`. Nếu vẫn không có phản hồi trong ngưỡng 1 giây, Scanner App chuyển sang xác thực bằng dữ liệu cục bộ (xem [08-offline-checkin.md](08-offline-checkin.md)) và đồng bộ lượt quét này sau, vẫn với cùng `scanId`.
- **Kết quả:** hàng người vào cổng không bị dừng. Lượt quét không bị ghi hai lần khi đồng bộ.

**3.9. Redis hoặc Kafka lỗi sau khi đã check-in**

- **Khi nào xảy ra:** lệnh `INCR` hoặc việc phát `TICKET_CHECKED_IN` thất bại.
- **Cách xử lý:** hai bước này chỉ chạy sau khi transaction đã commit, nên lỗi không ảnh hưởng kết quả trả về.
- **Kết quả:** check-in vẫn thành công. Bộ đếm có thể dựng lại từ các lượt `ACCEPTED` trong `checkin_scans`.

**3.10. Thời điểm check-in lấy theo thiết bị**

- **Khi nào xảy ra:** mọi lượt quét.
- **Cách xử lý:** `checked_in_at` và `scanned_at` lấy theo `scannedAt` của thiết bị (đã hiệu chỉnh bằng `clockOffset`), không lấy giờ server.
- **Kết quả:** lượt quét online và lượt quét offline đồng bộ sau được so sánh trên cùng một mốc khi áp dụng quy tắc First-Scan Wins.

---

## 4. Đối chiếu với code

> Đối chiếu ngày 18/12/2026 trên nhánh `main` (commit `5b2f079`), gồm `CheckinServiceImpl`, `CheckinPersistenceService` và `DynamicQrVerifier` ở Ticketing.

**4.1. Chưa triển khai hoặc chưa nối xong**

Không thấy bước nào của luồng này bị thiếu.

**4.2. Khác thiết kế nhưng vẫn xử lý được**

| Điểm | Thiết kế | Code hiện tại |
|---|---|---|
| Check-in thủ công khi online | Chỉ có ở luồng offline | API online cũng nhận `method = MANUAL` kèm `ticketId`, khi đó bỏ qua bước kiểm tra chữ ký |
| Phát `TICKET_CHECKED_IN` | Phát lên Kafka sau khi commit | Ghi outbox trong cùng transaction với lượt check-in, nên sự kiện không bị mất. Bộ đếm Redis vẫn tăng sau khi commit |
| Thứ tự kiểm tra | Kiểm tra trùng `scanId` ngay sau khi lấy quyền và khung giờ | Như thiết kế. Hệ quả: một lượt quét đã ghi, nếu được gửi lại sau `checkinClosesAt`, sẽ nhận `409 CHECKIN_SESSION_UNAVAILABLE` thay vì kết quả cũ |
| Identity không phản hồi | Chưa nêu | Trả `503 TICKET_IDENTITY_UNAVAILABLE` |
