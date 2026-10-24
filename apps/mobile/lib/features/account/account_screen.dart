import 'dart:async';

import 'package:flutter/material.dart';

import '../../core/app_preferences.dart';
import '../../core/theme/checker_tokens.dart';
import '../../l10n/app_localizations.dart';
import '../../l10n/failure_message.dart';
import '../../navigation/route_shells.dart';
import '../../shared/checker_app_bar.dart';
import '../../shared/status_message.dart';
import 'account_controller.dart';

/// Account screen: name, email, organization, language and logout. Logout
/// is disabled with the reason while scans are waiting to be synced.
class AccountScreen extends StatefulWidget {
  const AccountScreen({
    super.key,
    required this.createController,
    required this.preferences,
  });

  /// Called once; the screen owns and disposes the controller.
  final AccountController Function() createController;
  final AppPreferences preferences;

  @override
  State<AccountScreen> createState() => _AccountScreenState();
}

class _AccountScreenState extends State<AccountScreen> {
  late final AccountController _controller = widget.createController();

  @override
  void initState() {
    super.initState();
    unawaited(_controller.load());
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final tokens = CheckerTokens.of(context);
    final c = _controller;
    return Scaffold(
      appBar: CheckerAppBar.forContext(context, l.accountTitle),
      body: SafeArea(
        top: false,
        child: ListenableBuilder(
          listenable: Listenable.merge([c, c.sync]),
          builder: (context, _) {
            final profile = c.profile;
            final failure = c.failure;
            final logoutFailure = c.logoutFailure;
            final pending = c.sync.pending;
            return ListView(
              padding: EdgeInsets.all(tokens.spacing.marginMobile),
              children: [
                if (profile != null) ...[
                  _Field(
                    label: l.accountFullName,
                    value: profile.fullName ?? l.accountNameMissing,
                  ),
                  _Field(label: l.email, value: profile.email),
                  _Field(
                    label: l.accountOrganization,
                    value: profile.organizationName,
                  ),
                ] else if (c.loading)
                  StatusMessage(message: l.loadingAccount)
                else if (failure != null)
                  StatusMessage(
                    message: failureMessage(l, failure),
                    error: true,
                    actionLabel: l.retry,
                    onAction: () => unawaited(c.load()),
                  ),
                SizedBox(height: tokens.spacing.xl),
                LanguagePreference(preferences: widget.preferences),
                SizedBox(height: tokens.spacing.twoXl),
                Text(
                  pending > 0 ? l.logoutBlocked(pending) : l.logoutHint,
                  style: tokens.typography.bodySm.copyWith(
                    color: tokens.colors.inkMuted,
                  ),
                ),
                SizedBox(height: tokens.spacing.sm),
                OutlinedButton(
                  onPressed: c.canLogout ? () => unawaited(c.logout()) : null,
                  child: Text(
                    c.loggingOut ? l.loggingOut : l.logout,
                    textAlign: TextAlign.center,
                  ),
                ),
                if (logoutFailure != null)
                  StatusMessage(
                    message: failureMessage(l, logoutFailure),
                    error: true,
                  ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _Field extends StatelessWidget {
  const _Field({required this.label, required this.value});
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    return Padding(
      padding: EdgeInsets.only(bottom: tokens.spacing.lg),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: tokens.typography.labelMd.copyWith(
              color: tokens.colors.inkMuted,
            ),
          ),
          SizedBox(height: tokens.spacing.xs),
          Text(value, style: tokens.typography.bodyMd),
        ],
      ),
    );
  }
}
