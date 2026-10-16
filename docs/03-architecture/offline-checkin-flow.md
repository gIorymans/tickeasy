# Luồng soát vé offline và đồng bộ lại

> Tài liệu mô tả luồng Scanner App tải dữ liệu vé của suất diễn về thiết bị, soát vé bằng dữ liệu cục bộ khi mất mạng, sau đó đồng bộ lượt quét lên Ticketing Service và xử lý xung đột theo quy tắc First-Scan Wins.

---

## 1. Sơ đồ luồng

**1.1. Tải dữ liệu vé và soát vé khi mất mạng**

Khi có mạng, Scanner App tải toàn bộ vé của suất diễn về SQLite. Khi mất mạng hoặc request online không phản hồi trong 1 giây, Scanner App xác thực QR bằng dữ liệu cục bộ và đưa lượt quét vào hàng đợi đồng bộ.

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
    end

    Staff->>App: Chọn sự kiện và suất diễn khi có mạng

    loop Từng trang cho đến khi has_next = false
        App->>GW: GET /api/v1/tickets?eventId=&sessionId=&page=&page_size=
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
        TK->>DB: Đọc vé theo session_id, phân trang
        DB-->>TK: Danh sách vé
        TK-->>GW: 200 danh sách vé, meta, checkinOpensAt, checkinClosesAt, serverTime
        GW-->>App: Chuyển tiếp response
        App->>Local: Ghi vé (id, event_id, session_id, status, qr_secret_hash, checked_in_at,<br/>hạng vé, ghế, tên và số điện thoại đã che, hash số điện thoại)
    end
    App->>Local: Lưu checkinOpensAt, checkinClosesAt, clockOffset = serverTime − thời gian thiết bị

    Note over Staff,Local: Mất mạng hoặc request online quá 1 giây

    Staff->>App: Quét QR của người mua
    App->>App: Sinh scanId, scannedAt = thời gian thiết bị + clockOffset
    App->>App: Tách qrPayload thành ticketId, step, signature
    App->>Local: Đọc vé theo ticketId
    Local-->>App: event_id, session_id, status, qr_secret_hash, checked_in_at
    App->>App: Xác định result
    Note over App: Ngoài khung giờ soát vé, không có vé, sai chữ ký,<br/>step lệch quá ±1 so với scannedAt hoặc vé VOIDED → INVALID<br/>event_id khác eventId → WRONG_EVENT<br/>session_id khác sessionId → WRONG_SESSION<br/>status = CHECKED_IN → ALREADY_CHECKED_IN<br/>status = VALID → ACCEPTED

    alt result = ACCEPTED
        App->>Local: Transaction: vé → CHECKED_IN, checked_in_at = scannedAt,<br/>thêm lượt quét vào hàng đợi đồng bộ
    else result khác ACCEPTED và tìm thấy vé
        App->>Local: Thêm lượt quét vào hàng đợi đồng bộ
    end
    App-->>Staff: Hiển thị kết quả kèm màu sắc, âm thanh, rung và dấu hiệu đang offline
```

**1.2. Đồng bộ lượt quét offline**

Khi có mạng trở lại, Scanner App gửi các lượt quét trong hàng đợi theo lô. Ticketing Service xử lý từng lượt theo thứ tự `scannedAt` tăng dần và áp dụng First-Scan Wins trên dòng vé.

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

    App->>App: Phát hiện có mạng trở lại
    App->>Local: Đọc lượt quét chưa đồng bộ, sắp theo scannedAt
    Local-->>App: Danh sách lượt quét

    loop Mỗi lô tối đa 200 lượt quét
        App->>GW: POST /api/v1/checkin-scan-batches<br/>syncBatchId, eventId, sessionId, scans (scanId, method, qrPayload, ticketId, scannedAt)
        GW->>GW: Xác thực JWT, rate limit, gắn trace_id
        GW->>TK: Chuyển tiếp request kèm accountId
        par Kiểm tra quyền soát vé hiện tại
            TK->>ID: gRPC CheckEventPermission(accountId, eventId, TICKET_SCAN)
            ID-->>TK: allowed
        and Lấy khung giờ soát vé
            TK->>CT: gRPC GetSession(sessionId)
            CT-->>TK: eventId, checkinOpensAt, checkinClosesAt
        end

        loop Từng lượt quét theo scannedAt tăng dần, mỗi lượt một transaction
            TK->>DB: Tìm checkin_scans theo id = scanId
            opt Chưa có lượt quét cùng scanId
                TK->>DB: SELECT vé theo ticketId FOR UPDATE
                DB-->>TK: event_id, session_id, status, qr_secret_hash, checked_in_at
                TK->>TK: Kiểm tra khung giờ và chữ ký QR theo scannedAt, sự kiện, suất diễn
                alt Không hợp lệ hoặc vé VOIDED
                    TK->>DB: INSERT checkin_scans (INVALID, WRONG_EVENT hoặc WRONG_SESSION), commit
                else Vé VALID
                    TK->>DB: UPDATE vé → CHECKED_IN, checked_in_at = scannedAt
                    TK->>DB: INSERT checkin_scans (ACCEPTED, sync_batch_id), commit
                    TK->>RD: INCR checkin_count:{sessionId}
                    TK-)KF: Phát sự kiện TICKET_CHECKED_IN
                else Vé CHECKED_IN và scannedAt sớm hơn checked_in_at
                    TK->>DB: UPDATE vé, checked_in_at = scannedAt
                    TK->>DB: UPDATE lượt ACCEPTED trước đó → ALREADY_CHECKED_IN
                    TK->>DB: INSERT checkin_scans (ACCEPTED, sync_batch_id), commit
                else Vé CHECKED_IN và scannedAt không sớm hơn checked_in_at
                    TK->>DB: INSERT checkin_scans (ALREADY_CHECKED_IN, sync_batch_id), commit
                end
            end
        end

        TK-->>GW: 200 result theo từng scanId, accessRevoked
        GW-->>App: Chuyển tiếp response
        App->>Local: Đánh dấu lượt quét đã đồng bộ, cập nhật trạng thái vé theo result của server
    end

    opt Có lượt quét offline báo ACCEPTED nhưng server trả kết quả khác
        App-->>Staff: Hiển thị danh sách lượt quét bị bác bỏ khi đồng bộ
    end

    alt accessRevoked = true
        App->>Local: Xóa dữ liệu vé offline của sự kiện
        App-->>Staff: Đóng phiên soát vé
    else Còn quyền soát vé
        App->>App: Tải lại danh sách vé theo luồng 1.1
    end
```

