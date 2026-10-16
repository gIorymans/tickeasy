# Luồng sinh và làm mới mã QR động

> Tài liệu mô tả luồng cấp khóa QR cho chủ vé và cách Web App sinh, làm mới mã QR check-in động theo chu kỳ, kể cả khi thiết bị mất mạng.

---

## 1. Sơ đồ luồng

**1.1. Cấp khóa QR cho chủ vé**

Ticketing Service xác minh quyền sở hữu vé, kiểm tra trạng thái vé và khung thời gian hiển thị QR, sau đó trả về trạng thái QR. Khóa QR chỉ được trả về khi trạng thái là `ACTIVE`.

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
    box rgb(225,245,254) Client
        participant Web as Web App
    end
    box rgb(255,243,224) Lớp biên
        participant GW as API Gateway
    end
    box rgb(232,245,233) Dịch vụ nghiệp vụ
        participant TK as Ticketing Service
        participant BK as Booking Service
        participant CT as Catalog Service
    end
    box rgb(243,229,245) Hạ tầng dữ liệu
        participant DB as PostgreSQL<br/>ticketing
    end

    Buyer->>Web: Mở chi tiết vé trong "Vé của tôi"
    Web->>GW: GET /api/v1/tickets/{ticketId}/qr-credential
    GW->>GW: Xác thực JWT, rate limit, gắn trace_id
    GW->>TK: Chuyển tiếp request kèm accountId

    TK->>DB: Đọc vé theo ticketId
    DB-->>TK: status, order_id, session_id, qr_secret_hash, checked_in_at

    break Không tìm thấy vé
        TK-->>GW: 404 TICKET_NOT_FOUND
        GW-->>Web: 404 TICKET_NOT_FOUND
        Web-->>Buyer: Báo vé không tồn tại
    end

    TK->>BK: gRPC GetOrder(order_id)
    BK-->>TK: buyer_account_id

    break buyer_account_id khác accountId
        TK-->>GW: 403 TICKET_ACCESS_DENIED
        GW-->>Web: 403 TICKET_ACCESS_DENIED
        Web-->>Buyer: Báo không có quyền xem vé
    end

    opt Vé ở trạng thái VALID
        TK->>CT: gRPC GetSession(session_id)
        CT-->>TK: startsAt, checkinClosesAt
    end

    TK->>TK: Xác định qrState
    Note over TK: VOIDED → VOIDED<br/>CHECKED_IN → USED<br/>VALID và trước startsAt − 24h → LOCKED<br/>VALID và sau checkinClosesAt → EXPIRED<br/>Các trường hợp VALID còn lại → ACTIVE

    alt qrState = ACTIVE
        TK-->>GW: 200 qrState, qrKey, stepSeconds = 30, validUntil = checkinClosesAt, serverTime
    else qrState = LOCKED
        TK-->>GW: 200 qrState, availableAt = startsAt − 24h, serverTime
    else qrState = USED
        TK-->>GW: 200 qrState, checkedInAt, serverTime
    else qrState = VOIDED hoặc EXPIRED
        TK-->>GW: 200 qrState, serverTime
    end
    GW-->>Web: Chuyển tiếp response
