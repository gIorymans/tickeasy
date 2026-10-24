import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'core/app_config.dart';
import 'core/app_preferences.dart';
import 'core/gate_clock.dart';
import 'core/theme/checker_theme.dart';
import 'data/mock/checker_fixtures.dart';
import 'data/mock/checkin_fixtures.dart';
import 'features/scan/checkin_repository.dart';
import 'features/scan/scan_controller.dart';
import 'features/scan/scan_screen.dart';
import 'features/auth/auth_controller.dart';
import 'features/auth/auth_repository.dart';
import 'features/auth/login_screen.dart';
import 'features/auth/session_store.dart';
import 'features/events/event_cache.dart';
import 'features/events/event_controller.dart';
import 'features/events/event_list_screen.dart';
import 'features/events/event_repository.dart';
import 'features/account/account_controller.dart';
import 'features/account/account_repository.dart';
import 'features/account/account_screen.dart';
import 'features/sync/revoked_notice.dart';
import 'features/sync/sync_controller.dart';
import 'features/sync/sync_repository.dart';
import 'features/sync/sync_scope.dart';
import 'features/session/session_controller.dart';
import 'features/session/session_screen.dart';
import 'features/tickets/ticket_repository.dart';
import 'features/tickets/ticket_store.dart';
import 'l10n/app_localizations.dart';
import 'shared/status_message.dart';
import 'shared/checker_system_overlay.dart';

class ScannerApp extends StatefulWidget {
  const ScannerApp({super.key});

  @override
  State<ScannerApp> createState() => _ScannerAppState();
}

class _ScannerAppState extends State<ScannerApp> with WidgetsBindingObserver {
  final _clock = GateClock();
  final _cache = EventCache();
  final _tickets = TicketStore();
  final _store = SessionStore();
  late final AuthController _auth;
  late final AppPreferences _preferences;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _auth = AuthController(
      AppConfig.useMock ? MockAuthRepository(_clock) : GatewayAuthRepository(),
      _store,
      _cache,
      _clock,
    );
    _preferences = AppPreferences(_store);
    unawaited(_initialize());
  }

  Future<void> _initialize() async {
    await _preferences.restore();
    if (!mounted) return;
    await _auth.restore();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      unawaited(_auth.revalidate());
      unawaited(
        SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]),
      );
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _auth.dispose();
    _preferences.dispose();
    unawaited(_cache.close());
    unawaited(_tickets.close());
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: _preferences,
    builder: (context, _) => MaterialApp(
      debugShowCheckedModeBanner: false,
      onGenerateTitle: (context) => AppLocalizations.of(context).appName,
      locale: Locale(_preferences.locale),
      supportedLocales: AppLocalizations.supportedLocales,
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      theme: checkerTheme(),
      builder: (context, child) =>
          CheckerSystemOverlay(child: child ?? const SizedBox.shrink()),
      home: ListenableBuilder(
        listenable: _auth,
        builder: (context, _) {
          final session = _auth.session;
          if (_auth.restoring) return const SessionLoadingScreen();
          if (session == null) return LoginScreen(controller: _auth);
          return AssignedNavigator(
            key: ValueKey(session.accountId),
            accountId: session.accountId,
            clock: _clock,
            cache: _cache,
            tickets: _tickets,
            preferences: _preferences,
            onLogout: _auth.logout,
          );
        },
      ),
    ),
  );
}

/// A keyed nested stack is discarded immediately on auth expiry/revocation.
class AssignedNavigator extends StatefulWidget {
  const AssignedNavigator({
    super.key,
    required this.accountId,
    required this.clock,
    required this.cache,
    required this.tickets,
    required this.preferences,
    required this.onLogout,
  });
  final String accountId;
  final GateClock clock;
  final EventCache cache;
  final TicketStore tickets;
  final AppPreferences preferences;

  /// Ends the login session after device data was deleted.
  final Future<void> Function() onLogout;

  @override
  State<AssignedNavigator> createState() => _AssignedNavigatorState();
}

