import 'package:flutter/widgets.dart';

import '../account/account_controller.dart';
import 'sync_controller.dart';

/// Gives screens inside the signed-in navigator access to the account's
/// [SyncController] and a factory for the Account screen controller.
class SyncScope extends InheritedWidget {
  const SyncScope({
    super.key,
    required this.sync,
    required this.createAccountController,
    required super.child,
  });

  final SyncController sync;

  /// Creates a fresh controller; the Account screen disposes it.
  final AccountController Function() createAccountController;

  static SyncScope of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<SyncScope>();
    if (scope == null) throw StateError('SyncScope is missing');
    return scope;
  }

  @override
  bool updateShouldNotify(SyncScope oldWidget) =>
      sync != oldWidget.sync ||
      createAccountController != oldWidget.createAccountController;
}
