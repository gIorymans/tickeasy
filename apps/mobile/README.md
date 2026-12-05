# Tickeasy Scanner

Ứng dụng Flutter dành cho nhân viên soát vé, hiện thực task 1–3 trong
[CHECKER_TASKS.md](../../docs/08-uidesign/CHECKER_TASKS.md).
Giao diện theo [CHECKER_DESIGN.md](../../docs/08-uidesign/CHECKER_DESIGN.md).
Phụ trách: nhóm phát triển Tickeasy, khu vực Scanner App.

## Môi trường

- Flutter 3.47.7, Dart 3.13.5; dùng SDK hiện có theo xác nhận của người dùng,
  thay cho Flutter 3.38.x trong tài liệu kiến trúc.
- Android SDK và JDK tương thích Flutter. Android/iOS application ID:
  `vn.tickeasy.scanner`.
- Build iOS cần macOS, Xcode và cấu hình ký ứng dụng của nhóm.
- SQLite chạy cục bộ trên thiết bị.

Chạy các lệnh sau từ `apps/mobile`:

```powershell
flutter pub get
flutter gen-l10n
flutter devices
flutter run -d <deviceId> --dart-define=GATEWAY_URL=http://10.0.2.2:8080
```

Font Plus Jakarta Sans và JetBrains Mono cùng giấy phép OFL nằm trong
`assets/fonts`, được đóng gói để dùng khi không có mạng.
Chuỗi giao diện nằm trong `lib/l10n/app_vi.arb` và `app_en.arb`.
Tiếng Việt là mặc định; có thể đổi ngôn ngữ trong khung Tài khoản.

## Kết nối máy chủ

`GATEWAY_URL` là địa chỉ gốc của API Gateway, không chứa thông tin đăng nhập,
query hoặc fragment. Bản release chỉ nhận HTTPS; bản debug nhận thêm HTTP để gọi
gateway chạy trên máy phát triển (`10.0.2.2` là máy host khi dùng Android
emulator; thiết bị thật dùng địa chỉ mạng của máy host).

```powershell
flutter run -d <deviceId> --dart-define=GATEWAY_URL=https://gateway.example.com
```

| Chức năng | API |
|---|---|
| Đăng nhập, làm mới phiên | `POST /api/v1/sessions`, `POST /api/v1/sessions/current/refresh` |
| Sự kiện và suất được soát | `GET /api/v1/accounts/me/checkin-events`, `GET .../{eventId}/sessions` |
| Tải vé, tìm vé | `GET /api/v1/tickets`, `GET /api/v1/tickets/search` |
| Soát vé, đồng bộ | `POST /api/v1/checkin-scans`, `POST /api/v1/checkin-scan-batches` |
| Tài khoản | `GET /api/v1/accounts/me` |

Phiên được lưu bằng Keychain/Keystore và được làm mới khi mở app, trở lại
foreground hoặc sau một phút. Lỗi mạng không xóa phiên còn hạn. Access token đã
hết hạn được đổi bằng refresh token; nếu không đổi được (kể cả do mất mạng) hoặc
máy chủ báo thu hồi, app xóa phiên và metadata của tài khoản rồi trở về Đăng nhập
kèm lý do. Vì vậy thời gian soát vé ngoại tuyến bị giới hạn bởi thời hạn access
token (`JWT_EXPIRATION_MS` của Identity, mặc định 15 phút).

## Kiểm tra và build

```powershell
dart format --output=none --set-exit-if-changed .
flutter analyze
flutter build apk --debug
```

APK debug: `build/app/outputs/flutter-apk/app-debug.apk`.
Kiểm tra giao diện trên thiết bị Android ở chiều rộng 320, 360, 412dp,
cỡ chữ 1,0 / 1,3 / 2,0 và bàn phím mở.

Chưa cấu hình phát hành lên store. Cấu hình ký Android hiện là cấu hình debug
của scaffold; build iOS và ký/phát hành cần thực hiện trên macOS theo quy trình
triển khai của nhóm. Không đưa keystore, token hoặc thông tin ký thật vào repo.
