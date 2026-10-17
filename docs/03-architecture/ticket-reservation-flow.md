# Luồng đặt vé và thanh toán

## 1. Sơ đồ luồng

**1.1. Luồng điều phối phòng chờ ảo (Virtual Waiting Room)**

Phòng chờ ảo được API Gateway tự động kích hoạt khi lưu lượng truy cập vào endpoint đặt vé vượt ngưỡng cấu hình (ví dụ ≥ 500 RPS trong 10 giây liên tiếp), hoặc được ban tổ chức / admin bật thủ công trước giờ mở bán cho các sự kiện dự kiến lưu lượng cao (flash-sale). Người mua được xếp vào hàng đợi có thứ tự công bằng trên Redis (FIFO thông qua Sorted Set) và nhận cập nhật vị trí xếp hàng theo thời gian thực qua kênh SSE (Server-Sent Events). Chỉ những người mua đến lượt mới được cấp thẻ thông hành có thời hạn (Queue Pass) để chuyển tiếp vào giao diện chọn chỗ và giữ vé. Khi tồn kho vé còn 0, Gateway tự động đóng hàng đợi và thông báo hết vé cho toàn bộ người đang xếp hàng.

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
    box rgb(243,229,245) Hạ tầng dữ liệu
        participant RD as Redis
    end

    Buyer->>Web: Truy cập trang chọn vé suất diễn (Flash-sale mở bán)
    Web->>GW: POST /api/v1/waiting-room/join<br/>sessionId, buyerAccountId
    GW->>GW: Xác thực JWT, gắn trace_id

    GW->>RD: Kiểm tra trạng thái phòng chờ (waiting_room:enabled:{sessionId})
    Note over GW,RD: Cờ enabled được bật tự động khi RPS >= ngưỡng cấu hình (mặc định 500 RPS trong 10s liên tiếp)<br/>hoặc được admin / BTC bật thủ công trước giờ mở bán qua API quản trị
    alt Phòng chờ KHÔNG kích hoạt (Lưu lượng bình thường)
        RD-->>GW: enabled = false
        GW->>RD: Sinh tức thì Access Pass (TTL = 300s): SET waiting_room:pass:{passId} buyerAccountId EX 300
        GW-->>Web: 200 OK: inQueue = false, passId
        Web-->>Buyer: Điều hướng trực tiếp vào màn hình chọn ghế và số lượng vé
    else Phòng chờ ĐANG kích hoạt (Lưu lượng cao vượt ngưỡng hoặc admin đã bật thủ công)
        RD-->>GW: enabled = true
        GW->>RD: Kiểm tra tồn kho tổng hợp (GET inventory_total:{sessionId})
        alt Tồn kho = 0 (Vé đã bán hết)
            RD-->>GW: remainingTickets = 0
            GW-->>Web: 200 OK: status = SOLD_OUT, remainingTickets = 0
            Web-->>Buyer: Hiển thị thông báo: Rất tiếc, vé đã bán hết cho suất diễn này
        else Còn vé
            GW->>RD: Đẩy người mua vào hàng chờ nguyên tử (ZADD waiting_room:queue:{sessionId} timestamp userId)
            GW->>RD: Lấy vị trí xếp hàng (ZRANK) và tồn kho hiện tại
            RD-->>GW: queuePosition, totalInQueue, remainingTickets
            GW-->>Web: 200 OK: inQueue = true, queueToken, queuePosition, estimatedWaitSeconds, remainingTickets
            Web-->>Buyer: Hiển thị màn hình phòng chờ: vị trí, thời gian ước tính và số vé còn lại

            Note over Web,GW: Web App mở kết nối SSE (Server-Sent Events) 1 chiều để nhận cập nhật thời gian thực
            Web->>GW: GET /api/v1/waiting-room/events?sessionId=...&queueToken=... (SSE stream)

            loop Gateway đẩy cập nhật qua SSE mỗi chu kỳ xả hàng (5-10 giây)
                alt Chưa đến lượt
                    GW->>RD: ZRANK waiting_room:queue:{sessionId} userId
                    GW-->>Web: SSE event: type=POSITION_UPDATE, queuePosition, remainingTickets
                    Web-->>Buyer: Cập nhật vị trí xếp hàng tiến dần về 1 và số vé còn lại
                else Đã đến lượt vào mua (Nằm trong hạn ngạch xả hàng của Gateway)
                    GW->>RD: ZREM waiting_room:queue:{sessionId} userId
                    GW->>RD: Cấp Access Pass có thời hạn (SET waiting_room:pass:{passId} buyerAccountId EX 300)
                    RD-->>GW: passId, expiresAt (5 phút)
                    GW-->>Web: SSE event: type=ADMITTED, passId, expiresAt
                    Web-->>Buyer: Kích hoạt thông báo: Đã đến lượt bạn! Tự động chuyển vào sơ đồ chọn ghế
                else Vé đã bán hết trong khi đang xếp hàng
                    GW->>RD: Xóa toàn bộ hàng đợi (DEL waiting_room:queue:{sessionId})
                    GW-->>Web: SSE event: type=SOLD_OUT, remainingTickets = 0
                    Web-->>Buyer: Hiển thị thông báo: Rất tiếc, vé đã bán hết. Đóng kết nối SSE
                end
            end
        end
    end