class _AssignedNavigatorState extends State<AssignedNavigator>
    with WidgetsBindingObserver {
  late final EventController _events;
  late final TicketRepository _ticketRepository = AppConfig.useMock
      ? MockTicketRepository(widget.clock)
      : UnconfiguredTicketRepository();
  final _navigator = GlobalKey<NavigatorState>();
  bool _canPop = false;
  late final SyncController _sync = SyncController(
    queue: widget.tickets,
    repository: AppConfig.useMock
        ? MockSyncRepository()
        : UnconfiguredSyncRepository(),
    clock: widget.clock,
    accountId: widget.accountId,
    onSessionsRemoved: (ids) =>
        widget.cache.forgetDownloadedSessions(widget.accountId, ids),
  );
  final _shownRevoked = <String>{};

  AccountController _createAccountController() => AccountController(
    repository: AppConfig.useMock
        ? MockAccountRepository()
        : UnconfiguredAccountRepository(),
    sync: _sync,
    clearDeviceData: () async {
      await widget.tickets.clearAccount(widget.accountId);
      await widget.cache.clear(widget.accountId);
    },
    signOut: widget.onLogout,
  );

  /// Replaces whatever is open with the revoked notice once the event's
  /// remaining scans were sent and its data deleted.
  void _onSyncChanged() {
    for (final eventId in _sync.revokedEvents) {
      if (!_shownRevoked.add(eventId)) continue;
      unawaited(_events.load());
      _navigator.currentState?.pushAndRemoveUntil<void>(
        MaterialPageRoute(
          builder: (_) => RevokedNoticeScreen(
            onBackToEvents: () {
              _sync.acknowledgeRevoked(eventId);
              _shownRevoked.remove(eventId);
              _navigator.currentState?.popUntil((r) => r.isFirst);
            },
          ),
        ),
        (r) => r.isFirst,
      );
    }
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _events = EventController(
      AppConfig.useMock
          ? MockEventRepository(widget.clock, widget.cache, widget.accountId)
          : UnconfiguredEventRepository(),
      widget.cache,
      widget.clock,
      widget.accountId,
    );
    unawaited(_events.load());
    _sync.addListener(_onSyncChanged);
    unawaited(_sync.start());
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      unawaited(_events.load());
      unawaited(_sync.networkAvailable());
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _sync.removeListener(_onSyncChanged);
    _sync.dispose();
    _events.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => SyncScope(
    sync: _sync,
    createAccountController: _createAccountController,
    child: _buildNavigator(),
  );

  Widget _buildNavigator() => PopScope(
    canPop: !_canPop,
    onPopInvokedWithResult: (didPop, result) {
      if (!didPop) unawaited(_navigator.currentState?.maybePop());
    },
    child: NotificationListener<NavigationNotification>(
      onNotification: (notification) {
        if (_canPop != notification.canHandlePop) {
          WidgetsBinding.instance.addPostFrameCallback((_) {
            if (mounted) setState(() => _canPop = notification.canHandlePop);
          });
        }
        return false;
      },
      child: Navigator(
        key: _navigator,
        onGenerateRoute: (settings) => MaterialPageRoute<void>(
          settings: settings,
          builder: (context) => EventListScreen(
            controller: _events,
            onAccount: () => unawaited(
              Navigator.of(context).push<void>(
                MaterialPageRoute(
                  builder: (_) => AccountScreen(
                    createController: _createAccountController,
                    preferences: widget.preferences,
                  ),
                ),
              ),
            ),
            // Controllers are created once per push, never in the route
            // builder: it reruns on rebuilds and would swap in a fresh,
            // never-loaded controller.
            onEvent: (event) {
              final sessionController = SessionController(
                widget.tickets,
                _ticketRepository,
                widget.cache,
                widget.clock,
                widget.accountId,
                event,
              );
              unawaited(
                Navigator.of(context).push<void>(
                  MaterialPageRoute(
                    builder: (_) => SessionScreen(
                      controller: sessionController,
                      onStart: (session, dataset) {
                        final scanController = ScanController(
                          store: widget.tickets,
                          repository: AppConfig.useMock
                              ? MockCheckinRepository(
                                  widget.tickets,
                                  widget.accountId,
                                  dataset,
                                )
                              : UnconfiguredCheckinRepository(),
                          accountId: widget.accountId,
                          dataset: dataset,
                        );
                        unawaited(
                          Navigator.of(context).push<void>(
                            MaterialPageRoute(
                              builder: (_) => ScanScreen(
                                controller: scanController,
                                event: event,
                                session: session,
                                store: widget.tickets,
                                clock: widget.clock,
                                preferences: widget.preferences,
                              ),
                            ),
                          ),
                        );
                      },
                    ),
                  ),
                ),
              );
            },
          ),
        ),
      ),
    ),
  );
}

class SessionLoadingScreen extends StatelessWidget {
  const SessionLoadingScreen({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: StatusMessage(
        message: AppLocalizations.of(context).loadingSession,
      ),
    ),
  );
}
