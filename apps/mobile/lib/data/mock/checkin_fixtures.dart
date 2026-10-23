import '../../core/app_config.dart';
import '../../core/app_failure.dart';
import '../../features/scan/checkin_repository.dart';
import '../../features/tickets/offline_ticket.dart';
import '../../features/tickets/qr_verifier.dart';
import '../../features/tickets/ticket_store.dart';

/// Debug-only stand-in for `POST /api/v1/checkin-scans`. It reads the
/// downloaded mock tickets as its "server" data and answers in the
/// `{ data, meta }` / `{ error }` envelopes. MOCK_SCENARIO `offline`
/// simulates no network, `slow-checkin` exceeds the 1 second budget and
/// `checkin-denied` returns CHECKIN_ACCESS_DENIED.
class MockCheckinRepository implements CheckinRepository {
  MockCheckinRepository(this._store, this._accountId, this._dataset);
  final TicketStore _store;
  final String _accountId;
  final SessionDataset _dataset;
  final _firstEntries = <String, DateTime>{};

  @override
  Future<ServerScan> submitScan({
    required String scanId,
    required String qrPayload,
    required String eventId,
    required String sessionId,
    required DateTime scannedAt,
  }) async {
    if (!AppConfig.useMock) throw StateError('Mock fixtures are debug-only');
    final scenario = AppConfig.mockScenario;
    await Future<void>.delayed(
      Duration(milliseconds: scenario == 'slow-checkin' ? 1500 : 150),
    );
    if (scenario == 'offline' || scenario == 'offline-empty') {
      throw const AppFailure(FailureKind.network);
    }
    if (scenario == 'checkin-denied') {
      throw const AppFailure(FailureKind.checkinAccessDenied);
    }
    final qr = QrPayload.tryParse(qrPayload);
    final ticket = qr == null
        ? null
        : await _store.ticket(_accountId, qr.ticketId);
    final first = ticket == null ? null : _firstEntries[ticket.id];
    final result = first != null
        ? ScanResult.alreadyCheckedIn
        : QrVerifier.decide(
            ticket: ticket,
            qr: qr,
            method: ScanMethod.qrScan,
            eventId: eventId,
            sessionId: sessionId,
            scannedAt: scannedAt,
            checkinOpensAt: _dataset.checkinOpensAt,
            checkinClosesAt: _dataset.checkinClosesAt,
          );
    if (ticket != null && result == ScanResult.accepted) {
      _firstEntries[ticket.id] = scannedAt;
    }
    final envelope = <String, Object?>{
      'data': {
        'scanId': scanId,
        'result': result.code,
        'ticketId': ticket?.id,
        'ticketClassName': ticket?.ticketClassName,
        'seatLabel': ticket?.seatLabel,
        'customerNameMasked': ticket?.maskedName,
        'firstCheckedInAt': result == ScanResult.alreadyCheckedIn
            ? (first ?? ticket?.checkedInAt ?? scannedAt).toIso8601String()
            : null,
      },
      'meta': <String, Object?>{},
    };
    try {
      return ServerScan.fromEnvelope(envelope);
    } on FormatException {
      throw const AppFailure(FailureKind.malformed);
    }
  }
}