```

---

**1.2. Pha 1: Giữ chỗ tạm thời trên Redis (Seat Booking)**

Người mua đã đăng nhập thực hiện chọn ghế cụ thể (với vé Seated) hoặc chọn số lượng vé (với vé GA). Request gửi kèm thẻ thông hành `passId` (được cấp từ phòng chờ ảo ở mục 1.1). Hệ thống kiểm tra tính hợp lệ của `passId`, kiểm tra hạn mức vé tối đa theo tài khoản, quy tắc chống ghế trống đơn lẻ (orphan seat), sau đó thực hiện khóa giữ chỗ nguyên tử trên Redis trong 10 phút. Thẻ thông hành `passId` chỉ bị hủy khi giữ chỗ thành công (trả về `201 Created`); nếu xảy ra xung đột ghế (`409 SEAT_UNAVAILABLE`), `passId` vẫn còn hiệu lực trong TTL 5 phút để người mua được chọn lại ghế khác mà không phải quay lại xếp hàng. Pha này xử lý 100% trên bộ nhớ đệm (Redis), hoàn toàn không ghi vào cơ sở dữ liệu PostgreSQL nhằm bảo vệ hệ thống khỏi quá tải và loại bỏ hiện tượng đơn hàng rác do người dùng bỏ giỏ hàng (Cart Abandonment).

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
        participant BK as Booking Service
        participant CT as Catalog Service
    end
    box rgb(243,229,245) Hạ tầng dữ liệu
        participant RD as Redis
        participant DB as PostgreSQL<br/>booking
    end

    Buyer->>Web: Chọn ghế (Seated) hoặc chọn số lượng vé (GA)
    Web->>GW: POST /api/v1/bookings<br/>Header: X-Queue-Pass: passId<br/>Body: sessionId, items
    GW->>GW: Xác thực JWT, áp dụng rate limit, gắn trace_id

    opt Sự kiện có bật phòng chờ ảo
        GW->>RD: GET waiting_room:pass:{passId}
        break Thẻ thông hành không hợp lệ hoặc hết hạn
            RD-->>GW: NULL
            GW-->>Web: 403 FORBIDDEN (QUEUE_PASS_INVALID)
            Web-->>Buyer: Yêu cầu quay lại hàng chờ ảo để xếp hàng
        end
        Note over GW,RD: passId không bị hủy tại bước này (Multi-use Pass)<br/>Chỉ bị hủy sau khi giữ chỗ thành công (201 Created) ở bước cuối pha này
    end

    GW->>BK: Chuyển tiếp request kèm buyerAccountId

    par Kiểm tra giới hạn vé mỗi tài khoản
        BK->>CT: gRPC GetEventPolicy(eventId)
        CT-->>BK: maxTicketsPerAccount (mặc định 2-4 vé), orphanSeatPolicy
    and Đếm số vé tài khoản đã mua và đang giữ
        BK->>DB: Đếm tổng vé của buyerAccountId thuộc eventId (status = PAID hoặc PENDING_PAYMENT)
        DB-->>BK: currentTicketCount
    end

    break currentTicketCount + requestedQuantity > maxTicketsPerAccount
        BK-->>GW: 400 TICKET_LIMIT_EXCEEDED
        GW-->>Web: 400 TICKET_LIMIT_EXCEEDED
        Web-->>Buyer: Báo vượt quá số vé tối đa được mua cho sự kiện này
    end

    opt Vé có chọn chỗ (Seated)
        BK->>BK: Kiểm tra thuật toán quy tắc không để lại 1 ghế trống đơn lẻ (Orphan Seat)
        break Vi phạm quy tắc ghế trống đơn lẻ
            BK-->>GW: 400 ORPHAN_SEAT_DETECTED
            GW-->>Web: 400 ORPHAN_SEAT_DETECTED
            Web-->>Buyer: Báo không được để lại ghế trống đơn lẻ
        end
    end

    BK->>RD: Thực thi Lua script giữ chỗ nguyên tử (TTL = 600s)
    Note over BK,RD: Với Seated: SET seat_lock:{sessionId}:{seatId} bookingId NX EX 600<br/>Với GA: Kiểm tra inventory_ga:{sessionId}:{classId} >= qty và trừ tồn kho<br/>Lưu thông tin tạm giữ vào booking:{bookingId} (buyerAccountId, sessionId, items, expiresAt)
  
    break Bị xung đột ghế hoặc hết vé GA (Lua script trả về thất bại)
        RD-->>BK: SEAT_ALREADY_LOCKED / OUT_OF_STOCK
        BK-->>GW: 409 SEAT_UNAVAILABLE
        GW-->>Web: 409 SEAT_UNAVAILABLE
        Web-->>Buyer: Báo ghế vừa có người khác giữ, yêu cầu chọn lại (passId vẫn còn hiệu lực)
    end
    RD-->>BK: HOLD_SUCCESS

    BK->>RD: Hủy thẻ thông hành sau khi giữ chỗ thành công (DEL waiting_room:pass:{passId})
    Note over BK: Pha 1 hoàn tất trên Redis, không ghi PostgreSQL<br/>Phản hồi nhanh dưới 50ms, chống nghẽn DB khi mở bán vé
    BK-->>GW: 201 Created: bookingId, expiresAt, countdownSeconds = 600
    GW-->>Web: Chuyển tiếp response
    Web-->>Buyer: Khóa ghế thành công, kích hoạt đếm ngược 10 phút và chuyển sang form thông tin
```

