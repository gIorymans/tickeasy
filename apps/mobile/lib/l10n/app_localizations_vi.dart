// ignore: unused_import
import 'package:intl/intl.dart' as intl;

import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for Vietnamese (`vi`).
class AppLocalizationsVi extends AppLocalizations {
  AppLocalizationsVi([String locale = 'vi']) : super(locale);

  @override
  String get appName => 'Tickeasy';

  @override
  String get loginTitle => 'Đăng nhập';

  @override
  String get loginDescription =>
      'Dùng tài khoản được ban tổ chức cấp quyền soát vé.';

  @override
  String get email => 'Email';

  @override
  String get password => 'Mật khẩu';

  @override
  String get showPassword => 'Hiện mật khẩu';

  @override
  String get hidePassword => 'Ẩn mật khẩu';

  @override
  String get emailRequired => 'Nhập email của bạn.';

  @override
  String get emailInvalid => 'Nhập địa chỉ email hợp lệ.';

  @override
  String get passwordRequired => 'Nhập mật khẩu của bạn.';

  @override
  String get loggingIn => 'Đang đăng nhập...';

  @override
  String get invalidCredentials =>
      'Email hoặc mật khẩu không đúng. Kiểm tra lại thông tin.';

  @override
  String get accountLocked =>
      'Tài khoản đã bị khóa. Liên hệ ban tổ chức để được hỗ trợ.';

  @override
  String get networkError =>
      'Không có kết nối mạng. Kiểm tra kết nối rồi thử lại.';

  @override
  String get sessionExpired =>
      'Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục.';

  @override
  String get sessionRevoked =>
      'Phiên đăng nhập đã bị thu hồi. Đăng nhập lại để tiếp tục.';

  @override
  String get storageError =>
      'Không thể mở bộ nhớ an toàn trên máy. Đóng rồi mở lại ứng dụng.';

  @override
  String get serviceUnavailable =>
      'Chưa thể kết nối dịch vụ. Thử lại sau ít phút.';

  @override
  String get responseError => 'Không thể đọc dữ liệu từ dịch vụ. Thử tải lại.';

  @override
  String get configurationError =>
      'Dịch vụ soát vé chưa được kết nối. Liên hệ người phụ trách ứng dụng.';

  @override
  String get loadingSession => 'Đang mở phiên đăng nhập...';

  @override
  String get eventTitle => 'Chọn sự kiện';

  @override
  String get eventDescription => 'Sự kiện bạn được phép soát vé';

  @override
  String get today => 'Hôm nay';

  @override
  String get emptyEvents =>
      'Bạn chưa được gán sự kiện nào để soát vé. Liên hệ ban tổ chức.';

  @override
  String get emptyOfflineEvents =>
      'Chưa có dữ liệu vé trên máy. Kết nối mạng để tải dữ liệu trước khi soát vé.';

  @override
  String get offlineNotice =>
      'Đang ngoại tuyến. Chỉ hiển thị sự kiện đã có dữ liệu vé trên máy.';

  @override
  String get retry => 'Thử lại';

  @override
  String get refreshEvents => 'Tải lại danh sách sự kiện';

  @override
  String get loadingEvents => 'Đang tải sự kiện...';

  @override
  String sessionsCount(int count) {
    return '$count suất';
  }

  @override
  String todaySessionsCount(int count) {
    return '$count suất hôm nay';
  }

  @override
  String monthNumber(int month) {
    return 'Th$month';
  }

  @override
  String get back => 'Quay lại';

  @override
  String get sessionTitle => 'Chọn suất';

  @override
  String get scanTitle => 'Soát vé';

  @override
  String get manualTitle => 'Tìm vé thủ công';

  @override
  String get syncTitle => 'Đồng bộ';

  @override
  String get accountTitle => 'Tài khoản';

  @override
  String get routePending => 'Chức năng này chưa sẵn sàng.';

  @override
  String get language => 'Ngôn ngữ';

  @override
  String get vietnamese => 'Tiếng Việt';

  @override
  String get english => 'Tiếng Anh';

