import 'package:flutter/foundation.dart';

import '../../core/app_failure.dart';
import '../sync/sync_controller.dart';
import 'account_repository.dart';

/// Account screen state: profile and logout. Logout deletes all ticket data
/// on the device, so it is blocked while scans are waiting to be synced.
class AccountController extends ChangeNotifier {
  AccountController({
    required this.repository,
    required this.sync,
    required this.clearDeviceData,
    required this.signOut,
  });

  final AccountRepository repository;
  final SyncController sync;

  /// Deletes tickets, queue and cached metadata of the account.
  final Future<void> Function() clearDeviceData;

  /// Ends the login session (AuthController.logout).
  final Future<void> Function() signOut;

  AccountProfile? profile;
  bool loading = false;
  bool loggingOut = false;
  FailureKind? failure;
  FailureKind? logoutFailure;
  bool _disposed = false;

  bool get canLogout => sync.pending == 0 && !sync.syncing && !loggingOut;

  Future<void> load() async {
    loading = true;
    failure = null;
    _emit();
    try {
      profile = await repository.fetchProfile();
    } on AppFailure catch (error) {
      failure = error.kind;
    } finally {
      loading = false;
      _emit();
    }
    await sync.refresh();
  }

  Future<void> logout() async {
    await sync.refresh();
    if (!canLogout) return;
    loggingOut = true;
    logoutFailure = null;
    _emit();
    try {
      await clearDeviceData();
      await signOut();
    } on AppFailure catch (error) {
      logoutFailure = error.kind;
      loggingOut = false;
      _emit();
    }
  }

  void _emit() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}
