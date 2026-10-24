import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../core/app_failure.dart';
import '../../core/gate_clock.dart';
import 'assigned_event.dart';
import 'event_cache.dart';
import 'event_repository.dart';

/// Owns loading, authorized-session filtering, offline fallback and day grouping.
class EventController extends ChangeNotifier {
  EventController(this._repository, this._cache, this.clock, this.accountId) {
    _tick = Timer.periodic(const Duration(seconds: 30), (_) => _filter());
  }
  final EventRepository _repository;
  final EventCache _cache;
  final GateClock clock;
  final String accountId;
  Timer? _tick;
  bool _disposed = false;
  bool _fetching = false;
  bool loading = true;
  bool offline = false;
  FailureKind? failure;
  List<AssignedEvent> _all = [];
  Set<String> _downloaded = {};
  List<AvailableEvent> events = [];

  /// Loads online assignments, falling back only to actual device ticket datasets.
  Future<void> load() async {
    if (_disposed || _fetching) return;
    _fetching = true;
    loading = true;
    failure = null;
    _emit();
    try {
      _all = await _repository.fetchAssignedEvents();
      if (_disposed) return;
      await _cache.replaceSnapshots(accountId, _all);
      offline = false;
    } on AppFailure catch (error) {
      if (error.kind == FailureKind.network) {
        offline = true;
        try {
          _all = await _cache.snapshots(accountId);
        } on AppFailure catch (cacheError) {
          failure = cacheError.kind;
          _all = [];
        }
      } else {
        failure = error.kind;
        _all = [];
      }
    }
    try {
      _downloaded = await _cache.downloadedSessions(accountId);
    } on AppFailure catch (error) {
      failure = error.kind;
      _all = [];
    }
    loading = false;
    _fetching = false;
    _filter();
  }

  void _filter() {
    if (_disposed) return;
    final now = clock.nowUtc();
    final available = <AvailableEvent>[];
    for (final event in _all) {
      if (!event.canCheckin ||
          event.status == EventStatus.cancelled ||
          event.status == EventStatus.draft ||
          event.status == EventStatus.pendingApproval ||
          event.status == EventStatus.rejected) {
        continue;
      }
      final sessions =
          event.sessions
              .where(
                (s) =>
                    s.isAvailable(now) &&
                    (!offline || _downloaded.contains(s.id)),
              )
              .toList()
            ..sort((a, b) => a.startsAt.compareTo(b.startsAt));
      if (sessions.isNotEmpty) {
        available.add(AvailableEvent(event, List.unmodifiable(sessions)));
      }
    }
    final today = clock.venueDay(now);
    available.sort((a, b) {
      final aToday = a.sessions.any((s) => clock.venueDay(s.startsAt) == today);
      final bToday = b.sessions.any((s) => clock.venueDay(s.startsAt) == today);
      if (aToday != bToday) return aToday ? -1 : 1;
      return a.nextStart.compareTo(b.nextStart);
    });
    events = List.unmodifiable(available);
    _emit();
  }

  /// Returns the grouping day, preferring any available session held today.
  DateTime groupDay(AvailableEvent event) {
    final today = clock.venueDay(clock.nowUtc());
    return event.sessions.any((s) => clock.venueDay(s.startsAt) == today)
        ? today
        : clock.venueDay(event.nextStart);
  }

  void _emit() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _tick?.cancel();
    super.dispose();
  }
}
