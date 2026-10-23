import 'package:flutter/foundation.dart';

import '../../core/app_failure.dart';
import '../../core/gate_clock.dart';
import '../events/assigned_event.dart';
import '../events/event_cache.dart';
import '../tickets/offline_ticket.dart';
import '../tickets/ticket_repository.dart';
import '../tickets/ticket_store.dart';

/// Session choice and paged ticket download for one assigned event.
class SessionController extends ChangeNotifier {
  SessionController(
    this._store,
    this._repository,
    this._cache,
    this.clock,
    this.accountId,
    this.event,
  );

  final AvailableEvent event;
  final String accountId;
  final GateClock clock;
  final TicketStore _store;
  final TicketRepository _repository;
  final EventCache _cache;
  bool _disposed = false;

  bool loading = true;
  bool downloading = false;
  bool interrupted = false;
  bool accessDenied = false;
  FailureKind? failure;
  String? selectedId;
  Map<String, SessionDataset> datasets = {};

  /// Sessions still open for check-in (cancelled/closed ones are hidden).
  List<EventSession> get sessions => event.sessions
      .where((s) => s.isAvailable(clock.nowUtc()))
      .toList(growable: false);

  EventSession? get selected =>
      sessions.where((s) => s.id == selectedId).firstOrNull;

  SessionDataset? get selectedDataset {
    final id = selectedId;
    return id == null ? null : datasets[id];
  }

  /// Purges closed, fully synced sessions, then reads local download states.
  Future<void> load() async {
    loading = true;
    _emit();
    try {
      await _store.purgeClosedSessions(accountId, clock.nowUtc());
      datasets = await _store.datasets(accountId);
    } on AppFailure catch (error) {
      failure = error.kind;
    }
    final open = sessions;
    if (selectedId == null && open.length == 1) selectedId = open.first.id;
    loading = false;
    _emit();
  }

  void select(String sessionId) {
    if (downloading) return;
    selectedId = sessionId;
    interrupted = false;
    failure = null;
    _emit();
  }

  /// Downloads (or resumes) the selected session page by page. Each page is
  /// committed on its own, so a dropped connection keeps what was loaded.
  Future<void> download() async {
    final session = selected;
    if (session == null || downloading || _disposed) return;
    downloading = true;
    interrupted = false;
    failure = null;
    _emit();
    final existing = datasets[session.id];
    var page = existing != null && !existing.complete ? existing.nextPage : 0;
    try {
      while (true) {
        final result = await _repository.fetchPage(
          eventId: event.event.id,
          sessionId: session.id,
          page: page,
        );
        if (_disposed) return;
        clock.synchronize(result.serverTime);
        final saved = await _store.savePage(
          accountId: accountId,
          eventId: event.event.id,
          sessionId: session.id,
          page: result,
        );
        datasets = {...datasets, session.id: saved};
        _emit();
        if (!result.hasNext) break;
        page = result.page + 1;
      }
      await _cache.recordDownloadedSession(accountId, session.id);
    } on AppFailure catch (error) {
      if (error.kind == FailureKind.network) {
        interrupted = true;
      } else if (error.kind == FailureKind.checkinAccessDenied) {
        await _revoke();
      } else {
        failure = error.kind;
      }
    } finally {
      downloading = false;
      _emit();
    }
  }

  Future<void> _revoke() async {
    accessDenied = true;
    try {
      await _store.clearEvent(accountId, event.event.id);
      datasets = {};
    } on AppFailure catch (error) {
      failure = error.kind;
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
