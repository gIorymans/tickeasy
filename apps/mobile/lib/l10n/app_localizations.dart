import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/intl.dart' as intl;

import 'app_localizations_en.dart';
import 'app_localizations_vi.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of AppLocalizations
/// returned by `AppLocalizations.of(context)`.
///
/// Applications need to include `AppLocalizations.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'l10n/app_localizations.dart';
///
/// return MaterialApp(
///   localizationsDelegates: AppLocalizations.localizationsDelegates,
///   supportedLocales: AppLocalizations.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the AppLocalizations.supportedLocales
/// property.
abstract class AppLocalizations {
  AppLocalizations(String locale)
    : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static AppLocalizations of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations)!;
  }

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegate, GlobalCupertinoLocalizations.delegate,
  /// and GlobalWidgetsLocalizations.delegate.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
        delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
      ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[
    Locale('en'),
    Locale('vi'),
  ];

  /// No description provided for @appName.
  ///
  /// In vi, this message translates to:
  /// **'Tickeasy'**
  String get appName;

  /// No description provided for @loginTitle.
  ///
  /// In vi, this message translates to:
  /// **'Đăng nhập'**
  String get loginTitle;

  /// No description provided for @loginDescription.
  ///
  /// In vi, this message translates to:
  /// **'Dùng tài khoản được ban tổ chức cấp quyền soát vé.'**
  String get loginDescription;

  /// No description provided for @email.
  ///
  /// In vi, this message translates to:
  /// **'Email'**
  String get email;

  /// No description provided for @password.
  ///
  /// In vi, this message translates to:
  /// **'Mật khẩu'**
  String get password;

  /// No description provided for @showPassword.
  ///
  /// In vi, this message translates to:
  /// **'Hiện mật khẩu'**
  String get showPassword;

  /// No description provided for @hidePassword.
  ///
  /// In vi, this message translates to:
  /// **'Ẩn mật khẩu'**
  String get hidePassword;

  /// No description provided for @emailRequired.
  ///
  /// In vi, this message translates to:
  /// **'Nhập email của bạn.'**
  String get emailRequired;

  /// No description provided for @emailInvalid.
  ///
  /// In vi, this message translates to:
  /// **'Nhập địa chỉ email hợp lệ.'**
  String get emailInvalid;

  /// No description provided for @passwordRequired.
  ///
  /// In vi, this message translates to:
  /// **'Nhập mật khẩu của bạn.'**
  String get passwordRequired;

  /// No description provided for @loggingIn.
  ///
  /// In vi, this message translates to:
  /// **'Đang đăng nhập...'**
  String get loggingIn;

  /// No description provided for @invalidCredentials.
  ///
  /// In vi, this message translates to:
  /// **'Email hoặc mật khẩu không đúng. Kiểm tra lại thông tin.'**
  String get invalidCredentials;

  /// No description provided for @accountLocked.
  ///
  /// In vi, this message translates to:
  /// **'Tài khoản đã bị khóa. Liên hệ ban tổ chức để được hỗ trợ.'**
  String get accountLocked;

  /// No description provided for @networkError.
  ///
  /// In vi, this message translates to:
  /// **'Không có kết nối mạng. Kiểm tra kết nối rồi thử lại.'**
  String get networkError;

  /// No description provided for @sessionExpired.
  ///
  /// In vi, this message translates to:
  /// **'Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục.'**
  String get sessionExpired;

  /// No description provided for @sessionRevoked.
  ///
  /// In vi, this message translates to:
  /// **'Phiên đăng nhập đã bị thu hồi. Đăng nhập lại để tiếp tục.'**
  String get sessionRevoked;

  /// No description provided for @storageError.
  ///
  /// In vi, this message translates to:
  /// **'Không thể mở bộ nhớ an toàn trên máy. Đóng rồi mở lại ứng dụng.'**
  String get storageError;

  /// No description provided for @serviceUnavailable.
  ///
  /// In vi, this message translates to:
  /// **'Chưa thể kết nối dịch vụ. Thử lại sau ít phút.'**
  String get serviceUnavailable;

  /// No description provided for @responseError.
  ///
  /// In vi, this message translates to:
  /// **'Không thể đọc dữ liệu từ dịch vụ. Thử tải lại.'**
  String get responseError;

  /// No description provided for @configurationError.
  ///
  /// In vi, this message translates to:
  /// **'Dịch vụ soát vé chưa được kết nối. Liên hệ người phụ trách ứng dụng.'**
  String get configurationError;

  /// No description provided for @loadingSession.
  ///
  /// In vi, this message translates to:
  /// **'Đang mở phiên đăng nhập...'**
  String get loadingSession;

  /// No description provided for @eventTitle.
  ///
  /// In vi, this message translates to:
  /// **'Chọn sự kiện'**
  String get eventTitle;

  /// No description provided for @eventDescription.
  ///
  /// In vi, this message translates to:
  /// **'Sự kiện bạn được phép soát vé'**
  String get eventDescription;

  /// No description provided for @today.
  ///
  /// In vi, this message translates to:
  /// **'Hôm nay'**
  String get today;

  /// No description provided for @emptyEvents.
  ///
  /// In vi, this message translates to:
  /// **'Bạn chưa được gán sự kiện nào để soát vé. Liên hệ ban tổ chức.'**
  String get emptyEvents;

  /// No description provided for @emptyOfflineEvents.
  ///
  /// In vi, this message translates to:
  /// **'Chưa có dữ liệu vé trên máy. Kết nối mạng để tải dữ liệu trước khi soát vé.'**
  String get emptyOfflineEvents;

  /// No description provided for @offlineNotice.
  ///
  /// In vi, this message translates to:
  /// **'Đang ngoại tuyến. Chỉ hiển thị sự kiện đã có dữ liệu vé trên máy.'**
  String get offlineNotice;

  /// No description provided for @retry.
  ///
  /// In vi, this message translates to:
  /// **'Thử lại'**
  String get retry;

  /// No description provided for @refreshEvents.
  ///
  /// In vi, this message translates to:
  /// **'Tải lại danh sách sự kiện'**
  String get refreshEvents;

  /// No description provided for @loadingEvents.
  ///
  /// In vi, this message translates to:
  /// **'Đang tải sự kiện...'**
  String get loadingEvents;

  /// No description provided for @sessionsCount.
  ///
  /// In vi, this message translates to:
  /// **'{count} suất'**
  String sessionsCount(int count);

  /// No description provided for @todaySessionsCount.
  ///
  /// In vi, this message translates to:
  /// **'{count} suất hôm nay'**
  String todaySessionsCount(int count);

  /// No description provided for @monthNumber.
  ///
  /// In vi, this message translates to:
  /// **'Th{month}'**
  String monthNumber(int month);

  /// No description provided for @back.
  ///
  /// In vi, this message translates to:
  /// **'Quay lại'**
  String get back;

  /// No description provided for @sessionTitle.
  ///
  /// In vi, this message translates to:
  /// **'Chọn suất'**
  String get sessionTitle;

  /// No description provided for @scanTitle.
  ///
  /// In vi, this message translates to:
  /// **'Soát vé'**
  String get scanTitle;

  /// No description provided for @manualTitle.
  ///
  /// In vi, this message translates to:
  /// **'Tìm vé thủ công'**
  String get manualTitle;

  /// No description provided for @syncTitle.
  ///
  /// In vi, this message translates to:
  /// **'Đồng bộ'**
  String get syncTitle;

  /// No description provided for @accountTitle.
  ///
  /// In vi, this message translates to:
  /// **'Tài khoản'**
  String get accountTitle;

  /// No description provided for @routePending.
  ///
  /// In vi, this message translates to:
  /// **'Chức năng này chưa sẵn sàng.'**
  String get routePending;

  /// No description provided for @language.
  ///
  /// In vi, this message translates to:
  /// **'Ngôn ngữ'**
  String get language;

  /// No description provided for @vietnamese.
  ///
  /// In vi, this message translates to:
  /// **'Tiếng Việt'**
  String get vietnamese;

  /// No description provided for @english.
  ///
  /// In vi, this message translates to:
  /// **'Tiếng Anh'**
  String get english;

  /// No description provided for @checkinAccessDenied.
  ///
  /// In vi, this message translates to:
  /// **'Bạn không còn quyền soát vé sự kiện này. Dữ liệu vé trên máy đã được xóa.'**
  String get checkinAccessDenied;

  /// No description provided for @backToEvents.
  ///
  /// In vi, this message translates to:
  /// **'Về danh sách sự kiện'**
  String get backToEvents;

  /// No description provided for @chooseSession.
  ///
  /// In vi, this message translates to:
  /// **'Chọn suất diễn'**
  String get chooseSession;

  /// No description provided for @checkinWindow.
  ///
  /// In vi, this message translates to:
  /// **'Soát vé {opens} đến {closes}'**
  String checkinWindow(String opens, String closes);

  /// No description provided for @dataNotDownloaded.
  ///
  /// In vi, this message translates to:
  /// **'Chưa tải'**
  String get dataNotDownloaded;

  /// No description provided for @dataDownloaded.
  ///
  /// In vi, this message translates to:
  /// **'Đã tải {count} vé lúc {time}'**
  String dataDownloaded(String count, String time);

  /// No description provided for @dataPartial.
  ///
  /// In vi, this message translates to:
  /// **'Đã tải {done} / {total} vé, chưa xong'**
  String dataPartial(String done, String total);

  /// No description provided for @downloadProgress.
  ///
  /// In vi, this message translates to:
  /// **'Đã tải {done} / {total} vé'**
  String downloadProgress(String done, String total);

  /// No description provided for @downloadingProgress.
  ///
  /// In vi, this message translates to:
  /// **'Đang tải {done} / {total} vé...'**
  String downloadingProgress(String done, String total);

  /// No description provided for @downloadTickets.
  ///
  /// In vi, this message translates to:
  /// **'Tải dữ liệu vé'**
  String get downloadTickets;

  /// No description provided for @resumeDownload.
  ///
  /// In vi, this message translates to:
  /// **'Tải tiếp'**
  String get resumeDownload;

  /// No description provided for @startScanning.
  ///
  /// In vi, this message translates to:
  /// **'Bắt đầu soát vé'**
  String get startScanning;

  /// No description provided for @needDownloadFirst.
  ///
  /// In vi, this message translates to:
  /// **'Cần tải dữ liệu vé trước khi soát'**
  String get needDownloadFirst;

  /// No description provided for @selectSessionFirst.
  ///
  /// In vi, this message translates to:
  /// **'Chọn một suất diễn để tiếp tục'**
  String get selectSessionFirst;

  /// No description provided for @downloadInterrupted.
  ///
  /// In vi, this message translates to:
  /// **'Mất kết nối khi đang tải. Phần đã tải vẫn được giữ, bấm Tải tiếp khi có mạng.'**
  String get downloadInterrupted;

  /// No description provided for @emptySessions.
  ///
  /// In vi, this message translates to:
  /// **'Sự kiện này không còn suất nào đang mở soát vé.'**
  String get emptySessions;

  /// No description provided for @loadingSessionData.
  ///
  /// In vi, this message translates to:
  /// **'Đang đọc dữ liệu trên máy...'**
  String get loadingSessionData;

  /// No description provided for @offlineVerdictNote.
  ///
  /// In vi, this message translates to:
  /// **'Kiểm tra trên máy · chưa đồng bộ'**
  String get offlineVerdictNote;

  /// No description provided for @lookupPhoneLabel.
  ///
  /// In vi, this message translates to:
  /// **'Số điện thoại người mua'**
  String get lookupPhoneLabel;

  /// No description provided for @lookupSearch.
  ///
  /// In vi, this message translates to:
  /// **'Tìm vé'**
  String get lookupSearch;

  /// No description provided for @lookupOnlineLabel.
  ///
  /// In vi, this message translates to:
  /// **'Tên người mua hoặc mã đơn'**
  String get lookupOnlineLabel;

  /// No description provided for @lookupOnlineHidden.
  ///
  /// In vi, this message translates to:
  /// **'Đang mất mạng: chỉ tìm được theo số điện thoại.'**
  String get lookupOnlineHidden;

  /// No description provided for @lookupNotFound.
  ///
  /// In vi, this message translates to:
  /// **'Không có vé hợp lệ của {query} ở suất {time}.'**
  String lookupNotFound(String query, String time);

  /// No description provided for @lookupCheckAgain.
  ///
  /// In vi, this message translates to:
  /// **'Kiểm tra lại số điện thoại hoặc từ khóa.'**
  String get lookupCheckAgain;

  /// No description provided for @lookupVerifyHint.
  ///
  /// In vi, this message translates to:
  /// **'Đối chiếu tên với giấy tờ của khách nếu cần.'**
  String get lookupVerifyHint;

  /// No description provided for @lookupCheckIn.
  ///
  /// In vi, this message translates to:
  /// **'Check-in {count} vé'**
  String lookupCheckIn(int count);

  /// No description provided for @lookupAccepted.
  ///
  /// In vi, this message translates to:
  /// **'Hợp lệ · {count} vé'**
  String lookupAccepted(int count);

  /// No description provided for @lookupRefused.
  ///
  /// In vi, this message translates to:
  /// **'{count} vé không check-in được: vé đã vào, sai suất hoặc ngoài giờ soát vé.'**
  String lookupRefused(int count);

  /// No description provided for @lookupNoSeat.
  ///
  /// In vi, this message translates to:
  /// **'Không số ghế'**
  String get lookupNoSeat;

  /// No description provided for @lookupStatusValid.
  ///
  /// In vi, this message translates to:
  /// **'Hợp lệ'**
  String get lookupStatusValid;

  /// No description provided for @scanNetworkOnline.
  ///
  /// In vi, this message translates to:
  /// **'Online'**
  String get scanNetworkOnline;

  /// No description provided for @scanNetworkOffline.
  ///
  /// In vi, this message translates to:
  /// **'Offline · {count} chờ đồng bộ'**
  String scanNetworkOffline(int count);

  /// No description provided for @scanCounterTotal.
  ///
  /// In vi, this message translates to:
  /// **'/ {total} đã vào'**
  String scanCounterTotal(String total);

  /// No description provided for @scanFrameHint.
  ///
  /// In vi, this message translates to:
  /// **'Khung QR lúc này: {color}'**
  String scanFrameHint(String color);

  /// No description provided for @scanColorBlack.
  ///
  /// In vi, this message translates to:
  /// **'Đen'**
  String get scanColorBlack;

  /// No description provided for @scanColorBlue.
  ///
  /// In vi, this message translates to:
  /// **'Xanh dương'**
  String get scanColorBlue;

  /// No description provided for @scanColorGreen.
  ///
  /// In vi, this message translates to:
  /// **'Xanh lá'**
  String get scanColorGreen;

  /// No description provided for @scanColorPurple.
  ///
  /// In vi, this message translates to:
  /// **'Tím'**
  String get scanColorPurple;

  /// No description provided for @scanCameraDenied.
  ///
  /// In vi, this message translates to:
  /// **'Cần quyền camera để quét vé. Bật quyền camera trong Cài đặt của máy, hoặc dùng Tìm vé thủ công.'**
  String get scanCameraDenied;

  /// No description provided for @scanCameraError.
  ///
  /// In vi, this message translates to:
  /// **'Không mở được camera. Dùng Tìm vé thủ công hoặc mở lại màn hình soát vé.'**
  String get scanCameraError;

  /// No description provided for @scanWindowNotOpen.
  ///
  /// In vi, this message translates to:
  /// **'Chưa mở soát vé. Mở lúc {time}, còn {minutes} phút.'**
  String scanWindowNotOpen(String time, int minutes);

  /// No description provided for @scanWindowClosed.
  ///
  /// In vi, this message translates to:
  /// **'Đã đóng soát vé lúc {time}.'**
  String scanWindowClosed(String time);

  /// No description provided for @scanSyncEntry.
  ///
  /// In vi, this message translates to:
  /// **'Đồng bộ · {count} chờ'**
  String scanSyncEntry(int count);

  /// No description provided for @scanStopTitle.
  ///
  /// In vi, this message translates to:
  /// **'Dừng soát suất {time}?'**
  String scanStopTitle(String time);

  /// No description provided for @scanStopConfirm.
  ///
  /// In vi, this message translates to:
  /// **'Dừng soát vé'**
  String get scanStopConfirm;

  /// No description provided for @scanKeepScanning.
  ///
  /// In vi, this message translates to:
  /// **'Tiếp tục soát vé'**
  String get scanKeepScanning;

  /// No description provided for @scanVerdictAccepted.
  ///
  /// In vi, this message translates to:
  /// **'Hợp lệ'**
  String get scanVerdictAccepted;

  /// No description provided for @scanVerdictAlreadyUsed.
  ///
  /// In vi, this message translates to:
  /// **'Vé đã sử dụng'**
  String get scanVerdictAlreadyUsed;

  /// No description provided for @scanVerdictInvalid.
  ///
  /// In vi, this message translates to:
  /// **'Vé không hợp lệ'**
  String get scanVerdictInvalid;

  /// No description provided for @scanVerdictWrongSession.
  ///
  /// In vi, this message translates to:
  /// **'Sai suất diễn'**
  String get scanVerdictWrongSession;

  /// No description provided for @scanVerdictWrongEvent.
  ///
  /// In vi, this message translates to:
  /// **'Sai sự kiện'**
  String get scanVerdictWrongEvent;

  /// No description provided for @scanFirstEntry.
  ///
  /// In vi, this message translates to:
  /// **'Đã vào lúc {time} · {minutes} phút trước'**
  String scanFirstEntry(String time, int minutes);

  /// No description provided for @scanInvalidDetail.
  ///
  /// In vi, this message translates to:
  /// **'Mã không đọc được, đã hết hạn hoặc vé đã hủy. Mời khách mở lại vé trong ứng dụng.'**
  String get scanInvalidDetail;

  /// No description provided for @scanWrongSessionDetail.
  ///
  /// In vi, this message translates to:
  /// **'Vé thuộc suất diễn khác của sự kiện này'**
  String get scanWrongSessionDetail;

  /// No description provided for @scanWrongEventDetail.
  ///
  /// In vi, this message translates to:
  /// **'Vé không thuộc sự kiện đang soát'**
  String get scanWrongEventDetail;

  /// No description provided for @scanNext.
  ///
  /// In vi, this message translates to:
  /// **'Quét vé tiếp'**
  String get scanNext;

  /// No description provided for @scanChecking.
  ///
  /// In vi, this message translates to:
  /// **'Đang kiểm tra...'**
  String get scanChecking;

  /// No description provided for @syncPending.
  ///
  /// In vi, this message translates to:
  /// **'{count} lượt chờ đồng bộ'**
  String syncPending(int count);

  /// No description provided for @syncInProgress.
  ///
  /// In vi, this message translates to:
  /// **'Đang đồng bộ {done} / {total}'**
  String syncInProgress(int done, int total);

  /// No description provided for @syncLastAt.
  ///
  /// In vi, this message translates to:
  /// **'Đồng bộ gần nhất lúc {time}'**
  String syncLastAt(String time);

  /// No description provided for @syncNever.
  ///
  /// In vi, this message translates to:
  /// **'Chưa đồng bộ lần nào'**
  String get syncNever;

  /// No description provided for @syncNowAction.
  ///
  /// In vi, this message translates to:
  /// **'Đồng bộ ngay'**
  String get syncNowAction;

  /// No description provided for @syncAllDone.
  ///
  /// In vi, this message translates to:
  /// **'Không còn lượt chờ đồng bộ.'**
  String get syncAllDone;

  /// No description provided for @syncRejectedTitle.
  ///
  /// In vi, this message translates to:
  /// **'Bị bác bỏ khi đồng bộ'**
  String get syncRejectedTitle;

  /// No description provided for @syncRejectedEmpty.
  ///
  /// In vi, this message translates to:
  /// **'Chưa có lượt quét nào bị bác bỏ.'**
  String get syncRejectedEmpty;

  /// No description provided for @syncRejectedHint.
  ///
  /// In vi, this message translates to:
  /// **'Không cần làm gì thêm. Danh sách này để báo cáo với ban tổ chức khi cần.'**
  String get syncRejectedHint;

  /// No description provided for @syncScannedAt.
  ///
  /// In vi, this message translates to:
  /// **'Quét trên máy lúc {time}'**
  String syncScannedAt(String time);

  /// No description provided for @syncServerUsedAt.
  ///
  /// In vi, this message translates to:
  /// **'Vé đã vào trước đó lúc {time} trên máy khác'**
  String syncServerUsedAt(String time);

  /// No description provided for @syncServerAlreadyUsed.
  ///
  /// In vi, this message translates to:
  /// **'Vé đã sử dụng'**
  String get syncServerAlreadyUsed;

  /// No description provided for @syncServerInvalid.
  ///
  /// In vi, this message translates to:
  /// **'Vé không hợp lệ'**
  String get syncServerInvalid;

  /// No description provided for @syncServerWrongSession.
  ///
  /// In vi, this message translates to:
  /// **'Sai suất diễn'**
  String get syncServerWrongSession;

  /// No description provided for @syncServerWrongEvent.
  ///
  /// In vi, this message translates to:
  /// **'Sai sự kiện'**
  String get syncServerWrongEvent;

  /// No description provided for @syncServerAccepted.
  ///
  /// In vi, this message translates to:
  /// **'Hợp lệ'**
  String get syncServerAccepted;

  /// No description provided for @syncRejectedTag.
  ///
  /// In vi, this message translates to:
  /// **'Bị bác bỏ'**
  String get syncRejectedTag;

  /// No description provided for @syncRevoking.
  ///
  /// In vi, this message translates to:
  /// **'Đang gửi các lượt quét còn lại trước khi đóng phiên soát vé...'**
  String get syncRevoking;

  /// No description provided for @accountFullName.
  ///
  /// In vi, this message translates to:
  /// **'Họ tên'**
  String get accountFullName;

  /// No description provided for @accountOrganization.
  ///
  /// In vi, this message translates to:
  /// **'Tổ chức'**
  String get accountOrganization;

  /// No description provided for @accountNameMissing.
  ///
  /// In vi, this message translates to:
  /// **'Chưa có họ tên'**
  String get accountNameMissing;

  /// No description provided for @loadingAccount.
  ///
  /// In vi, this message translates to:
  /// **'Đang tải thông tin tài khoản...'**
  String get loadingAccount;

  /// No description provided for @logout.
  ///
  /// In vi, this message translates to:
  /// **'Đăng xuất'**
  String get logout;

  /// No description provided for @loggingOut.
  ///
  /// In vi, this message translates to:
  /// **'Đang đăng xuất...'**
  String get loggingOut;

  /// No description provided for @logoutHint.
  ///
  /// In vi, this message translates to:
  /// **'Đăng xuất sẽ xóa dữ liệu vé trên máy này.'**
  String get logoutHint;

  /// No description provided for @logoutBlocked.
  ///
  /// In vi, this message translates to:
  /// **'Còn {count} lượt chưa đồng bộ. Đồng bộ xong mới đăng xuất được, vì đăng xuất sẽ xóa dữ liệu trên máy.'**
  String logoutBlocked(int count);
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(lookupAppLocalizations(locale));
  }

  @override
  bool isSupported(Locale locale) =>
      <String>['en', 'vi'].contains(locale.languageCode);

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}

AppLocalizations lookupAppLocalizations(Locale locale) {
  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'en':
      return AppLocalizationsEn();
    case 'vi':
      return AppLocalizationsVi();
  }

  throw FlutterError(
    'AppLocalizations.delegate failed to load unsupported locale "$locale". This is likely '
    'an issue with the localizations generation tool. Please file an issue '
    'on GitHub with a reproducible sample app and the gen-l10n configuration '
    'that was used.',
  );
}
