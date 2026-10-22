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
}
