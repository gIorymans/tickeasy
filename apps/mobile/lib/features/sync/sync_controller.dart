import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../core/app_failure.dart';
import '../../core/gate_clock.dart';
import '../tickets/offline_ticket.dart';
import 'sync_models.dart';
import 'sync_repository.dart';

/// Device queue operations used by sync; implemented by TicketStore.
abstract interface class SyncQueue {
  String newScanId();
  Future<List<QueuedScan>> pendingScans(
    String accountId, {
    String? sessionId,
    int? limit,
  });
  Future<int> pendingCount(String accountId, {String? sessionId});
  Future<void> commitSyncBatch(
    String accountId,
    List<QueuedScan> sent,
    List<SyncedScan> results,
    DateTime syncedAt,
  );
  Future<DateTime?> lastSyncedAt(String accountId);
  Future<List<RejectedScan>> rejectedScans(String accountId);
  Future<void> markRejectionsSeen(String accountId);
  Future<Map<String, SessionDataset>> datasets(String accountId);
  Future<void> clearEvent(String accountId, String eventId);
  Future<List<String>> purgeClosedSessions(String accountId, DateTime now);
}

/// Sends the offline scan queue in batches of [SyncRepository.batchSize]
/// per session, retries automatically while scans are pending, and handles
/// revoked check-in access (sync what is left, then delete the event data).
///
/// One instance per signed-in account. Screens read [pending], [syncing],
/// [sent]/[total], [lastSyncedAt], [rejected] and [unseenRejected].
class SyncController extends ChangeNotifier {
  SyncController({
    required this.queue,
    required this.repository,
    required this.clock,
    required this.accountId,
    required this.onSessionsRemoved,
    this.retryInterval = const Duration(seconds: 20),
  });

  final SyncQueue queue;
  final SyncRepository repository;

  /// Drops the "downloaded" marks of sessions whose data was deleted.
  final Future<void> Function(Iterable<String> sessionIds) onSessionsRemoved;
  final GateClock clock;
  final String accountId;
  final Duration retryInterval;

  int pending = 0;
  bool syncing = false;
  int sent = 0;
  int total = 0;
  DateTime? lastSyncedAt;
  List<RejectedScan> rejected = const [];
  FailureKind? failure;

  final _revoking = <String>{};
  final _revoked = <String>{};
  Future<void>? _running;
  Timer? _retry;
  bool _disposed = false;

  /// Rejections the staff member has not opened yet (for the network chip).
  int get unseenRejected => rejected.where((r) => !r.seen).length;

  /// Whether the event's ticket data was deleted after revoked access; the
  /// UI replaces its content with the revoked notice.
  bool isRevoked(String eventId) => _revoked.contains(eventId);

  /// Events whose data was deleted and whose notice was not dismissed yet.
  Set<String> get revokedEvents => Set.unmodifiable(_revoked);

  /// Whether revoked access was detected and the remaining scans of the
  /// event are still being sent before the data is deleted.
  bool isRevoking(String eventId) => _revoking.contains(eventId);

  /// Loads state and starts automatic retries; syncs at once if needed.
  Future<void> start() async {
    _retry?.cancel();
    _retry = Timer.periodic(retryInterval, (_) {
      if (pending > 0 || _revoking.isNotEmpty) unawaited(syncNow());
    });
    await refresh();
    if (pending > 0) await syncNow();
  }

  /// Rereads the queue size, last sync time and rejections from the device.
  Future<void> refresh() async {
    try {
      pending = await queue.pendingCount(accountId);
      lastSyncedAt = await queue.lastSyncedAt(accountId);
      rejected = await queue.rejectedScans(accountId);
    } on AppFailure catch (error) {
      failure = error.kind;
    }
    _emit();
  }

  /// Call after an offline scan was queued so counts stay current.
  Future<void> scanQueued() => refresh();

  /// Call when the network is known to be back (e.g. an online request
  /// succeeded or the app resumed); sends the queue if anything is pending.
  Future<void> networkAvailable() async {
    if (pending > 0 || _revoking.isNotEmpty) await syncNow();
  }

  /// Call on CHECKIN_ACCESS_DENIED from any online check-in request: sends
  /// the remaining scans, then deletes the event's ticket data.
  Future<void> reportAccessDenied(String eventId) async {
    if (_revoked.contains(eventId)) return;
    _revoking.add(eventId);
    _emit();
    await syncNow();
  }

  /// Clears the revoked flag once the staff member returned to the list.
  void acknowledgeRevoked(String eventId) {
    if (_revoked.remove(eventId)) _emit();
  }

  /// Marks rejections as seen (called when the sync screen opens).
  Future<void> markRejectedSeen() async {
    if (unseenRejected == 0) return;
    try {
      await queue.markRejectionsSeen(accountId);
    } on AppFailure catch (error) {
      failure = error.kind;
    }
    await refresh();
  }

  /// "Đồng bộ ngay"; concurrent calls share one run.
  Future<void> syncNow() => _running ??= _run().whenComplete(() {
    _running = null;
  });

  Future<void> _run() async {
    syncing = true;
    failure = null;
    sent = 0;
    try {
      total = await queue.pendingCount(accountId);
      _emit();
      while (!_disposed) {
        final head = await queue.pendingScans(accountId, limit: 1);
        if (head.isEmpty) break;
        final first = head.first;
        final scans = await queue.pendingScans(
          accountId,
          sessionId: first.sessionId,
          limit: SyncRepository.batchSize,
        );
        final SyncBatchResult result;
        try {
          result = await repository.submitBatch(
            syncBatchId: queue.newScanId(),
            eventId: first.eventId,
            sessionId: first.sessionId,
            scans: scans,
          );
        } on AppFailure catch (error) {
          if (error.kind != FailureKind.checkinAccessDenied) rethrow;
          // The server refused the batch itself; nothing more can be sent.
          await _revoke(first.eventId);
          continue;
        }
        final sentIds = {for (final s in scans) s.scanId};
        final acknowledged = result.results
            .where((r) => sentIds.contains(r.scanId))
            .toList();
        if (acknowledged.isEmpty) {
          throw const AppFailure(FailureKind.malformed);
        }
        await queue.commitSyncBatch(
          accountId,
          scans,
          acknowledged,
          clock.nowUtc(),
        );
        if (result.accessRevoked) _revoking.add(first.eventId);
        sent += acknowledged.length;
        await refresh();
      }
      if (!_disposed) {
        final closed = await queue.purgeClosedSessions(
          accountId,
          clock.nowUtc(),
        );
        if (closed.isNotEmpty) await onSessionsRemoved(closed);
      }
    } on AppFailure catch (error) {
      failure = error.kind;
    } finally {
      await _finishRevocations();
      syncing = false;
      await refresh();
    }
  }

  /// Deletes revoked events whose scans have all been sent.
  Future<void> _finishRevocations() async {
    if (_revoking.isEmpty || _disposed) return;
    try {
      final left = await queue.pendingScans(accountId);
      for (final eventId in _revoking.toList()) {
        if (left.any((s) => s.eventId == eventId)) continue;
        await _revoke(eventId);
      }
    } on AppFailure catch (error) {
      failure = error.kind;
    }
  }

  Future<void> _revoke(String eventId) async {
    final datasets = await queue.datasets(accountId);
    final sessions = datasets.values
        .where((d) => d.eventId == eventId)
        .map((d) => d.sessionId)
        .toList();
    await queue.clearEvent(accountId, eventId);
    await onSessionsRemoved(sessions);
    _revoking.remove(eventId);
    _revoked.add(eventId);
    _emit();
  }

  void _emit() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _retry?.cancel();
    super.dispose();
  }
}
