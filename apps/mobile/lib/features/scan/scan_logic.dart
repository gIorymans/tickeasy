import '../tickets/offline_ticket.dart';
import '../tickets/qr_verifier.dart';

/// The three gate actions the five scan results collapse into.
enum VerdictGroup { admit, stop, redirect }

VerdictGroup verdictGroupOf(ScanResult result) => switch (result) {
  ScanResult.accepted => VerdictGroup.admit,
  ScanResult.alreadyCheckedIn || ScanResult.invalid => VerdictGroup.stop,
  ScanResult.wrongSession || ScanResult.wrongEvent => VerdictGroup.redirect,
};

/// Frame colour index (1 to 4) the buyer's wallet shows at [at]:
/// `(step mod 4) + 1` with `step = floor(at / 30 s)`, same as the Web App.
int qrFrameStep(DateTime at) => QrVerifier.stepAt(at) % 4 + 1;

/// Ignores the same ticket for 10 seconds after it was accepted on this
/// device, so a code still in front of the camera is not re-submitted.
class RecentAcceptGuard {
  static const window = Duration(seconds: 10);
  final _accepted = <String, DateTime>{};

  void remember(String ticketId, DateTime at) => _accepted[ticketId] = at;

  bool suppresses(String ticketId, DateTime at) {
    _accepted.removeWhere((_, t) => !at.isBefore(t.add(window)));
    return _accepted.containsKey(ticketId);
  }
}

/// A scan outcome ready to render, from the server or from device data.
class ScanVerdict {
  const ScanVerdict({
    required this.result,
    required this.onDevice,
    this.ticketClassName,
    this.seatLabel,
    this.maskedName,
    this.firstCheckedInAt,
  });

  final ScanResult result;

  /// True when decided from device data (shown as "checked on device").
  final bool onDevice;
  final String? ticketClassName;
  final String? seatLabel;
  final String? maskedName;
  final DateTime? firstCheckedInAt;

  VerdictGroup get group => verdictGroupOf(result);

  /// "VIP · A12", or only the class for general admission.
  String? get classAndSeat {
    final parts = [ticketClassName, seatLabel].whereType<String>();
    return parts.isEmpty ? null : parts.join(' · ');
  }
}
