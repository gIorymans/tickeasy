import '../core/app_failure.dart';
import 'app_localizations.dart';

/// Maps domain failures to operator-facing copy in the selected language.
String failureMessage(AppLocalizations l, FailureKind failure) =>
    switch (failure) {
      FailureKind.invalidCredentials => l.invalidCredentials,
      FailureKind.accountLocked => l.accountLocked,
      FailureKind.network => l.networkError,
      FailureKind.expired => l.sessionExpired,
      FailureKind.revoked => l.sessionRevoked,
      FailureKind.storage => l.storageError,
      FailureKind.unavailable => l.serviceUnavailable,
      FailureKind.malformed => l.responseError,
      FailureKind.configuration => l.configurationError,
      FailureKind.checkinAccessDenied => l.checkinAccessDenied,
    };
