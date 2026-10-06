## 1. Đặt vé và thanh toán (Tách thành nhiều sơ đồ sequence nếu luồng phức tạp)

- Giữ chỗ và tạo đơn đặt vé (gồm kiểm tra giới hạn vé mỗi tài khoản)
- Thanh toán thành công → phát hành vé
- Hết hạn giữ chỗ / thanh toán thất bại → nhả chỗ
- Kết quả thanh toán về trễ → hoàn tiền tự động


## 2. Dòng tiền (Tách thành nhiều sơ đồ sequence nếu luồng phức tạp)

- Người mua chủ động huỷ vé → hoàn tiền
- Ban tổ chức huỷ sự kiện → hoàn tiền hàng loạt
- Quyết toán cho ban tổ chức sau sự kiện


## 3. Check-in (Tách thành nhiều sơ đồ sequence nếu luồng phức tạp)

- Sinh và làm mới mã QR động
- Xử lý một lượt quét vé (online)
- Soát vé offline và đồng bộ lại


**Lưu ý:** Mỗi flow sẽ là một file .md nằm trong `/docs/03-architecture` và có tên file theo cấu trúc `[flow-name]-flow.md`. Ví dụ: `ticket-reservation-flow.md`