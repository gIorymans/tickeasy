// ignore: unused_import
import 'package:intl/intl.dart' as intl;

import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppLocalizationsEn extends AppLocalizations {
  AppLocalizationsEn([String locale = 'en']) : super(locale);

  @override
  String get appName => 'Tickeasy';

  @override
  String get loginTitle => 'Sign in';

  @override
  String get loginDescription =>
      'Use an account authorized by your event organizer.';

  @override
  String get email => 'Email';

  @override
  String get password => 'Password';

  @override
  String get showPassword => 'Show password';

  @override
  String get hidePassword => 'Hide password';

  @override
  String get emailRequired => 'Enter your email.';

  @override
  String get emailInvalid => 'Enter a valid email address.';

  @override
  String get passwordRequired => 'Enter your password.';

  @override
  String get loggingIn => 'Signing in...';

  @override
  String get invalidCredentials =>
      'Incorrect email or password. Check your details.';

  @override
  String get accountLocked =>
      'Your account is locked. Contact your organizer for help.';

  @override
  String get networkError =>
      'No network connection. Check your connection and try again.';

  @override
  String get sessionExpired =>
      'Your session has expired. Sign in again to continue.';

  @override
  String get sessionRevoked =>
      'Your session was revoked. Sign in again to continue.';

  @override
  String get storageError =>
      'Secure storage is unavailable. Close and reopen the app.';

  @override
  String get serviceUnavailable =>
      'The service is unavailable. Try again in a few minutes.';

  @override
  String get responseError =>
      'Unable to read the service response. Try loading again.';

  @override
  String get configurationError =>
      'The gate service is not connected yet. Contact the app administrator.';

  @override
  String get loadingSession => 'Opening your session...';

  @override
  String get eventTitle => 'Choose event';

  @override
  String get eventDescription => 'Events you are authorized to check in';

  @override
  String get today => 'Today';

  @override
  String get emptyEvents =>
      'You have not been assigned any events to check in. Contact your organizer.';

  @override
  String get emptyOfflineEvents =>
      'No ticket data is stored on this device. Connect to download data before checking in.';

  @override
  String get offlineNotice =>
      'You are offline. Only events with ticket data on this device are shown.';

  @override
  String get retry => 'Try again';

  @override
  String get refreshEvents => 'Reload events';

  @override
  String get loadingEvents => 'Loading events...';

  @override
  String sessionsCount(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count sessions',
      one: '1 session',
    );
    return '$_temp0';
  }

  @override
  String todaySessionsCount(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count sessions today',
      one: '1 session today',
    );
    return '$_temp0';
  }

  @override
  String monthNumber(int month) {
    return '$month';
  }

  @override
  String get back => 'Back';

  @override
  String get sessionTitle => 'Choose session';

  @override
  String get scanTitle => 'Check in';

  @override
  String get manualTitle => 'Find tickets manually';

  @override
  String get syncTitle => 'Sync';

  @override
  String get accountTitle => 'Account';

  @override
  String get routePending => 'This feature is not available yet.';

  @override
  String get language => 'Language';

  @override
  String get vietnamese => 'Vietnamese';

  @override
  String get english => 'English';
}
