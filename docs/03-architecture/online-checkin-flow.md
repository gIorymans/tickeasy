# Luồng xử lý một lượt quét vé online

> Tài liệu mô tả luồng Scanner App gửi một lượt quét QR lên Ticketing Service khi có mạng: kiểm tra quyền soát vé, khung giờ suất diễn, chữ ký QR động, ghi nhận check-in đúng một lần và phản hồi kết quả cho nhân viên soát vé.

---

## 1. Sơ đồ luồng

**1.1. Xử lý một lượt quét**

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
    box rgb(225,245,254) Client
        participant App as Scanner App
        participant Local as SQLite
    end
    box rgb(255,243,224) Lớp biên
        participant GW as API Gateway
    end
    box rgb(232,245,233) Dịch vụ nghiệp vụ
        participant TK as Ticketing Service
        participant ID as Identity Service
        participant CT as Catalog Service
    end
    box rgb(243,229,245) Hạ tầng dữ liệu
        participant DB as PostgreSQL<br/>ticketing
        participant RD as Redis
        participant KF as Kafka
    end

    Staff->>App: Quét QR của người mua
    App->>App: Sinh scanId, scannedAt = thời gian thiết bị + clockOffset
    App->>GW: POST /api/v1/checkin-scans<br/>scanId, qrPayload, eventId, sessionId, scannedAt
    GW->>GW: Xác thực JWT, rate limit, gắn trace_id
    GW->>TK: Chuyển tiếp request kèm accountId

    par Kiểm tra quyền soát vé
        TK->>ID: gRPC CheckEventPermission(accountId, eventId, TICKET_SCAN)
        ID-->>TK: allowed
    and Lấy khung giờ soát vé
        TK->>CT: gRPC GetSession(sessionId)
        CT-->>TK: eventId, status, checkinOpensAt, checkinClosesAt
    end

    break Không có quyền soát vé với eventId
        TK-->>GW: 403 CHECKIN_ACCESS_DENIED
        GW-->>App: 403 CHECKIN_ACCESS_DENIED
        App->>Local: Xóa dữ liệu vé offline của sự kiện
        App-->>Staff: Đóng phiên soát vé
    end

    break Suất diễn không thuộc eventId, đã hủy hoặc ngoài khung checkinOpensAt đến checkinClosesAt
        TK-->>GW: 409 CHECKIN_SESSION_UNAVAILABLE
        GW-->>App: 409 CHECKIN_SESSION_UNAVAILABLE
        App-->>Staff: Báo suất diễn chưa mở hoặc đã đóng soát vé
    end

    TK->>DB: Tìm checkin_scans theo id = scanId
    break Đã có lượt quét cùng scanId
        TK-->>GW: 200 kết quả đã ghi nhận trước đó
        GW-->>App: Chuyển tiếp response
        App-->>Staff: Hiển thị kết quả
    end

    TK->>TK: Tách qrPayload thành ticketId, step, signature
    TK->>DB: Đọc vé theo ticketId
    DB-->>TK: event_id, session_id, status, qr_secret_hash, checked_in_at, thông tin hiển thị
    TK->>TK: Xác định result
    Note over TK: Không có vé, sai chữ ký, step lệch quá ±1 hoặc vé VOIDED → INVALID<br/>event_id khác eventId → WRONG_EVENT<br/>session_id khác sessionId → WRONG_SESSION<br/>status = CHECKED_IN → ALREADY_CHECKED_IN<br/>status = VALID → ACCEPTED

    alt result = ACCEPTED
        TK->>DB: UPDATE tickets SET status = CHECKED_IN, checked_in_at = scannedAt<br/>WHERE id = ticketId AND status = VALID
        alt Cập nhật được 1 dòng
            TK->>DB: INSERT checkin_scans (result = ACCEPTED, method = QR_SCAN), commit
            TK->>RD: INCR checkin_count:{sessionId}
            TK-)KF: Phát sự kiện TICKET_CHECKED_IN
        else Cập nhật 0 dòng do thiết bị khác vừa check-in vé này
            TK->>DB: INSERT checkin_scans (result = ALREADY_CHECKED_IN), commit
            TK->>DB: Đọc lại checked_in_at của vé
        end
    else result khác ACCEPTED và tìm thấy vé
        TK->>DB: INSERT checkin_scans với result tương ứng
    end

    TK-->>GW: 200 result, ticketClassName, seatLabel, customerName đã che,<br/>firstCheckedInAt (khi ALREADY_CHECKED_IN)
    GW-->>App: Chuyển tiếp response
    opt result = ACCEPTED hoặc ALREADY_CHECKED_IN
        App->>Local: Cập nhật vé thành CHECKED_IN
    end
    App-->>Staff: Hiển thị kết quả kèm màu sắc, âm thanh và rung theo result
