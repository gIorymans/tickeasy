import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'core/app_config.dart';
import 'core/app_preferences.dart';
import 'core/gate_clock.dart';
import 'core/theme/checker_theme.dart';
import 'data/mock/checker_fixtures.dart';
import 'features/auth/auth_controller.dart';
import 'features/auth/auth_repository.dart';
import 'features/auth/login_screen.dart';
import 'features/auth/session_store.dart';
import 'features/events/event_cache.dart';
import 'features/events/event_controller.dart';
import 'features/events/event_list_screen.dart';
import 'features/events/event_repository.dart';
import 'l10n/app_localizations.dart';
import 'navigation/route_shells.dart';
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
            preferences: _preferences,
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
    required this.preferences,
  });
  final String accountId;
  final GateClock clock;
  final EventCache cache;
  final AppPreferences preferences;

  @override
  State<AssignedNavigator> createState() => _AssignedNavigatorState();
}

class _AssignedNavigatorState extends State<AssignedNavigator>
    with WidgetsBindingObserver {
  late final EventController _events;
  final _navigator = GlobalKey<NavigatorState>();
  bool _canPop = false;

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
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) unawaited(_events.load());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _events.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !_canPop,
    onPopInvokedWithResult: (didPop, result) {
      if (!didPop) _navigator.currentState?.pop();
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
            onEvent: (event) => Navigator.of(context).push<void>(
              MaterialPageRoute(
                builder: (_) => RouteShell(
                  route: CheckerRoute.session,
                  event: event,
                  preferences: widget.preferences,
                ),
              ),
            ),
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