```

**1.2. Sinh và làm mới QR trên Web App**

Web App lưu khóa QR vào ví vé cục bộ và tự sinh mã mới mỗi 30 giây mà không gọi server. Song song, khi có mạng, Web App định kỳ đồng bộ lại trạng thái vé để dừng hiển thị QR ngay khi vé đã được check-in hoặc bị hủy.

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
    box rgb(225,245,254) Client
        participant Web as Web App
        participant Wallet as Ví vé cục bộ<br/>IndexedDB
    end
    box rgb(255,243,224) Lớp biên
        participant GW as API Gateway
    end

    Buyer->>Web: Mở chi tiết vé

    alt Có mạng
        Web->>GW: GET /api/v1/tickets/{ticketId}/qr-credential (luồng 1.1)
        GW-->>Web: qrState và dữ liệu đi kèm
        Web->>Web: clockOffset = serverTime − thời gian thiết bị
        alt qrState = ACTIVE
            Web->>Wallet: Lưu ticketId, qrKey, validUntil, clockOffset
        else qrState khác ACTIVE
            Web->>Wallet: Xóa khóa QR của ticketId nếu có
        end
    else Mất mạng
        Web->>Wallet: Đọc khóa QR của ticketId
        Wallet-->>Web: qrKey, validUntil, clockOffset hoặc không có dữ liệu
    end

    break Không có khóa QR hoặc đã quá validUntil
        Web-->>Buyer: Hiển thị trạng thái vé (chưa mở QR, đã sử dụng, đã hủy, hết hạn) thay cho mã QR
    end

    par Làm mới mã QR
        loop Mỗi 30 giây cho đến validUntil
            Web->>Web: now = thời gian thiết bị + clockOffset
            Web->>Web: step = floor(now / 30)
            Web->>Web: signature = HMAC-SHA256(qrKey, ticketId + step)
            Web-->>Buyer: Hiển thị QR {ticketId}.{step}.{signature}, đổi màu viền theo step, đếm ngược đến lần đổi mã
        end
    and Đồng bộ trạng thái vé
        loop Mỗi 60 giây hoặc khi mạng trở lại
            Web->>GW: GET /api/v1/tickets/{ticketId}/qr-credential
            GW-->>Web: qrState và dữ liệu đi kèm
            opt qrState khác ACTIVE
                Web->>Wallet: Xóa khóa QR của ticketId
                Web-->>Buyer: Dừng hiển thị QR, hiển thị trạng thái vé
            end
        end
    end
```

---

## 2. Lưu ý

**2.1. Mã QR được sinh trên thiết bị, không do server cấp từng lần**

Server chỉ cấp khóa QR (`tickets.qr_secret_hash`) một lần cho mỗi phiên xem vé. Việc sinh mã theo từng bước 30 giây diễn ra hoàn toàn trên Web App, nhờ đó ví vé vẫn hiển thị được QR khi mất mạng tại địa điểm và server không chịu tải làm mới mã. Scanner App và Ticketing Service xác thực mã bằng cùng công thức HMAC với cùng khóa, chấp nhận lệch tối đa một bước (±30 giây) để bù sai lệch đồng hồ.

**2.2. Khung thời gian hiển thị QR khác khung thời gian soát vé**

- Khóa QR chỉ được cấp từ `startsAt − 24h` đến `checkinClosesAt` của suất diễn, theo quy định chỉ hiển thị QR trong vòng 24 giờ trước giờ diễn.
- Việc QR hiển thị được không đồng nghĩa với quét được: lượt quét chỉ được chấp nhận trong khoảng `checkinOpensAt` đến `checkinClosesAt`, do luồng quét vé kiểm tra.
- Để ví vé dùng được khi offline, người mua phải mở vé khi có mạng ít nhất một lần trong khung 24 giờ trước giờ diễn. Web App nên tự tải sẵn khóa QR của các vé sắp diễn ra khi người mua mở "Vé của tôi".

**2.3. Khóa QR là dữ liệu nhạy cảm**

- Chỉ trả khóa cho đúng chủ vé (`orders.buyer_account_id` khớp `accountId` trong JWT) và chỉ khi vé ở trạng thái `VALID` trong khung hiển thị.
- Không ghi `qrKey` vào log ở mọi tầng (Gateway, Ticketing Service, Web App).
- Web App xóa khóa khỏi ví vé cục bộ khi vé không còn `ACTIVE` hoặc khi người mua đăng xuất.

**2.4. Đồng hồ thiết bị**

Web App không tin tuyệt đối vào đồng hồ thiết bị: mỗi response đều kèm `serverTime` để tính `clockOffset`, và giá trị này được lưu cùng khóa để dùng khi offline. Nếu đồng hồ thiết bị bị chỉnh sau lần đồng bộ cuối, mã sinh ra có thể bị từ chối và người mua cần mở lại vé khi có mạng.