```

---

## 2. Lưu ý

**2.1. Chống check-in hai lần khi nhiều thiết bị quét cùng lúc**

Kết quả `ACCEPTED` chỉ được quyết định bởi câu lệnh `UPDATE ... WHERE status = VALID`, không dựa vào trạng thái vừa đọc ở bước trước. Khi hai thiết bị quét cùng một vé đồng thời, chỉ một request cập nhật được dòng; request còn lại nhận `ALREADY_CHECKED_IN`. Việc cập nhật vé và ghi `checkin_scans` nằm trong cùng một transaction.

**2.2. Gửi lại an toàn bằng scanId**

`scanId` do Scanner App sinh (UUID) và được dùng làm `checkin_scans.id`. Khi request bị timeout, Scanner App gửi lại với cùng `scanId` và nhận lại đúng kết quả đã ghi, không sinh lượt quét mới. Nếu vẫn không nhận được phản hồi trong ngưỡng 1 giây (NFR04), Scanner App chuyển sang xác thực bằng dữ liệu cục bộ theo luồng soát vé offline và đồng bộ lượt quét đó sau với cùng `scanId`.

**2.3. Thứ tự xác định kết quả**

- Chữ ký QR được kiểm tra trước mọi điều kiện khác, để mã giả hoặc mã đã hết hạn không làm lộ thông tin sự kiện, suất diễn hay trạng thái của vé.
- Chữ ký được kiểm tra theo công thức của luồng QR động: `HMAC-SHA256(qr_secret_hash, ticketId + step)`, với `step` so với thời gian server và cho phép lệch ±1 bước.
- Vé `VOIDED` trả về `INVALID` vì nghiệp vụ không định nghĩa kết quả riêng cho vé đã hủy.
- Lượt quét không xác định được vé không được ghi vào `checkin_scans` (vì `ticket_id` bắt buộc) mà chỉ được ghi log kèm `trace_id`.

**2.4. Thời điểm check-in lấy theo thiết bị**

`checked_in_at` và `checkin_scans.scanned_at` lấy theo `scannedAt` của thiết bị (thời gian thiết bị cộng `clockOffset` lấy từ lần tải dữ liệu vé gần nhất), không lấy theo thời gian server. Nhờ đó lượt quét online và lượt quét offline đồng bộ sau được so sánh trên cùng một mốc khi áp dụng quy tắc First-Scan Wins.

**2.5. Quyền được kiểm tra ở mỗi lượt quét**

Nghiệp vụ yêu cầu nhân viên bị gỡ mất quyền ngay ở thao tác kế tiếp, nên Ticketing Service gọi Identity Service ở mỗi lượt quét thay vì chỉ kiểm tra khi mở phiên soát vé. Lời gọi Identity Service và Catalog Service chạy song song để giữ tổng thời gian xử lý dưới 1 giây.

**2.6. Bộ đếm và sự kiện nằm ngoài transaction**

Lệnh `INCR` trên Redis và việc phát `TICKET_CHECKED_IN` lên Kafka chỉ chạy sau khi transaction đã commit. Lỗi ở hai bước này không làm thay đổi kết quả trả về cho Scanner App. Bộ đếm có thể dựng lại từ các lượt quét `ACCEPTED` trong `checkin_scans`.
