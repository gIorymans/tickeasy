# Báo cáo luồng sinh và làm mới mã QR động

> Diễn giải cách người mua nhận mã QR để vào cổng, vì sao mã tự đổi mỗi 30 giây, và cách ví vé vẫn hiển thị được QR khi điện thoại mất mạng. Nguồn thiết kế: [dynamic-qr-flow.md](../03-architecture/dynamic-qr-flow.md).

---

## 1. Tổng quan

**1.1. Mục tiêu**

- Chống chia sẻ hoặc chụp màn hình vé để dùng lại: mã QR thay đổi mỗi 30 giây.
- Vẫn vào cổng được khi địa điểm mất sóng: mã được sinh ngay trên thiết bị, không cần gọi server mỗi lần đổi.

**1.2. Ý tưởng cốt lõi**

Server chỉ cấp một **khóa QR** (`qrKey`, chính là `tickets.qr_secret_hash`) cho chủ vé. Web App dùng khóa này tự tính chữ ký cho từng khoảng 30 giây:

```text
step      = floor(now / 30)
signature = HMAC-SHA256(qrKey, ticketId + step)
mã QR     = {ticketId}.{step}.{signature}
```

Scanner App và Ticketing Service dùng cùng công thức và cùng khóa để kiểm tra, chấp nhận lệch tối đa ±1 bước (±30 giây) để bù sai lệch đồng hồ.

**1.3. Trạng thái QR**

| `qrState` | Điều kiện | Web App hiển thị |
|---|---|---|
| `ACTIVE` | Vé `VALID`, trong khung từ `startsAt − 24h` đến `checkinClosesAt` | Mã QR động |
| `LOCKED` | Vé `VALID`, trước `startsAt − 24h` | Thời điểm mở QR (`availableAt`) |
| `EXPIRED` | Vé `VALID`, sau `checkinClosesAt` | Vé đã hết hạn |
| `USED` | Vé `CHECKED_IN` | Đã sử dụng, kèm thời điểm check-in |
| `VOIDED` | Vé `VOIDED` | Vé đã bị hủy |

**1.4. Thành phần tham gia**

| Thành phần | Vai trò |
|---|---|
| Web App | Lấy khóa, lưu vào ví vé, sinh và làm mới mã QR |
| Ví vé cục bộ (IndexedDB) | Lưu khóa QR để dùng khi mất mạng |
| API Gateway | Xác thực JWT, giới hạn tốc độ |
| Ticketing Service | Kiểm tra vé, xác định `qrState`, cấp khóa |
| Booking Service | Cho biết chủ sở hữu đơn (gRPC `GetOrder`) |
| Catalog Service | Cho biết giờ diễn và giờ đóng soát vé (gRPC `GetSession`) |

---

## 2. Luồng chính

Luồng chính: người mua mở vé khi có mạng, trong vòng 24 giờ trước giờ diễn, vé còn `VALID`.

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
    actor Buyer as Người mua
    participant Web as Web App
    participant Wallet as Ví vé IndexedDB
    participant GW as API Gateway
    participant TK as Ticketing Service
    participant BK as Booking Service
    participant CT as Catalog Service

    Buyer->>Web: Mở chi tiết vé trong Vé của tôi
    Web->>GW: GET /tickets/{ticketId}/qr-credential
    GW->>GW: Xác thực JWT, rate limit
    GW->>TK: Chuyển tiếp kèm accountId
    TK->>TK: Đọc vé theo ticketId
    TK->>BK: gRPC GetOrder lấy buyer_account_id
    BK-->>TK: Khớp với accountId
    TK->>CT: gRPC GetSession
    CT-->>TK: startsAt, checkinClosesAt
    TK->>TK: qrState ACTIVE
    TK-->>Web: qrKey, stepSeconds 30, validUntil, serverTime
    Web->>Web: clockOffset bằng serverTime trừ giờ thiết bị
    Web->>Wallet: Lưu ticketId, qrKey, validUntil, clockOffset

    par Làm mới mã QR
        loop Mỗi 30 giây cho đến validUntil
            Web->>Web: Tính step và chữ ký HMAC
            Web-->>Buyer: Hiển thị QR, đổi màu viền, đếm ngược lần đổi mã
        end
    and Đồng bộ trạng thái vé
        loop Mỗi 60 giây hoặc khi có mạng lại
            Web->>GW: GET qr-credential
            GW-->>Web: qrState vẫn ACTIVE
        end
    end