---

**1.3. Pha 2: Khởi tạo đơn hàng chính thức trên PostgreSQL (Order Creation)**

Sau khi giữ chỗ thành công ở Pha 1, người mua nhập thông tin người nhận vé và mã ưu đãi giảm giá (nếu có), sau đó bấm Xác nhận đặt vé. Hệ thống kiểm tra phiên giữ chỗ trên Redis, xác thực mã giảm giá, tính toán tổng tiền thanh toán và khởi tạo bản ghi đơn hàng chính thức trên PostgreSQL với trạng thái chờ thanh toán (`PENDING_PAYMENT`).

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
        participant BK as Booking Service
    end
    box rgb(243,229,245) Hạ tầng dữ liệu
        participant RD as Redis
        participant DB as PostgreSQL<br/>booking
    end

    Buyer->>Web: Nhập thông tin người nhận (contactInfo), mã voucher (nếu có) và bấm Xác nhận đặt vé
    Web->>GW: POST /api/v1/orders<br/>bookingId, contactInfo, voucherCode
    GW->>GW: Xác thực JWT, gắn trace_id
    GW->>BK: Chuyển tiếp request kèm buyerAccountId

    BK->>RD: GET booking:{bookingId}
    break Phiên giữ chỗ không tồn tại hoặc đã hết hạn (TTL Expired)
        RD-->>BK: NULL
        BK-->>GW: 400 BOOKING_EXPIRED
        GW-->>Web: 400 BOOKING_EXPIRED
        Web-->>Buyer: Thông báo phiên giữ chỗ đã hết hạn 10 phút, yêu cầu chọn lại vé
    end
    RD-->>BK: Thông tin phiên giữ chỗ (sessionId, items, expiresAt)

    opt Có nhập voucherCode
        BK->>DB: Kiểm tra voucher: thời hạn, used_count < max_usage, min_order_amount
        alt Voucher hợp lệ
            BK->>DB: Kiểm tra voucher_usages theo buyer_account_id
            break Đã từng sử dụng voucher này
                BK-->>GW: 400 VOUCHER_USER_LIMIT_EXCEEDED
                GW-->>Web: 400 VOUCHER_USER_LIMIT_EXCEEDED
                Web-->>Buyer: Báo mã giảm giá đã đạt giới hạn sử dụng trên tài khoản
            end
            BK->>BK: Tính discount_amount, platform_discount, organizer_discount
        else Voucher không hợp lệ hoặc hết lượt
            BK-->>GW: 400 VOUCHER_INVALID
            GW-->>Web: 400 VOUCHER_INVALID
            Web-->>Buyer: Báo mã giảm giá không hợp lệ hoặc đã hết lượt
        end
    end

    BK->>BK: payable_amount = subtotal_amount - discount_amount
    BK->>DB: INSERT orders (buyer_account_id, session_id, status = PENDING_PAYMENT, expires_at = booking.expiresAt)
    BK->>DB: INSERT order_items (status = VALID, danh sách vé và snapshot giá, phí)
    DB-->>BK: orderId

    BK-->>GW: 201 Created: orderId, payable_amount, expiresAt
    GW-->>Web: Chuyển tiếp response
    Web-->>Buyer: Chuyển sang màn hình thanh toán, sẵn sàng tạo phiên thanh toán MoMo
