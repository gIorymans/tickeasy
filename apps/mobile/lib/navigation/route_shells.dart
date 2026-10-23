import 'package:flutter/material.dart';

import '../core/app_preferences.dart';
import '../core/theme/checker_theme.dart';
import '../core/theme/checker_tokens.dart';
import '../features/account/account_screen.dart';
import '../features/events/assigned_event.dart';
import '../features/sync/sync_scope.dart';
import '../features/sync/sync_screen.dart';
import '../l10n/app_localizations.dart';
import '../l10n/failure_message.dart';
import '../shared/status_message.dart';
import '../shared/checker_app_bar.dart';
import '../shared/checker_system_overlay.dart';

enum CheckerRoute { session, scan, manual, sync, account }

/// The route structure requested by task 1. Feature bodies belong to tasks 4–10.
class RouteShell extends StatelessWidget {
  const RouteShell({
    super.key,
    required this.route,
    required this.event,
    required this.preferences,
  });
  final CheckerRoute route;
  final AvailableEvent event;
  final AppPreferences preferences;

  void _open(BuildContext context, CheckerRoute next) {
    Navigator.of(context).push<void>(
      MaterialPageRoute(
        builder: (_) =>
            RouteShell(route: next, event: event, preferences: preferences),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (route == CheckerRoute.sync) {
      return SyncScreen(controller: SyncScope.of(context).sync);
    }
    if (route == CheckerRoute.account) {
      return AccountScreen(
        createController: SyncScope.of(context).createAccountController,
        preferences: preferences,
      );
    }
    final l = AppLocalizations.of(context);
    final tokens = CheckerTokens.of(context);
    final title = switch (route) {
      CheckerRoute.session => l.sessionTitle,
      CheckerRoute.scan => l.scanTitle,
      CheckerRoute.manual => l.manualTitle,
      CheckerRoute.sync => l.syncTitle,
      CheckerRoute.account => l.accountTitle,
    };
    if (route == CheckerRoute.scan) {
      return Theme(
        data: checkerTheme(scan: true),
        child: CheckerSystemOverlay(
          scan: true,
          child: Builder(
            builder: (context) => Scaffold(
              appBar: CheckerAppBar.forContext(context, title),
              body: SafeArea(
                top: false,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Expanded(
                      child: ListView(
                        padding: EdgeInsets.all(tokens.spacing.lg),
                        children: [
                          Text(
                            event.event.name.inLocale(l.localeName),
                            style: tokens.typography.headlineSm,
                          ),
                          SizedBox(height: tokens.spacing.xl),
                          Text(l.routePending, style: tokens.typography.bodyMd),
                        ],
                      ),
                    ),
                    Padding(
                      padding: EdgeInsets.all(tokens.spacing.marginMobile),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          OutlinedButton(
                            onPressed: () =>
                                _open(context, CheckerRoute.manual),
                            child: Text(
                              l.manualTitle,
                              textAlign: TextAlign.center,
                            ),
                          ),
                          SizedBox(height: tokens.spacing.sm),
                          OutlinedButton(
                            onPressed: () => _open(context, CheckerRoute.sync),
                            child: Text(
                              l.syncTitle,
                              textAlign: TextAlign.center,
                            ),
                          ),
                          SizedBox(height: tokens.spacing.sm),
                          OutlinedButton(
                            onPressed: () =>
                                _open(context, CheckerRoute.account),
                            child: Text(
                              l.accountTitle,
                              textAlign: TextAlign.center,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      );
    }
    return Scaffold(
      appBar: CheckerAppBar.forContext(context, title),
      body: SafeArea(
        top: false,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(
              child: ListView(
                padding: EdgeInsets.all(tokens.spacing.lg),
                children: [
                  if (route == CheckerRoute.session) ...[
                    Text(
                      event.event.name.inLocale(l.localeName),
                      style: tokens.typography.headlineSm,
                    ),
                    SizedBox(height: tokens.spacing.sm),
                    Text(
                      event.event.venue.inLocale(l.localeName),
                      style: tokens.typography.bodySm,
                    ),
                    SizedBox(height: tokens.spacing.xl),
                  ],
                  if (route == CheckerRoute.account)
                    LanguagePreference(preferences: preferences)
                  else
                    Text(l.routePending, style: tokens.typography.bodyMd),
                ],
              ),
            ),
            if (route == CheckerRoute.session)
              Padding(
                padding: EdgeInsets.all(tokens.spacing.marginMobile),
                child: OutlinedButton(
                  onPressed: () => _open(context, CheckerRoute.scan),
                  child: Text(l.scanTitle, textAlign: TextAlign.center),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class LanguagePreference extends StatelessWidget {
  const LanguagePreference({super.key, required this.preferences});
  final AppPreferences preferences;

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    final l = AppLocalizations.of(context);
    return ListenableBuilder(
      listenable: preferences,
      builder: (context, _) {
        final failure = preferences.failure;
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(l.language, style: tokens.typography.headlineSm),
            SizedBox(height: tokens.spacing.lg),
            OutlinedButton(
              onPressed: preferences.saving
                  ? null
                  : () => preferences.changeLocale('vi'),
              child: Text(l.vietnamese),
            ),
            SizedBox(height: tokens.spacing.sm),
            OutlinedButton(
              onPressed: preferences.saving
                  ? null
                  : () => preferences.changeLocale('en'),
              child: Text(l.english),
            ),
            if (failure != null)
              StatusMessage(message: failureMessage(l, failure), error: true),
          ],
        );
      },
    );
  }
}
