## 1. Đặt vé và thanh toán (Tách thành nhiều sơ đồ sequence nếu luồng phức tạp)

- Giữ chỗ và tạo đơn đặt vé (gồm kiểm tra giới hạn vé mỗi tài khoản)
- Thanh toán thành công → phát hành vé
- Hết hạn giữ chỗ / thanh toán thất bại → nhả chỗ
- Kết quả thanh toán về trễ → hoàn tiền tự động


## 2. Dòng tiền (Tách thành nhiều sơ đồ sequence nếu luồng phức tạp)

- Người mua hủy toàn bộ order theo chính sách snapshot (`buyer-order-cancellation-flow.md`)
- Ban tổ chức yêu cầu hoàn tiền toàn bộ theo suất diễn hoặc sự kiện → admin phê duyệt (`organizer-refund-request-flow.md`)
- Xử lý hoàn tiền hàng loạt bất đồng bộ theo batch (`refund-batch-processing-flow.md`)
- Quyết toán, giải ngân và xử lý công nợ ban tổ chức (`organizer-settlement-flow.md`)


## 3. Check-in (Tách thành nhiều sơ đồ sequence nếu luồng phức tạp)

- Sinh và làm mới mã QR động
- Xử lý một lượt quét vé (online)
- Soát vé offline và đồng bộ lại


**Lưu ý:** Mỗi flow sẽ là một file .md nằm trong `/docs/03-architecture` và có tên file theo cấu trúc `[flow-name]-flow.md`. Ví dụ: `ticket-reservation-flow.md`