```

---

**1.4. Thanh toán thành công và phát hành vé**

Người mua chọn thanh toán qua cổng MoMo. Cổng MoMo gửi Webhook (IPN) ngầm độc lập về Payment Service. Payment Service xác thực chữ ký bảo mật HMAC, cập nhật trạng thái giao dịch và phát sự kiện lên Kafka để Booking Service chốt đơn, xóa key giữ chỗ trên Redis, Ticketing Service phát hành vé điện tử và Notification Service gửi email xác nhận.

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
        participant PM as Payment Service
        participant BK as Booking Service
        participant TK as Ticketing Service
        participant NT as Notification Service
    end
    box rgb(243,229,245) Hạ tầng dữ liệu
        participant DB as PostgreSQL<br/>payment / booking / ticketing
        participant RD as Redis
        participant KF as Kafka
    end
    box rgb(236,239,241) Dịch vụ bên ngoài
        participant MoMo as MoMo Gateway
    end

    Buyer->>Web: Chọn phương thức MoMo và bấm Xác nhận thanh toán
    Web->>GW: POST /api/v1/payments/create-payment-url (orderId)
    GW->>PM: Chuyển tiếp request kèm buyerAccountId
    PM->>DB: INSERT payment_transactions (status = PENDING, amount, expires_at)
    PM->>MoMo: POST /v2/gateway/api/create (orderId, amount, returnUrl, ipnUrl)
    MoMo-->>PM: payUrl, qrCodeUrl
    PM-->>GW: payUrl
    GW-->>Web: payUrl
    Web-->>Buyer: Điều hướng sang trang thanh toán MoMo / hiển thị QR MoMo

    Buyer->>MoMo: Xác nhận thanh toán thành công trên ứng dụng MoMo

    par Kênh 1: MoMo gọi Webhook IPN (Kênh chính thức xác thực giao dịch)
        MoMo->>GW: POST /api/v1/payments/webhook/momo (partnerCode, orderId, transId, signature...)
        GW->>PM: Chuyển tiếp Webhook
        PM->>DB: INSERT payment_webhooks (raw_payload, signature_valid)
        PM->>PM: Xác thực chữ ký số HMAC-SHA256
        break Chữ ký giả mạo hoặc không hợp lệ
            PM-->>MoMo: 400 BAD_REQUEST (Invalid Signature)
        end
        PM->>DB: UPDATE payment_transactions SET status = SUCCESS, paid_at = NOW(), provider_trans_id, gateway_fee_amount WHERE order_id = orderId AND status = PENDING
        alt Giao dịch được cập nhật thành công (Idempotent)
            PM-)KF: Phát sự kiện PAYMENT_SUCCEEDED (orderId, transId, amount, paidAt)
        end
        PM-->>MoMo: 204 No Content (Xác nhận đã nhận IPN)
    and Kênh 2: Frontend Redirect (Chỉ dùng để cập nhật giao diện)
        MoMo-->>Web: Điều hướng Buyer về returnUrl của Tickeasy
        Web->>GW: GET /api/v1/orders/{orderId}/status
        GW->>BK: Truy vấn trạng thái đơn hàng
        BK-->>Web: Trả về trạng thái hiện tại (PENDING_PAYMENT hoặc PAID)
    end

    Note over BK,KF: Booking Service tiêu thụ sự kiện PAYMENT_SUCCEEDED
    KF-)BK: Nhận sự kiện PAYMENT_SUCCEEDED
    BK->>DB: UPDATE orders SET status = PAID, paid_at = paidAt WHERE id = orderId AND status = PENDING_PAYMENT
  
    alt Đơn hàng cập nhật thành PAID thành công
        BK->>RD: Xóa key giữ chỗ tạm thời (seat_lock:{sessionId}:{seatId}, booking:{bookingId})
        opt Có áp dụng voucher
            BK->>DB: UPDATE vouchers SET used_count = used_count + 1 WHERE id = voucherId
            BK->>DB: INSERT voucher_usages (voucher_id, account_id, order_id, discount_amount)
        end
        BK-)KF: Phát sự kiện ORDER_PAID (orderId, eventId, sessionId, buyerAccountId, customerInfo, orderItems)
    end

    par Phát hành vé điện tử
        KF-)TK: Ticketing Service nhận sự kiện ORDER_PAID
        loop Cho từng item trong orderItems
            TK->>TK: Sinh ticketId (UUID) và qr_secret_hash = HMAC-SHA256(secretKey, ticketId + sessionSecret)
            TK->>DB: INSERT tickets (id = ticketId, order_id, session_id, status = VALID, qr_secret_hash, customer_phone, issued_at = NOW())
        end
        TK-)KF: Phát sự kiện TICKETS_ISSUED (orderId, list<ticketId>)
    and Gửi thông báo cho người mua
        KF-)NT: Notification Service nhận sự kiện TICKETS_ISSUED
        NT->>NT: Tạo file vé điện tử PDF kèm hướng dẫn vào cổng
        NT->>NT: Gửi email xác nhận đơn hàng đính kèm vé và SMS thông báo mã đặt chỗ
    end

    Web->>GW: Polling / Server-Sent Events nhận đơn hàng PAID
    Web-->>Buyer: Hiển thị màn hình đặt vé thành công, vé đã sẵn sàng trong "Vé của tôi"
```