  @override
  String get checkinAccessDenied =>
      'Bạn không còn quyền soát vé sự kiện này. Dữ liệu vé trên máy đã được xóa.';

  @override
  String get backToEvents => 'Về danh sách sự kiện';

  @override
  String get chooseSession => 'Chọn suất diễn';

  @override
  String checkinWindow(String opens, String closes) {
    return 'Soát vé $opens đến $closes';
  }

  @override
  String get dataNotDownloaded => 'Chưa tải';

  @override
  String dataDownloaded(String count, String time) {
    return 'Đã tải $count vé lúc $time';
  }

  @override
  String dataPartial(String done, String total) {
    return 'Đã tải $done / $total vé, chưa xong';
  }

  @override
  String downloadProgress(String done, String total) {
    return 'Đã tải $done / $total vé';
  }

  @override
  String downloadingProgress(String done, String total) {
    return 'Đang tải $done / $total vé...';
  }

  @override
  String get downloadTickets => 'Tải dữ liệu vé';

  @override
  String get resumeDownload => 'Tải tiếp';

  @override
  String get startScanning => 'Bắt đầu soát vé';

  @override
  String get needDownloadFirst => 'Cần tải dữ liệu vé trước khi soát';

  @override
  String get selectSessionFirst => 'Chọn một suất diễn để tiếp tục';

  @override
  String get downloadInterrupted =>
      'Mất kết nối khi đang tải. Phần đã tải vẫn được giữ, bấm Tải tiếp khi có mạng.';

  @override
  String get emptySessions => 'Sự kiện này không còn suất nào đang mở soát vé.';

  @override
  String get loadingSessionData => 'Đang đọc dữ liệu trên máy...';

  @override
  String get offlineVerdictNote => 'Kiểm tra trên máy · chưa đồng bộ';

  @override
  String get lookupPhoneLabel => 'Số điện thoại người mua';

  @override
  String get lookupSearch => 'Tìm vé';

  @override
  String get lookupOnlineLabel => 'Tên người mua hoặc mã đơn';

  @override
  String get lookupOnlineHidden =>
      'Đang mất mạng: chỉ tìm được theo số điện thoại.';

  @override
  String lookupNotFound(String query, String time) {
    return 'Không có vé hợp lệ của $query ở suất $time.';
  }

  @override
  String get lookupCheckAgain => 'Kiểm tra lại số điện thoại hoặc từ khóa.';

  @override
  String get lookupVerifyHint => 'Đối chiếu tên với giấy tờ của khách nếu cần.';

  @override
  String lookupCheckIn(int count) {
    return 'Check-in $count vé';
  }

  @override
  String lookupAccepted(int count) {
    return 'Hợp lệ · $count vé';
  }

  @override
  String lookupRefused(int count) {
    return '$count vé không check-in được: vé đã vào, sai suất hoặc ngoài giờ soát vé.';
  }

  @override
  String get lookupNoSeat => 'Không số ghế';

  @override
  String get lookupStatusValid => 'Hợp lệ';

  @override
  String get scanNetworkOnline => 'Online';

  @override
  String scanNetworkOffline(int count) {
    return 'Offline · $count chờ đồng bộ';
  }

  @override
  String scanCounterTotal(String total) {
    return '/ $total đã vào';
  }

  @override
  String scanFrameHint(String color) {
    return 'Khung QR lúc này: $color';
  }

  @override
  String get scanColorBlack => 'Đen';

  @override
  String get scanColorBlue => 'Xanh dương';

  @override
  String get scanColorGreen => 'Xanh lá';

  @override
  String get scanColorPurple => 'Tím';

  @override
  String get scanCameraDenied =>
      'Cần quyền camera để quét vé. Bật quyền camera trong Cài đặt của máy, hoặc dùng Tìm vé thủ công.';

  @override
  String get scanCameraError =>
      'Không mở được camera. Dùng Tìm vé thủ công hoặc mở lại màn hình soát vé.';

  @override
  String scanWindowNotOpen(String time, int minutes) {
    return 'Chưa mở soát vé. Mở lúc $time, còn $minutes phút.';
  }

