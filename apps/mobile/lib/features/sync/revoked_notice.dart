import 'package:flutter/material.dart';

import '../../core/theme/checker_tokens.dart';
import '../../l10n/app_localizations.dart';
import '../../shared/checker_app_bar.dart';
import '../../shared/status_message.dart';
import 'sync_controller.dart';

/// Replaces [child] with the revoked notice once [controller] reports that
/// check-in access to [eventId] was revoked (CHECKIN_ACCESS_DENIED or
/// `accessRevoked`). While remaining scans are still being sent, a progress
/// message is shown instead of [child].
class RevocationGuard extends StatelessWidget {
  const RevocationGuard({
    super.key,
    required this.controller,
    required this.eventId,
    required this.onBackToEvents,
    required this.child,
  });
  final SyncController controller;
  final String eventId;
  final VoidCallback onBackToEvents;
  final Widget child;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: controller,
    builder: (context, child) {
      if (controller.isRevoked(eventId)) {
        return RevokedNoticeScreen(
          onBackToEvents: () {
            controller.acknowledgeRevoked(eventId);
            onBackToEvents();
          },
        );
      }
      if (controller.isRevoking(eventId)) {
        final l = AppLocalizations.of(context);
        return Scaffold(
          appBar: CheckerAppBar.forContext(
            context,
            l.scanTitle,
            hasBack: false,
          ),
          body: SafeArea(child: StatusMessage(message: l.syncRevoking)),
        );
      }
      return child ?? const SizedBox.shrink();
    },
    child: child,
  );
}

/// `notice-revoked`: the whole screen, with only a way back to the list.
class RevokedNoticeScreen extends StatelessWidget {
  const RevokedNoticeScreen({super.key, required this.onBackToEvents});
  final VoidCallback onBackToEvents;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final tokens = CheckerTokens.of(context);
    final style = tokens.components.noticeRevoked;
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) onBackToEvents();
      },
      child: Scaffold(
        body: SafeArea(
          child: ListView(
            padding: EdgeInsets.all(tokens.spacing.marginMobile),
            children: [
              Semantics(
                liveRegion: true,
                child: Container(
                  color: style.backgroundColor,
                  padding: EdgeInsets.all(style.padding ?? tokens.spacing.lg),
                  child: Text(
                    l.checkinAccessDenied,
                    style: style.typography?.copyWith(color: style.textColor),
                  ),
                ),
              ),
              SizedBox(height: tokens.spacing.xl),
              ElevatedButton(
                onPressed: onBackToEvents,
                child: Text(l.backToEvents, textAlign: TextAlign.center),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
