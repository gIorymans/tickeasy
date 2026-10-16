# Luồng đặt vé và thanh toán

## 1. Sơ đồ luồng

**1.1. Giữ chỗ và tạo đơn đặt vé**

Người mua đã đăng nhập thực hiện chọn ghế hoặc số lượng vé. Hệ thống kiểm tra giới hạn vé tối đa theo tài khoản, quy tắc ghế đơn lẻ (orphan seat), áp dụng mã giảm giá và thực hiện khóa giữ chỗ nguyên tử trên Redis trong 10 phút trước khi khởi tạo đơn hàng trên PostgreSQL.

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

    Buyer->>Web: Chọn ghế (Seated) hoặc số lượng (GA), nhập thông tin liên hệ và voucher (nếu có)
    Web->>GW: POST /api/v1/bookings/reserve<br/>sessionId, items, voucherCode, contactInfo
    GW->>GW: Xác thực JWT, rate limit, gắn trace_id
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
        BK->>BK: Kiểm tra quy tắc không để lại 1 ghế trống đơn lẻ (Orphan Seat)
        break Vi phạm quy tắc ghế trống đơn lẻ
            BK-->>GW: 400 ORPHAN_SEAT_DETECTED
            GW-->>Web: 400 ORPHAN_SEAT_DETECTED
            Web-->>Buyer: Báo không được để lại ghế trống đơn lẻ
        end
    end

    BK->>RD: Thực thi Lua script giữ chỗ nguyên tử (TTL = 600s)
    Note over BK,RD: Với Seated: SET seat_lock:{sessionId}:{seatId} reservationId NX EX 600<br/>Với GA: Kiểm tra inventory_ga:{sessionId}:{classId} >= qty và trừ tồn kho<br/>Lưu thông tin tạm giữ vào reservation:{reservationId}
  
    break Bị xung đột ghế hoặc hết vé GA (Lua script trả về thất bại)
        RD-->>BK: SEAT_ALREADY_LOCKED / OUT_OF_STOCK
        BK-->>GW: 409 SEAT_UNAVAILABLE
        GW-->>Web: 409 SEAT_UNAVAILABLE
        Web-->>Buyer: Báo ghế vừa có người khác giữ, yêu cầu chọn lại
    end
    RD-->>BK: HOLD_SUCCESS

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
    BK->>DB: INSERT orders (status = PENDING_PAYMENT, expires_at = NOW() + 10m)
    BK->>DB: INSERT order_items (status = VALID, danh sách vé và snapshot giá, phí)
    DB-->>BK: orderId

    BK-->>GW: 201 Created: orderId, payable_amount, expiresAt, countdownSeconds = 600
    GW-->>Web: Chuyển tiếp response
    Web-->>Buyer: Chuyển sang màn hình thanh toán, kích hoạt đồng hồ đếm ngược 10 phút
```

---

**1.2. Thanh toán thành công và phát hành vé**

Người mua thanh toán qua cổng MoMo. Cổng MoMo gửi Webhook (IPN) ngầm độc lập về Payment Service. Payment Service xác thực chữ ký bảo mật HMAC, cập nhật trạng thái giao dịch và phát sự kiện lên Kafka để Booking Service chốt đơn, Ticketing Service phát hành vé và Notification Service gửi email xác nhận.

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

    par Kênh 1: MoMo gọi Webhook IPN (Kênh chính thức)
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
    and Kênh 2: Frontend Redirect (Chỉ để cập nhật giao diện)
        MoMo-->>Web: Điều hướng Buyer về returnUrl của Tickeasy
        Web->>GW: GET /api/v1/orders/{orderId}/status
        GW->>BK: Truy vấn trạng thái đơn hàng
        BK-->>Web: Trả về trạng thái hiện tại (PENDING_PAYMENT hoặc PAID)
    end

    Note over BK,KF: Booking Service tiêu thụ sự kiện PAYMENT_SUCCEEDED
    KF-)BK: Nhận sự kiện PAYMENT_SUCCEEDED
    BK->>DB: UPDATE orders SET status = PAID, paid_at = paidAt WHERE id = orderId AND status = PENDING_PAYMENT
  
    alt Đơn hàng cập nhật thành PAID thành công
        BK->>RD: Xóa key giữ chỗ tạm thời (seat_lock:{sessionId}:{seatId}, reservation:{reservationId})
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

**1.3. Hết hạn giữ chỗ hoặc thanh toán thất bại → Nhả chỗ**

Xảy ra khi người mua chủ động hủy giao dịch trên cổng thanh toán, thanh toán thất bại, hoặc hết 10 phút đếm ngược mà chưa thanh toán xong. Hệ thống lập tức hủy đơn hàng và giải phóng ghế trên Redis về trạng thái sẵn sàng để người khác mua.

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

    alt Trường hợp 1: Người mua hủy hoặc thanh toán thất bại tại MoMo
        Buyer->>MoMo: Bấm Hủy giao dịch hoặc Giao dịch lỗi (số dư không đủ...)
        MoMo->>GW: POST /api/v1/payments/webhook/momo (resultCode != 0)
        GW->>PM: Chuyển tiếp Webhook
        PM->>DB: UPDATE payment_transactions SET status = FAILED / CANCELLED WHERE order_id = orderId
        PM-)KF: Phát sự kiện PAYMENT_FAILED (orderId, failureReason)
        KF-)BK: Booking Service nhận PAYMENT_FAILED
    else Trường hợp 2: Hết thời gian giữ chỗ (Hết hạn 10 phút + thời gian ân hạn)
        Note over BK: Background Worker kiểm tra định kỳ các đơn PENDING_PAYMENT có expires_at < NOW()
        BK->>PM: gRPC CheckPaymentStatus(orderId)
        PM-->>BK: status != SUCCESS (Không có giao dịch thành công)
    end

    BK->>DB: UPDATE orders SET status = CANCELLED WHERE id = orderId AND status = PENDING_PAYMENT
    BK->>DB: UPDATE order_items SET status = CANCELLED WHERE order_id = orderId

    BK->>RD: Thực thi Lua script giải phóng chỗ nguyên tử
    Note over BK,RD: Với Seated: DEL seat_lock:{sessionId}:{seatId}<br/>Với GA: Tăng lại inventory_ga:{sessionId}:{classId} = inventory_ga + qty<br/>Xóa key reservation:{reservationId}
    RD-->>BK: RELEASE_SUCCESS

    opt Người mua đang mở Web App
        Web->>GW: GET /api/v1/orders/{orderId}/status
        GW-->>Web: Trả về trạng thái CANCELLED
        Web-->>Buyer: Thông báo phiên giữ chỗ đã hết hạn hoặc giao dịch không thành công, ghế đã được nhả
    end
```

