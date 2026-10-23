import 'dart:convert';

import '../../core/crypto/hmac_sha256.dart';
import 'offline_ticket.dart';

/// Parsed `{ticketId}.{step}.{signature}` payload (dynamic-qr-flow.md 1.2).
class QrPayload {
  const QrPayload(this.ticketId, this.step, this.signature);
  final String ticketId;
  final int step;
  final String signature;

  /// Returns null for anything that is not a well-formed Tickeasy QR.
  static QrPayload? tryParse(String raw) {
    final parts = raw.trim().split('.');
    if (parts.length != 3 || parts[0].isEmpty || parts[2].isEmpty) return null;
    final step = int.tryParse(parts[1]);
    if (step == null) return null;
    return QrPayload(parts[0], step, parts[2]);
  }
}

/// Offline QR verification using the same formula as Web App and server.
abstract final class QrVerifier {
  static const stepSeconds = 30;

  /// Step of the dynamic code at a business instant.
  static int stepAt(DateTime at) =>
      at.millisecondsSinceEpoch ~/ (stepSeconds * 1000);

  /// HMAC-SHA256(qrKey, ticketId + step), base64url without padding.
  static String sign(String qrKey, String ticketId, int step) => base64UrlNoPad(
    hmacSha256(utf8.encode(qrKey), utf8.encode('$ticketId$step')),
  );

  /// True when the signature matches and the step is within one of [at].
  static bool verify(QrPayload qr, String qrKey, DateTime at) {
    if ((qr.step - stepAt(at)).abs() > 1) return false;
    return constantTimeEquals(sign(qrKey, qr.ticketId, qr.step), qr.signature);
  }

  /// Decides the result in the server order (online/offline-checkin-flow):
  /// outside window, missing ticket, bad signature/step or VOIDED: INVALID;
  /// then WRONG_EVENT; WRONG_SESSION; CHECKED_IN: ALREADY_CHECKED_IN;
  /// VALID: ACCEPTED. [qr] is ignored for MANUAL check-ins (no signature).
  /// CANCELLATION_PENDING is not VALID and is treated as INVALID.
  static ScanResult decide({
    required OfflineTicket? ticket,
    required QrPayload? qr,
    required ScanMethod method,
    required String eventId,
    required String sessionId,
    required DateTime scannedAt,
    required DateTime checkinOpensAt,
    required DateTime checkinClosesAt,
  }) {
    final inWindow =
        !scannedAt.isBefore(checkinOpensAt) &&
        scannedAt.isBefore(checkinClosesAt);
    if (!inWindow || ticket == null) return ScanResult.invalid;
    if (method == ScanMethod.qrScan &&
        (qr == null || !verify(qr, ticket.qrSecretHash, scannedAt))) {
      return ScanResult.invalid;
    }
    if (ticket.status == TicketStatus.voided) return ScanResult.invalid;
    if (ticket.eventId != eventId) return ScanResult.wrongEvent;
    if (ticket.sessionId != sessionId) return ScanResult.wrongSession;
    return switch (ticket.status) {
      TicketStatus.checkedIn => ScanResult.alreadyCheckedIn,
      TicketStatus.valid => ScanResult.accepted,
      TicketStatus.cancellationPending ||
      TicketStatus.voided => ScanResult.invalid,
    };
  }

  /// Phone hash for manual lookup: SHA-256 hex of the digits only. Must match
  /// the server customerPhoneHash (assumed formula, not fixed by the docs).
  static String phoneHash(String phone) =>
      Sha256.hexOf(phone.replaceAll(RegExp(r'\D'), ''));
}
