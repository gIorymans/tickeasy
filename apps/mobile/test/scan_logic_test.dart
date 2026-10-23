import 'package:flutter_test/flutter_test.dart';
import 'package:tickeasy_scanner/features/scan/scan_logic.dart';
import 'package:tickeasy_scanner/features/tickets/offline_ticket.dart';

void main() {
  group('qrFrameStep', () {
    test('cycles 1..4 every 30 seconds from the epoch step', () {
      final base = DateTime.fromMillisecondsSinceEpoch(0, isUtc: true);
      expect(qrFrameStep(base), 1);
      expect(qrFrameStep(base.add(const Duration(seconds: 29))), 1);
      expect(qrFrameStep(base.add(const Duration(seconds: 30))), 2);
      expect(qrFrameStep(base.add(const Duration(seconds: 60))), 3);
      expect(qrFrameStep(base.add(const Duration(seconds: 90))), 4);
      expect(qrFrameStep(base.add(const Duration(seconds: 120))), 1);
    });

    test('matches (floor(ms / 30000) mod 4) + 1', () {
      final at = DateTime.utc(2026, 10, 22, 12, 0, 45);
      final step = at.millisecondsSinceEpoch ~/ 30000;
      expect(qrFrameStep(at), step % 4 + 1);
    });
  });

  group('RecentAcceptGuard', () {
    final t0 = DateTime.utc(2026, 10, 22, 12);

    test('suppresses the same ticket for 10 seconds only', () {
      final guard = RecentAcceptGuard()..remember('t-1', t0);
      expect(
        guard.suppresses('t-1', t0.add(const Duration(seconds: 9))),
        isTrue,
      );
      expect(
        guard.suppresses('t-2', t0.add(const Duration(seconds: 1))),
        isFalse,
      );
      expect(
        guard.suppresses('t-1', t0.add(const Duration(seconds: 10))),
        isFalse,
      );
    });

    test('does not suppress unknown tickets', () {
      expect(RecentAcceptGuard().suppresses('t-1', t0), isFalse);
    });
  });

  group('verdictGroupOf', () {
    test('maps five results into three gate actions', () {
      expect(verdictGroupOf(ScanResult.accepted), VerdictGroup.admit);
      expect(verdictGroupOf(ScanResult.alreadyCheckedIn), VerdictGroup.stop);
      expect(verdictGroupOf(ScanResult.invalid), VerdictGroup.stop);
      expect(verdictGroupOf(ScanResult.wrongSession), VerdictGroup.redirect);
      expect(verdictGroupOf(ScanResult.wrongEvent), VerdictGroup.redirect);
    });
  });

  test('classAndSeat omits the seat for general admission', () {
    const ga = ScanVerdict(
      result: ScanResult.accepted,
      onDevice: false,
      ticketClassName: 'GA',
    );
    const seated = ScanVerdict(
      result: ScanResult.accepted,
      onDevice: true,
      ticketClassName: 'VIP',
      seatLabel: 'A12',
    );
    expect(ga.classAndSeat, 'GA');
    expect(seated.classAndSeat, 'VIP · A12');
  });
}
