import '../../core/json_value.dart';

/// Ticket status values of ticketing.tickets.status.
enum TicketStatus {
  valid('VALID'),
  cancellationPending('CANCELLATION_PENDING'),
  checkedIn('CHECKED_IN'),
  voided('VOIDED');

  const TicketStatus(this.code);
  final String code;

  static TicketStatus parse(String code) => values.firstWhere(
    (s) => s.code == code,
    orElse: () => throw FormatException('Unknown ticket status: $code'),
  );
}

/// Scan results shared with Ticketing Service (checkin_scans.result).
enum ScanResult {
  accepted('ACCEPTED'),
  alreadyCheckedIn('ALREADY_CHECKED_IN'),
  wrongSession('WRONG_SESSION'),
  wrongEvent('WRONG_EVENT'),
  invalid('INVALID');

  const ScanResult(this.code);
  final String code;

  static ScanResult parse(String code) => values.firstWhere(
    (s) => s.code == code,
    orElse: () => throw FormatException('Unknown scan result: $code'),
  );
}

/// checkin_scans.method. MANUAL scans carry ticketId and no qrPayload.
enum ScanMethod {
  qrScan('QR_SCAN'),
  manual('MANUAL');

  const ScanMethod(this.code);
  final String code;

  static ScanMethod parse(String code) => values.firstWhere(
    (s) => s.code == code,
    orElse: () => throw FormatException('Unknown scan method: $code'),
  );
}

String? _optionalString(Map<String, Object?> json, String key) {
  final value = json[key];
  if (value == null) return null;
  if (value is String) return value;
  throw FormatException('Expected string: $key');
}

/// A ticket stored on the device for offline check-in. The raw phone number
/// is never part of this model: only its masked form and its hash.
class OfflineTicket {
  const OfflineTicket({
    required this.id,
    required this.eventId,
    required this.sessionId,
    required this.status,
    required this.qrSecretHash,
    required this.phoneHash,
    this.checkedInAt,
    this.ticketClassName,
    this.seatLabel,
    this.maskedName,
    this.maskedPhone,
  });

  /// Parses one item of `GET /api/v1/tickets?eventId=&sessionId=` (mock
  /// contract until the Ticketing endpoint is published).
  factory OfflineTicket.fromJson(Object? value) {
    final json = jsonObject(value);
    return OfflineTicket(
      id: jsonString(json, 'id'),
      eventId: jsonString(json, 'eventId'),
      sessionId: jsonString(json, 'sessionId'),
      status: TicketStatus.parse(jsonString(json, 'status')),
      qrSecretHash: jsonString(json, 'qrSecretHash'),
      phoneHash: jsonString(json, 'customerPhoneHash'),
      checkedInAt: json['checkedInAt'] == null
          ? null
          : jsonUtc(json, 'checkedInAt'),
      ticketClassName: _optionalString(json, 'ticketClassName'),
      seatLabel: _optionalString(json, 'seatLabel'),
      maskedName: _optionalString(json, 'customerNameMasked'),
      maskedPhone: _optionalString(json, 'customerPhoneMasked'),
    );
  }

  final String id;
  final String eventId;
  final String sessionId;
  final TicketStatus status;
  final String qrSecretHash;
  final String phoneHash;
  final DateTime? checkedInAt;
  final String? ticketClassName;
  final String? seatLabel;
  final String? maskedName;
  final String? maskedPhone;
}

/// One page of the ticket download, with the session check-in window.
class TicketPage {
  const TicketPage({
    required this.tickets,
    required this.page,
    required this.total,
    required this.hasNext,
    required this.checkinOpensAt,
    required this.checkinClosesAt,
    required this.serverTime,
  });

  /// Parses the `{ data, meta }` envelope.
  factory TicketPage.fromEnvelope(Map<String, Object?> envelope) {
    final data = envelope['data'];
    final meta = jsonObject(envelope['meta']);
    final page = meta['page'];
    final total = meta['total'];
    final hasNext = meta['has_next'];
    if (data is! List<Object?> ||
        page is! int ||
        total is! int ||
        hasNext is! bool) {
      throw const FormatException('Invalid ticket page');
    }
    return TicketPage(
      tickets: data.map(OfflineTicket.fromJson).toList(),
      page: page,
      total: total,
      hasNext: hasNext,
      checkinOpensAt: jsonUtc(meta, 'checkinOpensAt'),
      checkinClosesAt: jsonUtc(meta, 'checkinClosesAt'),
      serverTime: jsonUtc(meta, 'serverTime'),
    );
  }

  final List<OfflineTicket> tickets;
  final int page;
  final int total;
  final bool hasNext;
  final DateTime checkinOpensAt;
  final DateTime checkinClosesAt;
  final DateTime serverTime;
}

/// Download state of one session on this device.
class SessionDataset {
  const SessionDataset({
    required this.eventId,
    required this.sessionId,
    required this.checkinOpensAt,
    required this.checkinClosesAt,
    required this.clockOffset,
    required this.total,
    required this.downloaded,
    required this.nextPage,
    this.completedAt,
  });

  final String eventId;
  final String sessionId;
  final DateTime checkinOpensAt;
  final DateTime checkinClosesAt;

  /// serverTime minus device time at the latest downloaded page.
  final Duration clockOffset;
  final int total;
  final int downloaded;

  /// The page to request when resuming an interrupted download.
  final int nextPage;

  /// Set only after every page committed; required before scanning.
  final DateTime? completedAt;

  bool get complete => completedAt != null;

  /// Business instant for this session: device UTC time plus clockOffset.
  DateTime nowUtc() => DateTime.now().toUtc().add(clockOffset);

  /// Whether [at] is inside the check-in window.
  bool isOpenAt(DateTime at) =>
      !at.isBefore(checkinOpensAt) && at.isBefore(checkinClosesAt);
}

/// A scan waiting to be sent in `POST /api/v1/checkin-scan-batches`.
class QueuedScan {
  const QueuedScan({
    required this.scanId,
    required this.eventId,
    required this.sessionId,
    required this.ticketId,
    required this.method,
    required this.scannedAt,
    required this.localResult,
    this.qrPayload,
  });

  final String scanId;
  final String eventId;
  final String sessionId;
  final String ticketId;
  final ScanMethod method;
  final DateTime scannedAt;

  /// The result shown on the device, for rejected-after-sync reporting.
  final ScanResult localResult;
  final String? qrPayload;

  /// Item shape of the sync batch `scans` array.
  Map<String, Object?> toJson() => {
    'scanId': scanId,
    'method': method.code,
    'qrPayload': qrPayload,
    'ticketId': ticketId,
    'scannedAt': scannedAt.toUtc().toIso8601String(),
  };
}

/// Outcome of an offline check: the result and, if found, the ticket as it
/// was before the scan (so the verdict can show class, seat, first entry).
class OfflineVerdict {
  const OfflineVerdict(this.result, this.ticket, {required this.queued});
  final ScanResult result;
  final OfflineTicket? ticket;

  /// Whether the scan was written to the sync queue.
  final bool queued;
}
