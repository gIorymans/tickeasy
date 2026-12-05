import '../../core/app_failure.dart';
import '../../core/gateway_client.dart';
import '../tickets/offline_ticket.dart';
import 'sync_models.dart';

/// Remote side of offline sync (`POST /api/v1/checkin-scan-batches`).
abstract interface class SyncRepository {
  /// Maximum scans per batch (offline-checkin-flow.md, section 1.2).
  static const batchSize = 200;

  /// Sends one batch of one session. Resending the same scanIds is safe: the
  /// server records each scanId once. Throws [AppFailure] with
  /// [FailureKind.network] when offline, or
  /// [FailureKind.checkinAccessDenied] on CHECKIN_ACCESS_DENIED.
  Future<SyncBatchResult> submitBatch({
    required String syncBatchId,
    required String eventId,
    required String sessionId,
    required List<QueuedScan> scans,
  });
}

/// `POST /api/v1/checkin-scan-batches`.
class GatewaySyncRepository implements SyncRepository {
  GatewaySyncRepository(this._client);
  final GatewayClient _client;

  @override
  Future<SyncBatchResult> submitBatch({
    required String syncBatchId,
    required String eventId,
    required String sessionId,
    required List<QueuedScan> scans,
  }) => _client.call(
    'POST',
    '/api/v1/checkin-scan-batches',
    SyncBatchResult.fromEnvelope,
    body: {
      'syncBatchId': syncBatchId,
      'eventId': eventId,
      'sessionId': sessionId,
      'scans': [for (final scan in scans) scan.toJson()],
    },
  );
}