  @override
  String scanWindowClosed(String time) {
    return 'Đã đóng soát vé lúc $time.';
  }

  @override
  String scanSyncEntry(int count) {
    return 'Đồng bộ · $count chờ';
  }

  @override
  String scanStopTitle(String time) {
    return 'Dừng soát suất $time?';
  }

  @override
  String get scanStopConfirm => 'Dừng soát vé';

  @override
  String get scanKeepScanning => 'Tiếp tục soát vé';

  @override
  String get scanVerdictAccepted => 'Hợp lệ';

  @override
  String get scanVerdictAlreadyUsed => 'Vé đã sử dụng';

  @override
  String get scanVerdictInvalid => 'Vé không hợp lệ';

  @override
  String get scanVerdictWrongSession => 'Sai suất diễn';

  @override
  String get scanVerdictWrongEvent => 'Sai sự kiện';

  @override
  String scanFirstEntry(String time, int minutes) {
    return 'Đã vào lúc $time · $minutes phút trước';
  }

  @override
  String get scanInvalidDetail =>
      'Mã không đọc được, đã hết hạn hoặc vé đã hủy. Mời khách mở lại vé trong ứng dụng.';

  @override
  String get scanWrongSessionDetail =>
      'Vé thuộc suất diễn khác của sự kiện này';

  @override
  String get scanWrongEventDetail => 'Vé không thuộc sự kiện đang soát';

  @override
  String get scanNext => 'Quét vé tiếp';

  @override
  String get scanChecking => 'Đang kiểm tra...';

  @override
  String syncPending(int count) {
    return '$count lượt chờ đồng bộ';
  }

  @override
  String syncInProgress(int done, int total) {
    return 'Đang đồng bộ $done / $total';
  }

  @override
  String syncLastAt(String time) {
    return 'Đồng bộ gần nhất lúc $time';
  }

  @override
  String get syncNever => 'Chưa đồng bộ lần nào';

  @override
  String get syncNowAction => 'Đồng bộ ngay';

  @override
  String get syncAllDone => 'Không còn lượt chờ đồng bộ.';

  @override
  String get syncRejectedTitle => 'Bị bác bỏ khi đồng bộ';

  @override
  String get syncRejectedEmpty => 'Chưa có lượt quét nào bị bác bỏ.';

  @override
  String get syncRejectedHint =>
      'Không cần làm gì thêm. Danh sách này để báo cáo với ban tổ chức khi cần.';

  @override
  String syncScannedAt(String time) {
    return 'Quét trên máy lúc $time';
  }

  @override
  String syncServerUsedAt(String time) {
    return 'Vé đã vào trước đó lúc $time trên máy khác';
  }

  @override
  String get syncServerAlreadyUsed => 'Vé đã sử dụng';

  @override
  String get syncServerInvalid => 'Vé không hợp lệ';

  @override
  String get syncServerWrongSession => 'Sai suất diễn';

  @override
  String get syncServerWrongEvent => 'Sai sự kiện';

  @override
  String get syncServerAccepted => 'Hợp lệ';

  @override
  String get syncRejectedTag => 'Bị bác bỏ';

  @override
  String get syncRevoking =>
      'Đang gửi các lượt quét còn lại trước khi đóng phiên soát vé...';

  @override
  String get accountFullName => 'Họ tên';

  @override
  String get accountOrganization => 'Tổ chức';

  @override
  String get accountNameMissing => 'Chưa có họ tên';

  @override
  String get loadingAccount => 'Đang tải thông tin tài khoản...';

  @override
  String get logout => 'Đăng xuất';

  @override
  String get loggingOut => 'Đang đăng xuất...';

  @override
  String get logoutHint => 'Đăng xuất sẽ xóa dữ liệu vé trên máy này.';

  @override
  String logoutBlocked(int count) {
    return 'Còn $count lượt chưa đồng bộ. Đồng bộ xong mới đăng xuất được, vì đăng xuất sẽ xóa dữ liệu trên máy.';
  }
}
