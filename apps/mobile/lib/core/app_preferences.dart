import 'package:flutter/foundation.dart';

import '../features/auth/session_store.dart';
import 'app_config.dart';
import 'app_failure.dart';

/// Persists the UI language independently of authentication.
class AppPreferences extends ChangeNotifier {
  AppPreferences(this._store);
  final SessionStore _store;
  String locale = 'vi';
  bool saving = false;
  bool _disposed = false;
  FailureKind? failure;

  /// Restores the language preference, defaulting to Vietnamese on first use.
  Future<void> restore() async {
    try {
      locale = await _store.readLocale();
      if (AppConfig.useMock && AppConfig.mockLocale == 'en') locale = 'en';
    } on AppFailure catch (error) {
      failure = error.kind;
    }
    if (!_disposed) notifyListeners();
  }

  /// Saves an explicit language change; failures remain visible on Account.
  Future<void> changeLocale(String code) async {
    if (saving || _disposed || (code != 'vi' && code != 'en')) return;
    saving = true;
    failure = null;
    notifyListeners();
    try {
      await _store.writeLocale(code);
      locale = code;
    } on AppFailure catch (error) {
      failure = error.kind;
    } finally {
      saving = false;
      if (!_disposed) notifyListeners();
    }
  }

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}
