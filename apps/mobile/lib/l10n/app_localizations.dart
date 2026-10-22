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
