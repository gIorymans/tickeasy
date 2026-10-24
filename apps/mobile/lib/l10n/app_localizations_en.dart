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

  @override
  String get checkinAccessDenied =>
      'You no longer have check-in access to this event. Ticket data on this device was deleted.';

  @override
  String get backToEvents => 'Back to events';

  @override
  String get chooseSession => 'Choose a session';

  @override
  String checkinWindow(String opens, String closes) {
    return 'Check-in $opens to $closes';
  }

  @override
  String get dataNotDownloaded => 'Not downloaded';

  @override
  String dataDownloaded(String count, String time) {
    return '$count tickets downloaded at $time';
  }

  @override
  String dataPartial(String done, String total) {
    return '$done / $total tickets downloaded, incomplete';
  }

  @override
  String downloadProgress(String done, String total) {
    return '$done / $total tickets downloaded';
  }

  @override
  String downloadingProgress(String done, String total) {
    return 'Downloading $done / $total tickets...';
  }

  @override
  String get downloadTickets => 'Download ticket data';

  @override
  String get resumeDownload => 'Resume download';

  @override
  String get startScanning => 'Start check-in';

  @override
  String get needDownloadFirst => 'Download ticket data before checking in';

  @override
  String get selectSessionFirst => 'Choose a session to continue';

  @override
  String get downloadInterrupted =>
      'Connection lost while downloading. Downloaded tickets are kept; tap Resume download when online.';

  @override
  String get emptySessions => 'This event has no session open for check-in.';

  @override
  String get loadingSessionData => 'Reading data on this device...';

  @override
  String get offlineVerdictNote => 'Checked on device · not synced';

  @override
  String get lookupPhoneLabel => 'Buyer phone number';

  @override
  String get lookupSearch => 'Find tickets';

  @override
  String get lookupOnlineLabel => 'Buyer name or order code';

  @override
  String get lookupOnlineHidden =>
      'Offline: you can only search by phone number.';

  @override
  String lookupNotFound(String query, String time) {
    return 'No valid tickets for $query in the $time session.';
  }

  @override
  String get lookupCheckAgain => 'Check the phone number or search term again.';

  @override
  String get lookupVerifyHint =>
      'Check the name against the guest\'s ID if needed.';

  @override
  String lookupCheckIn(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Check in $count tickets',
      one: 'Check in 1 ticket',
    );
    return '$_temp0';
  }

  @override
  String lookupAccepted(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Valid · $count tickets',
      one: 'Valid · 1 ticket',
    );
    return '$_temp0';
  }

  @override
  String lookupRefused(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count tickets could not be checked in',
      one: '1 ticket could not be checked in',
    );
    return '$_temp0: already entered, wrong session or outside check-in hours.';
  }

  @override
  String get lookupNoSeat => 'No seat number';

  @override
  String get lookupStatusValid => 'Valid';

  @override
  String get scanNetworkOnline => 'Online';

  @override
  String scanNetworkOffline(int count) {
    return 'Offline · $count pending sync';
  }

  @override
  String scanCounterTotal(String total) {
    return '/ $total checked in';
  }

  @override
  String scanFrameHint(String color) {
    return 'QR frame now: $color';
  }

  @override
  String get scanColorBlack => 'Black';

  @override
  String get scanColorBlue => 'Blue';

  @override
  String get scanColorGreen => 'Green';

  @override
  String get scanColorPurple => 'Purple';

  @override
  String get scanCameraDenied =>
      'Camera access is needed to scan tickets. Allow camera access in the device Settings, or use Manual lookup.';

  @override
  String get scanCameraError =>
      'The camera could not start. Use Manual lookup or reopen the scan screen.';

  @override
  String scanWindowNotOpen(String time, int minutes) {
    return 'Check-in is not open yet. Opens at $time, in $minutes min.';
  }

  @override
  String scanWindowClosed(String time) {
    return 'Check-in closed at $time.';
  }

  @override
  String scanSyncEntry(int count) {
    return 'Sync · $count pending';
  }

  @override
  String scanStopTitle(String time) {
    return 'Stop checking session $time?';
  }

  @override
  String get scanStopConfirm => 'Stop checking';

  @override
  String get scanKeepScanning => 'Keep checking';

  @override
  String get scanVerdictAccepted => 'Valid';

  @override
  String get scanVerdictAlreadyUsed => 'Already used';

  @override
  String get scanVerdictInvalid => 'Invalid ticket';

  @override
  String get scanVerdictWrongSession => 'Wrong session';

  @override
  String get scanVerdictWrongEvent => 'Wrong event';

  @override
  String scanFirstEntry(String time, int minutes) {
    return 'Entered at $time · $minutes min ago';
  }

  @override
  String get scanInvalidDetail =>
      'The code is unreadable, expired or the ticket was cancelled. Ask the guest to reopen the ticket in the app.';

  @override
  String get scanWrongSessionDetail =>
      'The ticket belongs to another session of this event';

  @override
  String get scanWrongEventDetail =>
      'The ticket is not for the event being checked';

  @override
  String get scanNext => 'Scan next ticket';

  @override
  String get scanChecking => 'Checking...';

  @override
  String syncPending(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count scans waiting to sync',
      one: '1 scan waiting to sync',
    );
    return '$_temp0';
  }

  @override
  String syncInProgress(int done, int total) {
    return 'Syncing $done / $total';
  }

  @override
  String syncLastAt(String time) {
    return 'Last synced at $time';
  }

  @override
  String get syncNever => 'Not synced yet';

  @override
  String get syncNowAction => 'Sync now';

  @override
  String get syncAllDone => 'No scans waiting to sync.';

  @override
  String get syncRejectedTitle => 'Rejected on sync';

  @override
  String get syncRejectedEmpty => 'No scans have been rejected.';

  @override
  String get syncRejectedHint =>
      'No action needed. Keep this list to report to the organizer if asked.';

  @override
  String syncScannedAt(String time) {
    return 'Scanned on this device at $time';
  }

  @override
  String syncServerUsedAt(String time) {
    return 'Already entered at $time on another device';
  }

  @override
  String get syncServerAlreadyUsed => 'Already used';

  @override
  String get syncServerInvalid => 'Invalid ticket';

  @override
  String get syncServerWrongSession => 'Wrong session';

  @override
  String get syncServerWrongEvent => 'Wrong event';

  @override
  String get syncServerAccepted => 'Valid';

  @override
  String get syncRejectedTag => 'Rejected';

  @override
  String get syncRevoking =>
      'Sending the remaining scans before closing the check-in session...';

  @override
  String get accountFullName => 'Full name';

  @override
  String get accountOrganization => 'Organization';

  @override
  String get accountNameMissing => 'No name on file';

  @override
  String get loadingAccount => 'Loading account details...';

  @override
  String get logout => 'Log out';

  @override
  String get loggingOut => 'Logging out...';

  @override
  String get logoutHint => 'Logging out deletes ticket data on this device.';

  @override
  String logoutBlocked(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count scans are',
      one: '1 scan is',
    );
    return '$_temp0 not synced yet. Sync them before logging out, because logging out deletes data on this device.';
  }
}
