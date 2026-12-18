# Báo cáo luồng soát vé offline và đồng bộ lại

> Diễn giải cách Scanner App tiếp tục soát vé khi mất mạng bằng dữ liệu tải sẵn, rồi đồng bộ các lượt quét lên server và giải quyết xung đột khi nhiều thiết bị cùng quét một vé. Nguồn thiết kế: [offline-checkin-flow.md](../03-architecture/offline-checkin-flow.md).

---

## 1. Tổng quan

**1.1. Mục tiêu**

- Cổng vào không bị dừng khi địa điểm mất sóng hoặc server phản hồi chậm hơn 1 giây.
- Khi có mạng lại, mọi lượt quét được ghi nhận đúng một lần trên server.
- Khi hai thiết bị offline cùng cho một vé vào, hệ thống xác định lượt nào hợp lệ theo quy tắc **First-Scan Wins**: lượt quét sớm nhất thắng.

**1.2. Luồng gồm ba giai đoạn**

1. **Chuẩn bị (khi có mạng):** tải toàn bộ vé của suất diễn về SQLite trên thiết bị.
2. **Soát vé offline:** kiểm tra QR bằng dữ liệu cục bộ và xếp lượt quét vào hàng đợi.
3. **Đồng bộ (khi có mạng lại):** gửi hàng đợi lên server theo lô, server xử lý theo thứ tự thời gian quét.

**1.3. Thành phần tham gia**

| Thành phần | Vai trò |
|---|---|
| Scanner App | Tải dữ liệu, kiểm tra QR cục bộ, quản lý hàng đợi đồng bộ |
| SQLite (mã hóa) | Lưu vé, khung giờ soát vé, `clockOffset`, hàng đợi lượt quét |
| Ticketing Service | Cung cấp danh sách vé, xử lý lô đồng bộ, áp dụng First-Scan Wins |
| Identity Service | Kiểm tra quyền `TICKET_SCAN` |
| Catalog Service | Cung cấp khung giờ soát vé |

---

## 2. Luồng chính

Luồng chính: nhân viên tải dữ liệu khi có mạng, mất mạng giữa ca, quét vé hợp lệ offline, rồi có mạng lại và đồng bộ thành công không xung đột.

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
    participant DB as PostgreSQL

    Note over Staff,DB: Giai đoạn 1 - Chuẩn bị khi có mạng
    Staff->>App: Chọn sự kiện và suất diễn
    loop Từng trang cho đến khi has_next bằng false
        App->>GW: GET /tickets theo eventId, sessionId, page
        GW->>TK: Chuyển tiếp kèm accountId
        TK->>TK: Kiểm tra quyền TICKET_SCAN và lấy khung giờ
        TK->>DB: Đọc vé theo session_id
        TK-->>App: Danh sách vé, checkinOpensAt, checkinClosesAt, serverTime
        App->>Local: Ghi vé, khóa QR, thông tin hiển thị đã che
    end
    App->>Local: Lưu khung giờ soát vé và clockOffset

    Note over Staff,DB: Giai đoạn 2 - Mất mạng hoặc online chậm hơn 1 giây
    Staff->>App: Quét QR
    App->>App: Sinh scanId, scannedAt bằng giờ thiết bị cộng clockOffset
    App->>Local: Đọc vé theo ticketId
    App->>App: Trong khung giờ, chữ ký đúng, đúng sự kiện và suất, vé VALID
    App->>Local: Transaction gồm vé CHECKED_IN và thêm lượt quét vào hàng đợi
    App-->>Staff: ACCEPTED kèm dấu hiệu đang offline

    Note over Staff,DB: Giai đoạn 3 - Có mạng trở lại
    App->>Local: Đọc lượt chưa đồng bộ, sắp theo scannedAt
    loop Mỗi lô tối đa 200 lượt
        App->>GW: POST /checkin-scan-batches
        GW->>TK: Chuyển tiếp kèm accountId
        TK->>TK: Kiểm tra quyền hiện tại và khung giờ
        loop Từng lượt theo scannedAt tăng dần, mỗi lượt một transaction
            TK->>DB: Chưa có scanId, SELECT vé FOR UPDATE
            TK->>TK: Kiểm tra chữ ký theo scannedAt
            TK->>DB: Vé CHECKED_IN, ghi checkin_scans ACCEPTED, commit
        end
        TK-->>App: Kết quả theo từng scanId, accessRevoked bằng false
        App->>Local: Đánh dấu đã đồng bộ, cập nhật vé theo kết quả server
    end
    App->>App: Tải lại danh sách vé như giai đoạn 1
