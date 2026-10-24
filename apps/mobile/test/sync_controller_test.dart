import 'package:flutter_test/flutter_test.dart';
import 'package:tickeasy_scanner/core/gate_clock.dart';
import 'package:tickeasy_scanner/features/sync/sync_controller.dart';
import 'package:tickeasy_scanner/features/sync/sync_models.dart';
import 'package:tickeasy_scanner/features/sync/sync_repository.dart';
import 'package:tickeasy_scanner/features/tickets/offline_ticket.dart';

class _FakeQueue implements SyncQueue {
  _FakeQueue(this.scans);
  final List<QueuedScan> scans;
  final cleared = <String>[];
  var _id = 0;

  @override
  String newScanId() => 'batch-${_id++}';

  @override
  Future<List<QueuedScan>> pendingScans(
    String accountId, {
    String? sessionId,
    int? limit,
  }) async {
    final list = scans
        .where((s) => sessionId == null || s.sessionId == sessionId)
        .toList();
    return limit == null ? list : list.take(limit).toList();
  }

  @override
  Future<int> pendingCount(String accountId, {String? sessionId}) async =>
      scans.length;

  @override
  Future<void> commitSyncBatch(
    String accountId,
    List<QueuedScan> sent,
    List<SyncedScan> results,
    DateTime syncedAt,
  ) async {
    final ids = results.map((r) => r.scanId).toSet();
    scans.removeWhere((s) => ids.contains(s.scanId));
  }

  @override
  Future<DateTime?> lastSyncedAt(String accountId) async => null;
  @override
  Future<List<RejectedScan>> rejectedScans(String accountId) async => [];
  @override
  Future<void> markRejectionsSeen(String accountId) async {}
  @override
  Future<Map<String, SessionDataset>> datasets(String accountId) async => {};
  @override
  Future<void> clearEvent(String accountId, String eventId) async {
    cleared.add(eventId);
    scans.removeWhere((s) => s.eventId == eventId);
  }

  @override
  Future<List<String>> purgeClosedSessions(
    String accountId,
    DateTime now,
  ) async => [];
}

class _FakeRepo implements SyncRepository {
  _FakeRepo({this.revoked = false});
  final bool revoked;
  final batches = <List<String>>[];

  @override
  Future<SyncBatchResult> submitBatch({
    required String syncBatchId,
    required String eventId,
    required String sessionId,
    required List<QueuedScan> scans,
  }) async {
    batches.add(scans.map((s) => s.sessionId).toList());
    return SyncBatchResult(
      accessRevoked: revoked,
      results: [
        for (final s in scans)
          SyncedScan(scanId: s.scanId, result: ScanResult.accepted),
      ],
    );
  }
}

QueuedScan _scan(int i, String session) => QueuedScan(
  scanId: 's$i',
  eventId: 'e1',
  sessionId: session,
  ticketId: 't$i',
  method: ScanMethod.manual,
  scannedAt: DateTime.utc(2026, 1, 1).add(Duration(seconds: i)),
  localResult: ScanResult.accepted,
);

SyncController _controller(_FakeQueue q, _FakeRepo r) => SyncController(
  queue: q,
  repository: r,
  clock: GateClock(),
  accountId: 'a1',
  onSessionsRemoved: (_) async {},
);

void main() {
  test(
    'sends batches of at most 200 per session until the queue is empty',
    () async {
      final queue = _FakeQueue([
        for (var i = 0; i < 450; i++) _scan(i, 'x'),
        for (var i = 450; i < 460; i++) _scan(i, 'y'),
      ]);
      final repo = _FakeRepo();
      final c = _controller(queue, repo);
      await c.syncNow();
      expect(queue.scans, isEmpty);
      expect(repo.batches.map((b) => b.length), [200, 200, 50, 10]);
      expect(repo.batches.every((b) => b.toSet().length == 1), isTrue);
      c.dispose();
    },
  );

  test('accessRevoked syncs the rest, then clears the event', () async {
    final queue = _FakeQueue([for (var i = 0; i < 250; i++) _scan(i, 'x')]);
    final repo = _FakeRepo(revoked: true);
    final c = _controller(queue, repo);
    await c.syncNow();
    expect(repo.batches.length, 2);
    expect(queue.cleared, ['e1']);
    expect(c.isRevoked('e1'), isTrue);
    c.dispose();
  });
}
