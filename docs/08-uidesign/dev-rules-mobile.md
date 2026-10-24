# DEVRULES MOBILE

Quy tắc viết code cho Scanner App (`apps/mobile`, Flutter), thay thế [dev-rules.md](dev-rules.md) cho app này. Giao diện, trợ năng và dữ liệu kiểm thử theo [CHECKER_DESIGN.md](CHECKER_DESIGN.md).

1. Tách widget: Không viết cả màn hình trong một `build` dài. Tách thành class widget riêng, không tách bằng hàm `_buildX()`.
2. Màn hình điện thoại: Chỉ hướng dọc. Đúng ở chiều rộng 320 đến 412dp và hệ số phóng chữ đến 2,0; không lỗi overflow, không khóa cỡ chữ, chừa vùng an toàn và bàn phím.
3. Token: Màu, chữ, khoảng cách, bo góc lấy từ một file token khớp CHECKER_DESIGN.md, đưa vào `ThemeData` và `ThemeExtension`. Không viết giá trị trực tiếp trong widget; ghi đè theme mặc định của Material 3.
4. Tách logic: `build` không có tác dụng phụ. Gọi API, đọc ghi SQLite, kiểm tra chữ ký QR đặt ở repository và tầng state; widget chỉ đọc state và gửi sự kiện.
5. Đầy đủ trạng thái: Dữ liệu bất đồng bộ có loading, empty, error và offline. Thao tác gửi có trạng thái đang xử lý và chặn bấm lặp.
6. Ngôn ngữ: Chuỗi giao diện đặt trong file ARB (`vi` mặc định, `en`), không viết trực tiếp trong widget.
7. Dữ liệu mock: Tách file riêng, đúng hình dạng `{ data, meta }`, bật bằng `--dart-define`, không có trong bản release.
8. Quy ước mã nguồn: Theo Effective Dart (file `snake_case`, hằng số `lowerCamelCase`), comment tiếng Anh. Phải sạch `dart format` và `flutter analyze`.
9. Không che lỗi: Không `dynamic` khi biết kiểu, không `// ignore:`, không `!` khi không chắc non-null, không `catch` rỗng. JSON parse vào class có kiểu.
10. Vòng đời: Dispose mọi controller, stream, timer, camera. Kiểm tra `context.mounted` sau `await`. Tạm dừng camera khi app vào nền.
11. Offline trước: Soát vé luôn đọc dữ liệu từ SQLite trên máy. Request có timeout (lượt quét 1 giây). Hàng đợi đồng bộ phải còn sau khi tắt app. Mốc thời gian nghiệp vụ lấy từ một service đồng hồ dùng `clockOffset`, không gọi `DateTime.now()` rải rác.
12. Bảo mật: Token lưu trong Keychain/Keystore, SQLite mã hóa. Không log token, `qrPayload`, `qr_secret_hash` hay thông tin cá nhân.
13. Hiệu năng: Việc nặng (tải 50.000 vé, đồng bộ hàng nghìn lượt quét) chạy theo lô hoặc trên isolate riêng. Danh sách dài dùng `ListView.builder`.