---

**1.5. Hết hạn giữ chỗ hoặc thanh toán thất bại → Nhả chỗ**

Hệ thống xử lý việc giải phóng ghế (nhả chỗ) trong hai tình huống tùy thuộc vào việc người mua đang ở Pha 1 hay Pha 2:

- Tình huống A (Hết hạn hoặc chủ động hủy ở Pha 1): Chưa có đơn hàng trong PostgreSQL. Toàn bộ giải phóng thực hiện nguyên tử trên Redis hoặc tự động hết hạn theo TTL.
- Tình huống B (Hết hạn hoặc thanh toán thất bại ở Pha 2): Đơn hàng đã ở trạng thái `PENDING_PAYMENT`. Hệ thống chuyển đơn hàng sang `CANCELLED` và giải phóng ghế trên Redis.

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
        participant PM as Payment Service
        participant BK as Booking Service
    end
    box rgb(243,229,245) Hạ tầng dữ liệu
        participant DB as PostgreSQL<br/>payment / booking
        participant RD as Redis
        participant KF as Kafka
    end
    box rgb(236,239,241) Dịch vụ bên ngoài
        participant MoMo as MoMo Gateway
    end

    alt Tình huống A: Hủy hoặc hết hạn ở Pha 1 (Chỉ có phiên giữ chỗ trên Redis)
        alt Người mua chủ động bấm Đổi ghế / Hủy phiên
            Buyer->>Web: Bấm Chọn lại ghế / Hủy giữ chỗ
            Web->>GW: DELETE /api/v1/bookings/{bookingId}
            GW->>BK: Chuyển tiếp yêu cầu hủy phiên giữ chỗ
            BK->>RD: Thực thi Lua script giải phóng seat_lock và hoàn tồn kho GA
            RD-->>BK: RELEASE_SUCCESS
            BK-->>Web: 200 OK (Đã nhả ghế)
            Web-->>Buyer: Cập nhật sơ đồ ghế về trạng thái còn trống
        else Người mua đóng trình duyệt hoặc bỏ quên
            Note over RD: Sau 600 giây (10 phút), các key seat_lock và booking:{bookingId} tự động hết hạn (TTL Expired).<br/>PostgreSQL hoàn toàn không bị ảnh hưởng, không phát sinh đơn rác.
        end

    else Tình huống B: Thanh toán thất bại hoặc hết hạn ở Pha 2 (Đã có đơn PENDING_PAYMENT)
        alt Người mua hủy hoặc giao dịch lỗi tại MoMo
            Buyer->>MoMo: Bấm Hủy giao dịch hoặc Giao dịch lỗi (số dư không đủ...)
            MoMo->>GW: POST /api/v1/payments/webhook/momo (resultCode != 0)
            GW->>PM: Chuyển tiếp Webhook
            PM->>DB: UPDATE payment_transactions SET status = FAILED / CANCELLED WHERE order_id = orderId
            PM-)KF: Phát sự kiện PAYMENT_FAILED (orderId, failureReason)
            KF-)BK: Booking Service nhận PAYMENT_FAILED
        else Hết thời gian giữ chỗ (Hết hạn 10 phút + thời gian ân hạn)
            Note over BK: Background Worker kiểm tra định kỳ các đơn PENDING_PAYMENT có expires_at < NOW()
            BK->>PM: gRPC CheckPaymentStatus(orderId)
            PM-->>BK: status != SUCCESS (Không có giao dịch thành công)
        end

        BK->>DB: UPDATE orders SET status = CANCELLED WHERE id = orderId AND status = PENDING_PAYMENT
        BK->>DB: UPDATE order_items SET status = CANCELLED WHERE order_id = orderId

        BK->>RD: Thực thi Lua script giải phóng chỗ nguyên tử
        Note over BK,RD: Với Seated: DEL seat_lock:{sessionId}:{seatId}<br/>Với GA: Tăng lại inventory_ga:{sessionId}:{classId} = inventory_ga + qty<br/>Xóa key booking:{bookingId}
        RD-->>BK: RELEASE_SUCCESS

        opt Người mua đang mở Web App
            Web->>GW: GET /api/v1/orders/{orderId}/status
            GW-->>Web: Trả về trạng thái CANCELLED
            Web-->>Buyer: Thông báo phiên giữ chỗ đã hết hạn hoặc giao dịch không thành công, ghế đã được nhả
        end
    end