```

**Diễn giải từng bước**

1. **Tải dữ liệu vé.** Scanner App gọi `GET /api/v1/tickets?eventId=&sessionId=&page=&page_size=` theo từng trang. Mỗi trang đều kiểm tra quyền soát vé. Mỗi vé lưu `id`, `event_id`, `session_id`, `status`, `qr_secret_hash`, `checked_in_at`, hạng vé, ghế, tên và số điện thoại đã che, cùng hash số điện thoại. Cuối cùng App lưu khung giờ soát vé và `clockOffset = serverTime − giờ thiết bị`.
2. **Chuyển sang offline.** Khi mất mạng hoặc request online quá 1 giây, App tự xác thực bằng SQLite.
3. **Kiểm tra cục bộ.** App tách `qrPayload` thành `ticketId`, `step`, `signature` và kiểm tra theo cùng công thức HMAC với server. `step` được so với `scannedAt`, lệch tối đa ±1.
4. **Ghi nhận cục bộ.** Với `ACCEPTED`, trong một transaction SQLite App đổi vé thành `CHECKED_IN` (`checked_in_at = scannedAt`) và thêm lượt quét vào hàng đợi. Màn hình có dấu hiệu cho biết đang offline.
5. **Đồng bộ.** Khi có mạng, App đọc hàng đợi theo `scannedAt` tăng dần và gửi `POST /api/v1/checkin-scan-batches`, mỗi lô tối đa 200 lượt kèm `syncBatchId`.
6. **Server xử lý từng lượt.** Mỗi lượt là một transaction riêng. Server bỏ qua lượt đã có `scanId`, khóa dòng vé bằng `SELECT ... FOR UPDATE`, kiểm tra khung giờ và chữ ký theo `scannedAt` (không theo giờ hiện tại), rồi cập nhật vé và ghi `checkin_scans` kèm `sync_batch_id`. Khi vé chuyển `VALID → CHECKED_IN`, server tăng bộ đếm Redis và phát `TICKET_CHECKED_IN`.
7. **Cập nhật thiết bị.** App đánh dấu các lượt đã đồng bộ, cập nhật vé theo kết quả server, rồi tải lại toàn bộ danh sách vé. Bảng `tickets` không có cột thời điểm cập nhật nên không tải theo phần thay đổi được.

---

## 3. Các trường hợp riêng

**3.1. Không có quyền khi tải dữ liệu**

- **Khi nào xảy ra:** nhân viên không có quyền `TICKET_SCAN` với sự kiện ở giai đoạn chuẩn bị.
- **Cách xử lý:** Ticketing trả `403 CHECKIN_ACCESS_DENIED`. App xóa dữ liệu vé offline của sự kiện và đóng phiên soát vé.
- **Kết quả:** thiết bị không giữ dữ liệu vé của sự kiện mà nhân viên không được phép soát.

**3.2. Kết quả khác ACCEPTED khi quét offline**

- **Khi nào xảy ra:** ngoài khung giờ soát vé, không có vé trong SQLite, sai chữ ký, `step` lệch quá ±1, vé `VOIDED`, sai sự kiện, sai suất, hoặc vé đã `CHECKED_IN` trên chính thiết bị này.
- **Cách xử lý:** App trả `INVALID`, `WRONG_EVENT`, `WRONG_SESSION` hoặc `ALREADY_CHECKED_IN` theo cùng quy tắc với luồng online. Nếu tìm thấy vé, lượt quét vẫn được đưa vào hàng đợi để server lưu vết.
- **Kết quả:** nhân viên xử lý tại cổng như khi online.

**3.3. Hai thiết bị offline cùng cho một vé vào**

- **Khi nào xảy ra:** người mua (hoặc người cầm ảnh chụp) qua hai cổng khác nhau trong lúc cả hai thiết bị đều offline. Mỗi thiết bị chỉ biết dữ liệu của mình nên đều báo `ACCEPTED`.
- **Cách xử lý:** server áp dụng First-Scan Wins khi đồng bộ:
  - Vé còn `VALID`: lượt đến trước được `ACCEPTED`;
  - Vé đã `CHECKED_IN` và lượt mới có `scannedAt` **sớm hơn** `checked_in_at` hiện tại: lượt mới thành `ACCEPTED`, `checked_in_at` được lùi về `scannedAt`, lượt `ACCEPTED` cũ (kể cả lượt online) chuyển thành `ALREADY_CHECKED_IN`;
  - Vé đã `CHECKED_IN` và lượt mới **không sớm hơn**: lượt mới ghi `ALREADY_CHECKED_IN`.

  Bộ đếm và sự kiện `TICKET_CHECKED_IN` chỉ phát sinh một lần khi vé chuyển từ `VALID` sang `CHECKED_IN`, nên việc đổi lượt thắng không làm sai số lượt check-in.
- **Kết quả:** lịch sử ghi nhận đúng lượt vào đầu tiên. Thiết bị có lượt bị bác bỏ hiển thị danh sách các lượt "đã báo ACCEPTED nhưng server trả kết quả khác" để nhân viên biết và xử lý.

**3.4. Bị thu hồi quyền trong lúc offline**

- **Khi nào xảy ra:** admin gỡ quyền nhân viên khi thiết bị đang mất mạng.
- **Cách xử lý:** theo nghiệp vụ, các lượt quét đã thực hiện vẫn được đồng bộ. Server xử lý lô bình thường nhưng trả `accessRevoked = true`. App xóa dữ liệu vé của sự kiện và đóng phiên soát vé thay vì tải lại danh sách.
- **Kết quả:** không mất dữ liệu ra vào đã diễn ra. Nhân viên không thể soát vé tiếp.

**3.5. Lô bị gửi lại hoặc lượt quét đã từng gửi online**

- **Khi nào xảy ra:** mạng chập chờn khiến App gửi lại cùng lô, hoặc một lượt quét đã gửi online bị timeout rồi được chuyển sang hàng đợi offline.
- **Cách xử lý:** server nhận diện lượt quét bằng `scanId` (cũng là `checkin_scans.id`). Lượt đã có thì bỏ qua và trả kết quả cũ.
- **Kết quả:** mỗi lượt quét chỉ được ghi một lần.

**3.6. Một lượt quét lỗi trong lô**

- **Khi nào xảy ra:** một lượt có dữ liệu sai hoặc gặp lỗi khi ghi.
- **Cách xử lý:** mỗi lượt là một transaction riêng nên lượt lỗi không kéo theo cả lô. Khóa dòng vé bằng `FOR UPDATE` cũng cho phép nhiều thiết bị đồng bộ song song an toàn.
- **Kết quả:** các lượt hợp lệ khác trong lô vẫn được ghi nhận.

**3.7. Thiết bị gửi lượt quét giả với thời điểm tùy ý**

- **Khi nào xảy ra:** cố tình sửa `scannedAt` để chiếm lượt thắng First-Scan Wins.
- **Cách xử lý:** server kiểm tra chữ ký QR theo `scannedAt`. Vì `step` trong mã QR phải khớp `scannedAt` (±1 bước), không thể khai một thời điểm không khớp với mã đã quét thật.
- **Kết quả:** chặn việc làm giả thời điểm quét.

**3.8. Check-in thủ công khi offline**

- **Khi nào xảy ra:** người mua không mở được QR, nhân viên tìm vé theo số điện thoại.
- **Cách xử lý:** App tìm vé bằng hash số điện thoại trong SQLite. Lượt check-in vào hàng đợi với `method = MANUAL`, kèm `ticketId` và không có `qrPayload`. Khi đồng bộ, server bỏ qua bước kiểm tra chữ ký, các bước còn lại như lượt quét QR.
- **Kết quả:** vẫn hỗ trợ khách gặp sự cố với điện thoại.

**3.9. Tải lại dữ liệu khi còn lượt chưa đồng bộ**

- **Khi nào xảy ra:** App cần làm mới danh sách vé.
- **Cách xử lý:** App luôn đồng bộ hết hàng đợi trước rồi mới tải lại.
- **Kết quả:** không ghi đè trạng thái `CHECKED_IN` cục bộ chưa được gửi lên server.

**3.10. Bảo vệ dữ liệu trên thiết bị**

- **Khi nào xảy ra:** suốt thời gian dữ liệu nằm trên điện thoại.
- **Cách xử lý:**
  - SQLite bắt buộc mã hóa;
  - Số điện thoại chỉ lưu dạng đã che (để hiển thị) và dạng hash (để tìm kiếm), không lưu bản gốc;
  - `qr_secret_hash` phải có để kiểm tra QR offline, nên được bảo vệ cùng cơ sở dữ liệu đã mã hóa;
  - Dữ liệu bị xóa khi nhân viên đăng xuất, khi bị thu hồi quyền, hoặc khi suất đã qua `checkinClosesAt`.
- **Kết quả:** thiết bị bị mất không làm lộ thông tin khách hàng hay khóa QR.

---

## 4. Đối chiếu với code

> Đối chiếu ngày 18/12/2026 trên nhánh `main` (commit `5b2f079`), gồm `CheckinServiceImpl.syncOfflineBatch`, `CheckinPersistenceService.processOfflineScan` ở Ticketing và `apps/mobile/lib/features/{tickets,scan,sync}` ở Scanner App.

**4.1. Chưa triển khai hoặc chưa nối xong**

Không thấy bước nào của luồng này bị thiếu. Các phần sau đã có trong code:

- **Scanner App:**
  - SQLCipher, khóa 256 bit ngẫu nhiên (`ticket_store.dart`);
  - Ngưỡng online 1 giây (`ScanController.onlineBudget`);
  - Lô tối đa 200 lượt (`SyncRepository.batchSize`);
  - Danh sách lượt quét bị bác bỏ khi đồng bộ;
  - Tự xóa dữ liệu của suất đã qua `checkinClosesAt` khi hàng đợi rỗng.
- **Server:**
  - Sắp lượt quét theo `scannedAt` rồi theo `scanId`;
  - Mỗi lượt quét một transaction;
  - Áp dụng First-Scan Wins mà không tăng bộ đếm lần hai.

**4.2. Khác thiết kế nhưng vẫn xử lý được**

| Điểm | Thiết kế | Code hiện tại |
|---|---|---|
| Nhận `CHECKIN_ACCESS_DENIED` khi đang online | Xóa ngay dữ liệu vé của sự kiện | Scanner App gửi nốt các lượt quét còn trong hàng đợi rồi mới xóa (`SyncController`), nên không mất lượt quét đã thực hiện |
| Lô có suất không thuộc sự kiện | Chưa nêu | Trả `409 CHECKIN_SESSION_UNAVAILABLE` cho cả lô. Lô rỗng hoặc quá 200 lượt trả `400 CHECKIN_BATCH_TOO_LARGE` |
