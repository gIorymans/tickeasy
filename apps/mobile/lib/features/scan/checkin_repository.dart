import '../../core/app_failure.dart';
import '../../core/json_value.dart';
import '../tickets/offline_ticket.dart';

/// Server answer of `POST /api/v1/checkin-scans`.
class ServerScan {
  const ServerScan({
    required this.result,
    this.ticketId,
    this.ticketClassName,
    this.seatLabel,
    this.customerNameMasked,
    this.firstCheckedInAt,
  });

  factory ServerScan.fromEnvelope(Map<String, Object?> envelope) {
    final data = jsonObject(envelope['data']);
    String? optional(String key) {
      final value = data[key];
      if (value == null) return null;
      if (value is String) return value;
      throw FormatException('Expected string: $key');
    }

    return ServerScan(
      result: ScanResult.parse(jsonString(data, 'result')),
      ticketId: optional('ticketId'),
      ticketClassName: optional('ticketClassName'),
      seatLabel: optional('seatLabel'),
      customerNameMasked: optional('customerNameMasked'),
      firstCheckedInAt: data['firstCheckedInAt'] == null
          ? null
          : jsonUtc(data, 'firstCheckedInAt'),
    );
  }

  final ScanResult result;
  final String? ticketId;
  final String? ticketClassName;
  final String? seatLabel;
  final String? customerNameMasked;
  final DateTime? firstCheckedInAt;
}

/// Online check-in through the Gateway. Throws [AppFailure] with
/// [FailureKind.network] when unreachable and
/// [FailureKind.checkinAccessDenied] on CHECKIN_ACCESS_DENIED.
abstract interface class CheckinRepository {
  Future<ServerScan> submitScan({
    required String scanId,
    required String qrPayload,
    required String eventId,
    required String sessionId,
    required DateTime scannedAt,
  });
}

/// The Ticketing endpoint is not wired to the Gateway yet; the scan screen
/// falls back to device verification.
class UnconfiguredCheckinRepository implements CheckinRepository {
  @override
  Future<ServerScan> submitScan({
    required String scanId,
    required String qrPayload,
    required String eventId,
    required String sessionId,
    required DateTime scannedAt,
  }) async => throw const AppFailure(FailureKind.configuration);
}