```

---

**1.6. Kết quả thanh toán về trễ → Hoàn tiền tự động**

Xảy ra khi người mua thực hiện thanh toán vào phút cuối sát thời điểm hết hạn giữ chỗ (hoặc Webhook MoMo bị trễ mạng). Khi IPN thành công gửi tới thì đơn hàng đã bị hủy do timeout và ghế đã bị người khác mua mất. Hệ thống phát lệnh hoàn tiền tự động 100% qua MoMo, nền tảng Tickeasy tự chịu mọi chi phí cổng thanh toán.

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
        participant PM as Payment Service
        participant BK as Booking Service
        participant NT as Notification Service
    end
    box rgb(243,229,245) Hạ tầng dữ liệu
        participant DB as PostgreSQL<br/>payment / booking
        participant RD as Redis
        participant KF as Kafka
    end
    box rgb(236,239,241) Dịch vụ bên ngoài
        participant MoMo as MoMo Gateway
    end

    Note over Buyer,MoMo: Đơn hàng orderId đã bị hủy (status = CANCELLED) ở luồng 1.5 do timeout 10 phút.<br/>Ghế đã được giải phóng và có khách hàng khác đặt giữ chỗ trước đó.

    MoMo->>GW: POST /api/v1/payments/webhook/momo (Kết quả SUCCESS gửi về trễ)
    GW->>PM: Chuyển tiếp Webhook
    PM->>PM: Xác thực chữ ký số HMAC-SHA256 hợp lệ
    PM->>DB: UPDATE payment_transactions SET status = SUCCESS, paid_at = NOW(), provider_trans_id, gateway_fee_amount WHERE order_id = orderId
    PM-)KF: Phát sự kiện PAYMENT_SUCCEEDED (orderId, transId, amount, paidAt)

    KF-)BK: Booking Service nhận PAYMENT_SUCCEEDED
    BK->>DB: SELECT status FROM orders WHERE id = orderId
    DB-->>BK: status = CANCELLED (Đơn hàng đã bị hủy trước đó)

    BK->>RD: Kiểm tra xem ghế cũ hoặc suất diễn còn trống để cấp lại không
    RD-->>BK: Ghế cũ đã bị người khác giữ / Vé GA đã hết tồn kho

    Note over BK: Không thể phục hồi đơn hàng vì ghế đã mất. Bắt đầu luồng hoàn tiền tự động 100%.
    BK->>DB: UPDATE orders SET status = REFUNDED WHERE id = orderId
    BK-)KF: Phát sự kiện ORDER_AUTO_REFUND_REQUESTED (orderId, transId, amount, reason = 'LATE_PAYMENT_SEAT_UNAVAILABLE')

    KF-)PM: Payment Service nhận sự kiện ORDER_AUTO_REFUND_REQUESTED
    PM->>DB: INSERT refunds (order_id, transaction_id, refund_amount = amount, status = PENDING, reason = 'LATE_PAYMENT')
    DB-->>PM: refundId

    PM->>MoMo: POST /v2/gateway/api/refund (transId, amount, refundId, description = "Hoàn tiền do thanh toán quá hạn giữ chỗ")
    MoMo-->>PM: 200 OK: resultCode = 0 (Hoàn tiền thành công), providerRefundId

    PM->>DB: UPDATE refunds SET status = SUCCESS, provider_refund_id = providerRefundId, completed_at = NOW() WHERE id = refundId
    Note over PM: Nền tảng Tickeasy tự chịu 100% phí cổng thanh toán (phí thu + phí hoàn), không ghi nợ cho BTC
    PM-)KF: Phát sự kiện PAYMENT_REFUNDED (orderId, refundAmount, completedAt)

    par Gửi thông báo hoàn tiền cho người mua
        KF-)NT: Notification Service nhận sự kiện PAYMENT_REFUNDED
        NT->>NT: Gửi email và SMS giải thích lý do thanh toán về trễ sau khi hết hạn giữ chỗ và xác nhận đã hoàn trả 100% tiền về ví MoMo
    and Cập nhật giao diện
        Web->>GW: GET /api/v1/orders/{orderId}/status
        GW-->>Web: Trả về trạng thái REFUNDED kèm lý do hết hạn giữ chỗ
        Web-->>Buyer: Hiển thị thông báo xin lỗi: thanh toán trễ, số ghế đã có người mua, tiền đã được hoàn lại 100%
    end
```

