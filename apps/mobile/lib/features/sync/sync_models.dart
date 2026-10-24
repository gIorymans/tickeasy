import '../../core/json_value.dart';
import '../tickets/offline_ticket.dart';

/// Server outcome of one scan in a sync batch.
class SyncedScan {
  const SyncedScan({
    required this.scanId,
    required this.result,
    this.checkedInAt,
  });

  /// Parses one `results` item: `{ scanId, result, checkedInAt? }`, where
  /// `checkedInAt` is the ticket's first accepted entry after First-Scan Wins.
  factory SyncedScan.fromJson(Object? value) {
    final json = jsonObject(value);
    final checkedInAt = json['checkedInAt'];
    return SyncedScan(
      scanId: jsonString(json, 'scanId'),
      result: ScanResult.parse(jsonString(json, 'result')),
      checkedInAt: checkedInAt == null ? null : jsonUtc(json, 'checkedInAt'),
    );
  }

  final String scanId;
  final ScanResult result;
  final DateTime? checkedInAt;
}

/// Response data of `POST /api/v1/checkin-scan-batches`.
class SyncBatchResult {
  const SyncBatchResult({required this.results, required this.accessRevoked});

  factory SyncBatchResult.fromEnvelope(Map<String, Object?> envelope) {
    final data = jsonObject(envelope['data']);
    final results = data['results'];
    final revoked = data['accessRevoked'];
    if (results is! List<Object?> || revoked is! bool) {
      throw const FormatException('Invalid sync batch response');
    }
    return SyncBatchResult(
      results: results.map(SyncedScan.fromJson).toList(),
      accessRevoked: revoked,
    );
  }

  final List<SyncedScan> results;
  final bool accessRevoked;
}

/// A scan the device showed as valid offline but the server rejected.
class RejectedScan {
  const RejectedScan({
    required this.scanId,
    required this.eventId,
    required this.sessionId,
    required this.scannedAt,
    required this.serverResult,
    required this.seen,
    this.serverCheckedInAt,
    this.ticketClassName,
    this.seatLabel,
    this.maskedName,
  });

  final String scanId;
  final String eventId;
  final String sessionId;
  final DateTime scannedAt;
  final ScanResult serverResult;
  final DateTime? serverCheckedInAt;
  final String? ticketClassName;
  final String? seatLabel;
  final String? maskedName;
  final bool seen;
}