---

## 2. Lưu ý

**2.1. Dữ liệu vé trên thiết bị là dữ liệu nhạy cảm**

- Dữ liệu tải về bắt buộc có `qr_secret_hash` để Scanner App kiểm tra chữ ký QR khi mất mạng, theo cùng công thức với luồng QR động.
- Số điện thoại chỉ được lưu ở dạng đã che (để hiển thị) và dạng hash (để tìm vé thủ công), không lưu bản gốc.
- SQLite phải được mã hóa. Dữ liệu vé bị xóa khi nhân viên đăng xuất, khi bị thu hồi quyền soát vé hoặc khi suất diễn đã qua `checkinClosesAt`.

**2.2. Thời điểm quét là căn cứ của First-Scan Wins**

- `scannedAt` luôn được tính bằng thời gian thiết bị cộng `clockOffset` lấy từ `serverTime` lần tải dữ liệu gần nhất. Cách tính này áp dụng cho cả lượt quét online, để mọi thiết bị so sánh trên cùng một mốc.
- Khi đồng bộ, server kiểm tra chữ ký QR theo `scannedAt` chứ không theo thời gian hiện tại, vì lượt quét đã diễn ra trước đó. Việc này cũng ngăn thiết bị gửi lượt quét giả với thời điểm tùy ý, vì `step` trong QR phải khớp với `scannedAt`.

**2.3. Xử lý First-Scan Wins trên server**

- Mỗi lượt quét được xử lý trong một transaction riêng và khóa dòng vé bằng `SELECT ... FOR UPDATE`. Nhờ vậy nhiều lô từ nhiều thiết bị có thể đồng bộ song song, và một lượt lỗi không làm hỏng cả lô.
- Khi lượt quét đến sau có `scannedAt` sớm hơn `checked_in_at` hiện tại, lượt đó trở thành lượt `ACCEPTED`. Lượt `ACCEPTED` trước đó (kể cả lượt online) bị chuyển thành `ALREADY_CHECKED_IN`.
- Bộ đếm `checkin_count:{sessionId}` và sự kiện `TICKET_CHECKED_IN` chỉ phát sinh khi vé chuyển từ `VALID` sang `CHECKED_IN`. Việc đổi lượt `ACCEPTED` giữa các thiết bị không làm thay đổi số lượt check-in.

**2.4. Đồng bộ lặp lại an toàn**

Lượt quét được nhận diện bằng `scanId` (cũng là `checkin_scans.id`), nên một lô bị gửi lại, hoặc một lượt quét đã chuyển từ online sang offline do timeout, chỉ được ghi một lần. Scanner App luôn đồng bộ hết hàng đợi trước khi tải lại danh sách vé, để không ghi đè trạng thái `CHECKED_IN` cục bộ chưa được gửi lên. Bảng `tickets` không có cột thời điểm cập nhật nên mỗi lần tải lại là tải toàn bộ vé của suất diễn.

**2.5. Bị thu hồi quyền khi đang offline**

Theo nghiệp vụ, lượt quét offline đã thực hiện vẫn được đồng bộ dù nhân viên đã bị gỡ quyền. Ticketing Service vẫn xử lý lô và trả `accessRevoked = true`, sau đó Scanner App xóa dữ liệu vé và đóng phiên soát vé.

**2.6. Check-in thủ công khi offline**

Lượt check-in thủ công (tìm vé theo hash số điện thoại) được đưa vào hàng đợi với `method = MANUAL`, gửi kèm `ticketId` và không có `qrPayload`. Server bỏ qua bước kiểm tra chữ ký QR cho các lượt này, các bước còn lại xử lý như lượt quét QR.