---

## 2. Lưu ý nghiệp vụ và kỹ thuật

**2.1. Cơ chế phòng chờ ảo bảo vệ hệ thống tại API Gateway (Virtual Waiting Room)**

- Phòng chờ ảo được cài đặt trực tiếp tại lớp biên API Gateway dựa trên Redis Sorted Set, hoạt động như một van điều tiết lưu lượng (Traffic Throttle):
  - Kích hoạt tự động theo ngưỡng RPS: Gateway theo dõi lưu lượng vào endpoint đặt vé bằng bộ đếm trượt trên Redis. Khi RPS vượt ngưỡng cấu hình (mặc định 500 RPS trong 10 giây liên tiếp), cờ `waiting_room:enabled:{sessionId}` tự động chuyển sang `true`. Ngưỡng này có thể điều chỉnh động qua cấu hình mà không cần triển khai lại.
  - Kích hoạt thủ công: Ban tổ chức hoặc admin hệ thống có thể chủ động bật phòng chờ trước giờ mở bán cho các sự kiện dự kiến lưu lượng cao thông qua API quản trị.
  - Tắt tự động: Khi RPS giảm xuống dưới ngưỡng an toàn liên tục trong 60 giây và hàng đợi Sorted Set đã rỗng (`ZCARD = 0`), cờ `waiting_room:enabled` tự động chuyển về `false`.
  - Khi lưu lượng dưới ngưỡng và phòng chờ không được bật thủ công: Cờ `waiting_room:enabled:{sessionId}` là `false`, người mua được cấp thẻ thông hành ngay lập tức mà không phải xếp hàng.
  - Khi phòng chờ đang bật: Mọi người mua truy cập được xếp vào Redis Sorted Set `waiting_room:queue:{sessionId}` với score là timestamp gia nhập hàng chờ.
  - Thuật toán xả hàng (Admission Controller): Định kỳ mỗi khoảng thời gian (ví dụ 10 giây), một đợt gồm $N$ người mua đầu hàng chờ được rút khỏi Sorted Set (`ZPOPMIN`) và được cấp `passId` lưu vào `waiting_room:pass:{passId}` với TTL 5 phút.
  - Thẻ thông hành `passId` bắt buộc phải có khi gọi `POST /api/v1/bookings`. Thẻ hoạt động theo cơ chế Multi-use trong phiên: chỉ bị hủy khi giữ chỗ thành công (`201 Created`), nếu ghế bị xung đột (`409 SEAT_UNAVAILABLE`) thì `passId` vẫn còn hiệu lực trong TTL 5 phút để người mua được chọn lại ghế khác mà không phải xếp hàng lại.
  - Hiển thị tồn kho và đóng hàng đợi sớm: Response cập nhật vị trí luôn kèm trường `remainingTickets` (lấy từ counter tồn kho trên Redis). Khi tồn kho giảm về 0, Gateway tự động xóa toàn bộ hàng đợi (`DEL waiting_room:queue:{sessionId}`) và phát sự kiện `SOLD_OUT` qua SSE cho mọi người đang chờ.
  - Kênh cập nhật thời gian thực: Thay vì client polling định kỳ (gây 10.000+ RPS overhead), hệ thống sử dụng kênh SSE (Server-Sent Events) 1 chiều từ Gateway đến Web App. Mỗi chu kỳ xả hàng, Gateway chủ động push cập nhật vị trí mới, trạng thái `ADMITTED` (kèm `passId`) hoặc `SOLD_OUT` cho toàn bộ client đang kết nối.

