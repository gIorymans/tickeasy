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
- SQLite chạy cục bộ; ba task này không cần máy chủ cơ sở dữ liệu riêng.

Chạy các lệnh sau từ `apps/mobile`:

```powershell
flutter pub get
flutter gen-l10n
flutter devices
flutter run -d <deviceId> --dart-define=USE_MOCK=true
```

Font Plus Jakarta Sans và JetBrains Mono cùng giấy phép OFL nằm trong
`assets/fonts`, được đóng gói để dùng khi không có mạng.
Chuỗi giao diện nằm trong `lib/l10n/app_vi.arb` và `app_en.arb`.
Tiếng Việt là mặc định; có thể đổi ngôn ngữ trong khung Tài khoản.

## Chạy với dữ liệu mock

Mock chỉ bật khi truyền `USE_MOCK=true` và không chạy được ở bản release.
Fixture nằm riêng trong `lib/data/mock/checker_fixtures.dart`, dùng envelope
`{ data, meta }` và `{ error: { code, message, details } }`.

Tài khoản thử nghiệm: `checker@tickeasy.test`, mật khẩu `Tickeasy123`.
Email `locked@tickeasy.test` mô phỏng tài khoản bị khóa;
`offline@tickeasy.test` mô phỏng mất mạng khi đăng nhập. Hai trường hợp này
nhận mật khẩu bất kỳ không rỗng. Thông tin khác báo sai email hoặc mật khẩu.
Đây chỉ là thông tin fixture, không phải tài khoản trên máy chủ.

```powershell
flutter run -d <deviceId> --dart-define=USE_MOCK=true --dart-define=MOCK_SCENARIO=offline
```

| `MOCK_SCENARIO` | Hành vi |
|---|---|
| `normal` (mặc định) | Danh sách có suất hôm nay, ngày khác, tên dài và các sự kiện bị lọc |
| `empty` | Không có sự kiện được gán |
| `offline` | Chỉ đọc cache có dấu dữ liệu vé trên máy; chạy `normal` trước để tạo fixture |
| `offline-empty` | Xóa metadata mock của tài khoản rồi hiển thị trạng thái ngoại tuyến rỗng |
| `event-error` | Lỗi tải danh sách sự kiện |
| `expired` | Cấp phiên 15 giây khi đăng nhập hoặc rút ngắn phiên đang lưu khi kiểm tra lại |
| `revoked` | Kiểm tra lại phiên trả về lý do bị thu hồi |

Thêm `--dart-define=MOCK_LOCALE=en` để kiểm tra giao diện tiếng Anh.
Ứng dụng giữ phiên qua lần mở lại; đổi scenario không tự xóa phiên còn hạn.
Scenario `expired` rút ngắn phiên đang lưu khi mở lại app hoặc kiểm tra lại phiên,
để thử hết hạn mà không cần xóa dữ liệu ứng dụng.
Kiểm tra thu hồi diễn ra khi mở app, trở lại foreground và định kỳ mỗi phút.

Mock có kho phiên và cơ sở dữ liệu riêng với chế độ thật. Dấu dữ liệu vé trong
fixture là mô phỏng; chưa có vé, khóa QR hoặc dữ liệu người mua trong cache này.

## Kết nối máy chủ

```powershell
flutter run -d <deviceId> --dart-define=GATEWAY_URL=https://gateway.example.com
```

`GATEWAY_URL` là địa chỉ HTTPS gốc của API Gateway, không chứa thông tin đăng nhập,
query hoặc fragment. Không truyền `USE_MOCK` khi dùng dịch vụ thật.
Adapter đăng nhập dùng `POST /api/v1/auth/login` và `/api/v1/auth/refresh`
đã có trong Identity, đọc cặp `accessToken`/`refreshToken` và hỗ trợ định dạng
lỗi hiện tại của backend cùng envelope lỗi chuẩn.

API danh sách sự kiện dành cho nhân viên soát vé chưa có trong repo.
`UnconfiguredEventRepository` hiện thông báo chưa kết nối dịch vụ trong chế độ
thật; cần nối repository này với contract được chốt khi backend có API.
Không tự dùng danh sách sự kiện công khai làm danh sách được cấp quyền.

Phiên được lưu bằng Keychain/Keystore, kiểm tra hết hạn và kiểm tra lại với
Identity khi mở app, trở lại foreground hoặc sau một phút. Lỗi mạng không
xóa phiên còn hạn. Khi hết hạn hoặc máy chủ báo thu hồi, app xóa phiên và
metadata của tài khoản rồi trở về Đăng nhập kèm lý do.

## Phạm vi hiện tại

- Theme token, font đóng gói, ARB vi/en và hướng dọc.
- Đăng nhập, khôi phục phiên, lỗi xác thực/khóa tài khoản/mất mạng.
- Danh sách được lọc theo quyền, trạng thái suất và thời gian đóng soát;
  nhóm hôm nay được ưu tiên. Ngoại tuyến chỉ lấy suất có dấu đã tải dữ liệu vé.
- Luồng điều hướng tới Chọn suất, Soát vé, Tìm vé thủ công, Đồng bộ, Tài khoản.

Các màn task 4–10 mới có khung điều hướng, chưa có tải vé, camera, xác thực QR,
đồng bộ hay đăng xuất. `EventCache.recordDownloadedSession` là điểm nối cho
repository tải vé sau này và chỉ được gọi sau khi tải xong toàn bộ dữ liệu.
Danh sách sự kiện được lưu không tự tạo dấu đã tải vé.
SQLite hiện chỉ chứa metadata sự kiện, tách theo tài khoản và chế độ chạy;
kho vé mã hóa thuộc task 7, chưa triển khai ở đây.

## Kiểm tra và build

```powershell
dart format --output=none --set-exit-if-changed .
flutter analyze
flutter build apk --debug
```

APK debug: `build/app/outputs/flutter-apk/app-debug.apk`.
Kiểm tra giao diện trên thiết bị Android ở chiều rộng 320, 360, 412dp,
cỡ chữ 1,0 / 1,3 / 2,0, bàn phím mở và các scenario phía trên.
Chưa có bộ kiểm thử tự động cho các tính năng này; testcase thuộc phase riêng
theo chuẩn phát triển của repo.

Chưa cấu hình phát hành lên store. Cấu hình ký Android hiện là cấu hình debug
của scaffold; build iOS và ký/phát hành cần thực hiện trên macOS theo quy trình
triển khai của nhóm. Không đưa keystore, token hoặc thông tin ký thật vào repo.