---

**1.4. Kết quả thanh toán về trễ → Hoàn tiền tự động**

Xảy ra khi người mua thực hiện thanh toán vào phút cuối sát thời điểm hết hạn giữ chỗ (hoặc Webhook MoMo bị trễ mạng). Khi IPN thành công gửi tới thì đơn hàng đã bị hủy do timeout và ghế đã bị người khác mua mất. Hệ thống phát lệnh hoàn tiền tự động 100% qua MoMo, nền tảng Tickeasy tự chịu mọi chi phí cổng thanh toán.

---

## 2. Lưu ý nghiệp vụ và kỹ thuật

**2.1. Phòng chống xung đột giữ chỗ đồng thời (Race Condition)**

- Khóa giữ ghế ngồi (`seat_lock:{sessionId}:{seatId}`) và bộ đếm tồn kho vé đứng (`inventory_ga:{sessionId}:{classId}`) được quản lý hoàn toàn trên Redis thông qua các Lua script thực thi nguyên tử (Atomic Execution).
- Cơ sở dữ liệu PostgreSQL không chịu tải trực tiếp cho các thao tác thử chọn/bỏ chọn ghế với tần suất cao (đáp ứng tiêu chuẩn NFR02 thời gian phản hồi p95 < 500ms và NFR03 chống bán vượt khi có ≥ 1.000 RPS).

**2.2. Kiểm tra giới hạn số vé mỗi tài khoản**

- Tickeasy bắt buộc người mua phải đăng nhập tài khoản trước khi giữ chỗ để ngăn chặn đầu cơ và gom vé tự động (Scalping).
- Hạn mức vé mua trên mỗi tài khoản cho một sự kiện (thường từ 2 đến 4 vé) được tính bằng tổng: số vé đã mua thành công (`PAID`) cộng với số vé đang nằm trong các đơn hàng chờ thanh toán (`PENDING_PAYMENT`). Request sẽ bị từ chối ngay lập tức nếu vượt hạn mức này.

**2.3. Xử lý thanh toán Idempotent qua Webhook IPN**

- Thông báo Webhook từ cổng thanh toán MoMo là căn cứ duy nhất để xác nhận thanh toán thành công và phát hành vé, tuyệt đối không dựa vào đường dẫn chuyển hướng (redirect URL) của trình duyệt.
- Bảng `payment_transactions` và `payment_webhooks` sử dụng cơ chế kiểm tra idempotent thông qua `order_id` và câu lệnh `UPDATE ... WHERE status = PENDING`. Khi nhận các gói tin IPN gửi lặp lại từ MoMo, hệ thống chỉ xử lý và phát sự kiện Kafka một lần duy nhất (NFR05).

**2.4. Thời gian ân hạn trước khi hủy đơn hàng (Grace Period)**

- Thời gian giữ chỗ chuẩn trên giao diện là 10 phút. Tuy nhiên, khi đồng hồ đếm ngược chạm 0, hệ thống không nhả ghế tức thì mà áp dụng thời gian ân hạn từ 2 đến 3 phút nhằm chờ các giao dịch người mua quét mã thanh toán ở những giây cuối cùng.
- Trước khi thực hiện hủy đơn hàng (`orders` chuyển sang `CANCELLED`), tiến trình worker luôn chủ động gọi gRPC sang Payment Service để xác minh không có phiên thanh toán nào đang chờ xác nhận kết quả.

**2.5. Cơ chế hạch toán tài chính khi hoàn tiền tự động (Late Payment)**

- Theo quy định tại mục 7 tài liệu [pricing-fee-business.md](file:///d:/1Study/DoAnTotNghiep/tickeasy/docs/02-business/pricing-fee-business.md), trường hợp hoàn tiền tự động do thanh toán về trễ là sự cố kỹ thuật từ hệ thống, do đó người mua được nhận lại 100% tiền vé.
- Nền tảng Tickeasy tự chịu toàn bộ phí thanh toán ban đầu và phí chuyển tiền hoàn của MoMo. Giao dịch này không ghi nhận doanh thu, không thu phí nền tảng và không phát sinh công nợ đối với ban tổ chức trong kỳ quyết toán.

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

    Note over Buyer,MoMo: Đơn hàng orderId đã bị hủy (status = CANCELLED) ở luồng 1.3 do timeout 10 phút.<br/>Ghế đã được giải phóng và có khách hàng khác đặt giữ chỗ trước đó.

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