**2.2. Phòng chống xung đột giữ chỗ và cơ chế hai pha (Two-Phase Booking & Order)**

- Cơ chế tách biệt hai pha (`POST /api/v1/bookings` và `POST /api/v1/orders`) giúp hệ thống bảo vệ cơ sở dữ liệu PostgreSQL triệt để:
  - Ở Pha 1, khóa giữ ghế ngồi (`seat_lock:{sessionId}:{seatId}`) và bộ đếm tồn kho vé đứng (`inventory_ga:{sessionId}:{classId}`) được quản lý hoàn toàn trên Redis thông qua các Lua script thực thi nguyên tử (Atomic Execution). Thời gian phản hồi duy trì ở mức p95 < 50ms, đáp ứng tiêu chuẩn NFR02 và NFR03 khi lưu lượng đạt ≥ 1.000 RPS.
  - Khi người dùng chọn ghế nhưng bỏ giỏ hàng (Cart Abandonment), toàn bộ dữ liệu tạm giữ tự động hết hạn và biến mất trên Redis sau 10 phút, không để lại bất kỳ bản ghi rác nào trên bảng `orders` của PostgreSQL.
  - Ở Pha 2, cơ sở dữ liệu PostgreSQL chỉ thực hiện ghi bản ghi đơn hàng khi người dùng thực sự hoàn tất nhập thông tin và xác nhận đặt vé.

**2.3. Kiểm tra giới hạn số vé mỗi tài khoản**

- Tickeasy bắt buộc người mua phải đăng nhập tài khoản trước khi giữ chỗ để ngăn chặn đầu cơ và gom vé tự động (Scalping).
- Hạn mức vé mua trên mỗi tài khoản cho một sự kiện (mặc định từ 2 đến 4 vé) được tính bằng tổng: số vé đã mua thành công (`PAID`) cộng với số vé đang nằm trong các đơn hàng chờ thanh toán (`PENDING_PAYMENT`) trên PostgreSQL, cộng thêm số vé đang giữ trong phiên hiện tại (`HELD`) trên Redis. Request sẽ bị từ chối ngay lập tức nếu vượt hạn mức này.

**2.4. Xử lý thanh toán Idempotent qua Webhook IPN**

- Thông báo Webhook từ cổng thanh toán MoMo là căn cứ duy nhất để xác nhận thanh toán thành công và phát hành vé, tuyệt đối không dựa vào đường dẫn chuyển hướng (redirect URL) của trình duyệt.
- Bảng `payment_transactions` và `payment_webhooks` sử dụng cơ chế kiểm tra idempotent thông qua `order_id` và câu lệnh `UPDATE ... WHERE status = PENDING`. Khi nhận các gói tin IPN gửi lặp lại từ MoMo, hệ thống chỉ xử lý và phát sự kiện Kafka một lần duy nhất (NFR05).

**2.5. Thời gian ân hạn trước khi hủy đơn hàng (Grace Period)**

- Thời gian giữ chỗ chuẩn trên giao diện là 10 phút. Tuy nhiên, khi đồng hồ đếm ngược chạm 0, hệ thống không nhả ghế tức thì mà áp dụng thời gian ân hạn từ 2 đến 3 phút nhằm chờ các giao dịch người mua quét mã thanh toán ở những giây cuối cùng.
- Trước khi thực hiện hủy đơn hàng (`orders` chuyển sang `CANCELLED`), tiến trình worker luôn chủ động gọi gRPC sang Payment Service để xác minh không có phiên thanh toán nào đang chờ xác nhận kết quả.

**2.6. Cơ chế hạch toán tài chính khi hoàn tiền tự động (Late Payment)**

- Theo quy định tại mục 7 tài liệu [pricing-fee-business.md](../02-business/pricing-fee-business.md), trường hợp hoàn tiền tự động do thanh toán về trễ là sự cố kỹ thuật từ hệ thống, do đó người mua được nhận lại 100% tiền vé.
- Nền tảng Tickeasy tự chịu toàn bộ phí thanh toán ban đầu và phí chuyển tiền hoàn của MoMo. Giao dịch này không ghi nhận doanh thu, không thu phí nền tảng và không phát sinh công nợ đối với ban tổ chức trong kỳ quyết toán.