```

**Diễn giải từng bước**

1. **Xin khóa.** Web App gọi `GET /api/v1/tickets/{ticketId}/qr-credential`. Gateway xác thực JWT và chuyển `accountId` sang Ticketing.
2. **Kiểm tra quyền sở hữu.** Ticketing đọc vé, rồi hỏi Booking chủ đơn là ai. Chỉ khi `buyer_account_id` khớp `accountId` mới đi tiếp.
3. **Xác định trạng thái.** Với vé `VALID`, Ticketing lấy `startsAt` và `checkinClosesAt` từ Catalog để tính `qrState` theo bảng ở mục 1.3.
4. **Trả khóa.** Chỉ khi `ACTIVE` Ticketing mới trả `qrKey`, kèm `stepSeconds = 30`, `validUntil = checkinClosesAt` và `serverTime`.
5. **Lưu vào ví.** Web App tính `clockOffset = serverTime − giờ thiết bị` và lưu cùng khóa vào IndexedDB.
6. **Sinh mã liên tục.** Mỗi 30 giây Web App lấy `now = giờ thiết bị + clockOffset`, tính `step` và chữ ký, rồi vẽ QR mới. Viền QR đổi màu theo `step` và có đồng hồ đếm ngược, giúp nhân viên nhận ra mã thật đang chạy.
7. **Đồng bộ trạng thái.** Song song, cứ 60 giây (hoặc khi có mạng lại) Web App hỏi lại trạng thái để dừng hiển thị QR ngay khi vé đã được dùng hoặc bị hủy.

---

## 3. Các trường hợp riêng

**3.1. Vé không tồn tại**

- **Khi nào xảy ra:** `ticketId` sai hoặc không có trong hệ thống.
- **Cách xử lý:** Ticketing trả `404 TICKET_NOT_FOUND`.
- **Kết quả:** Web App báo vé không tồn tại.

**3.2. Người xem không phải chủ vé**

- **Khi nào xảy ra:** tài khoản đang đăng nhập không phải người mua của đơn chứa vé.
- **Cách xử lý:** Ticketing trả `403 TICKET_ACCESS_DENIED`, không trả khóa.
- **Kết quả:** khóa QR chỉ đến tay đúng chủ vé.

**3.3. Chưa tới giờ mở QR (LOCKED)**

- **Khi nào xảy ra:** mở vé sớm hơn 24 giờ trước giờ diễn.
- **Cách xử lý:** Ticketing trả `qrState = LOCKED` kèm `availableAt = startsAt − 24h`, không có khóa. Web App xóa khóa cũ trong ví nếu có.
- **Kết quả:** người mua thấy thời điểm QR sẽ mở thay vì mã QR.

**3.4. Vé đã dùng, đã hủy hoặc hết hạn**

- **Khi nào xảy ra:** vé `CHECKED_IN` (`USED`), `VOIDED`, hoặc đã qua `checkinClosesAt` (`EXPIRED`).
- **Cách xử lý:** Ticketing trả `qrState` tương ứng (`USED` kèm `checkedInAt`), không có khóa. Web App xóa khóa khỏi ví.
- **Kết quả:** không hiển thị QR cho vé không còn dùng được.

**3.5. Trạng thái vé thay đổi khi đang hiển thị QR**

- **Khi nào xảy ra:** vé vừa được check-in ở cổng, hoặc bị hủy do người mua hủy đơn hay BTC hủy suất.
- **Cách xử lý:** ở lần đồng bộ 60 giây kế tiếp, Web App nhận `qrState` khác `ACTIVE`, xóa khóa khỏi ví và dừng hiển thị QR.
- **Kết quả:** QR biến mất trong vòng tối đa khoảng 60 giây khi có mạng. Nếu vé đã check-in thì lượt quét sau vẫn bị từ chối ở cổng (xem [07-online-checkin.md](07-online-checkin.md)).

**3.6. Mất mạng tại địa điểm**

- **Khi nào xảy ra:** người mua mở vé khi không có mạng.
- **Cách xử lý:** Web App đọc `qrKey`, `validUntil`, `clockOffset` từ ví vé và tiếp tục sinh mã mỗi 30 giây như bình thường. Vòng đồng bộ trạng thái tạm dừng và chạy lại ngay khi có mạng.
- **Kết quả:** người mua vẫn vào cổng được dù không có sóng.

**3.7. Mất mạng nhưng ví không có khóa hoặc khóa đã hết hạn**

- **Khi nào xảy ra:** người mua chưa từng mở vé khi có mạng trong khung 24 giờ trước giờ diễn, hoặc đã quá `validUntil`.
- **Cách xử lý:** Web App hiển thị trạng thái vé (chưa mở QR, hết hạn...) thay cho mã QR.
- **Kết quả:** người mua phải tìm chỗ có mạng để mở lại vé. Để giảm rủi ro, Web App nên tự tải sẵn khóa QR của các vé sắp diễn khi người mua mở mục "Vé của tôi".

**3.8. Đồng hồ điện thoại bị lệch**

- **Khi nào xảy ra:** giờ trên thiết bị sai so với giờ chuẩn.
- **Cách xử lý:** mỗi response đều có `serverTime`. Web App tính `clockOffset` và lưu kèm khóa, nên dùng được cả khi offline. Phía kiểm tra cho phép lệch ±1 bước.
- **Kết quả:** đồng hồ lệch không làm hỏng QR. Ngoại lệ: nếu người dùng chỉnh giờ thiết bị **sau** lần đồng bộ cuối, `clockOffset` đã lưu không còn đúng và mã có thể bị từ chối. Khi đó cần mở lại vé lúc có mạng.

**3.9. Ảnh chụp màn hình hoặc mã bị chia sẻ**

- **Khi nào xảy ra:** người khác dùng ảnh chụp QR.
- **Cách xử lý:** mã chứa `step` theo thời gian, và phía quét chỉ chấp nhận lệch ±1 bước so với thời điểm quét.
- **Kết quả:** ảnh chụp chỉ còn hiệu lực trong khoảng thời gian rất ngắn. Ngay cả khi dùng kịp, vé chỉ check-in được một lần.

**3.10. Bảo vệ khóa QR**

- **Khi nào xảy ra:** suốt vòng đời khóa.
- **Cách xử lý:**
  - Không ghi `qrKey` vào log ở mọi tầng (Gateway, Ticketing, Web App);
  - Chỉ trả khóa cho đúng chủ vé, khi vé `VALID` và trong khung hiển thị;
  - Web App xóa khóa khỏi ví khi vé không còn `ACTIVE` hoặc khi người mua đăng xuất.
- **Kết quả:** giảm tối đa khả năng lộ khóa dùng để giả mã QR.

**3.11. QR hiển thị được nhưng chưa quét được**

- **Khi nào xảy ra:** người mua đến cổng trong khung 24 giờ nhưng trước `checkinOpensAt`.
- **Cách xử lý:** khung **hiển thị** QR (`startsAt − 24h` đến `checkinClosesAt`) khác khung **soát vé** (`checkinOpensAt` đến `checkinClosesAt`). Lượt quét ngoài khung soát vé bị luồng quét từ chối.
- **Kết quả:** người mua thấy QR từ sớm để chuẩn bị, nhưng chỉ vào cổng được khi soát vé đã mở.

---

## 4. Đối chiếu với code

> Đối chiếu ngày 18/12/2026 trên nhánh `main` (commit `5b2f079`), gồm `TicketServiceImpl` ở Ticketing và `apps/web/src/lib/tickets` ở Web App.

**4.1. Chưa triển khai hoặc chưa nối xong**

Không thấy bước nào của luồng này bị thiếu. Web App đã tự tải sẵn khóa QR của các vé sắp diễn ra (`ticket-wallet-service.ts`), hỏi lại trạng thái mỗi 60 giây (`QR_CREDENTIAL_REFRESH_MS`), và xóa ví vé khi đăng xuất hoặc hết phiên đăng nhập.

**4.2. Chi tiết code đã chốt mà thiết kế chưa nêu**

| Điểm | Code hiện tại |
|---|---|
| Khóa QR | `qr_secret_hash = HMAC-SHA256(secretKey, ticketId + sessionId)`, mã hóa Base64 (`TicketIssuanceServiceImpl`). Web App dùng nguyên chuỗi khóa nhận được làm khóa HMAC |
| Chữ ký trong mã QR | Mã hóa base64url, không có ký tự đệm |
| Vé đang chờ hủy | Vé `CANCELLATION_PENDING` trả `qrState = VOIDED` |
| Khung hiển thị | 24 giờ trước giờ diễn, cấu hình qua `TICKETING_QR_DISPLAY_LEAD_TIME` |
