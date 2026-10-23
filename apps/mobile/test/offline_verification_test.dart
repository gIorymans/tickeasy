import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:tickeasy_scanner/core/crypto/hmac_sha256.dart';
import 'package:tickeasy_scanner/features/tickets/offline_ticket.dart';
import 'package:tickeasy_scanner/features/tickets/qr_verifier.dart';

String hex(List<int> bytes) =>
    bytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join();

void main() {
  group('SHA-256 / HMAC', () {
    test('known vectors', () {
      expect(
        Sha256.hexOf('abc'),
        'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
      );
      expect(
        Sha256.hexOf(''),
        'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      );
      expect(
        Sha256.hexOf('a' * 1000),
        '41edece42d63e8d9bf515a9ba6932e1c20cbc9f5a5d134645adb5db1b9737ea3',
      );
    });

    test('RFC 4231 case 2', () {
      expect(
        hex(
          hmacSha256(
            utf8.encode('Jefe'),
            utf8.encode('what do ya want for nothing?'),
          ),
        ),
        '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843',
      );
    });

    test('long key is hashed (RFC 4231 case 6)', () {
      expect(
        hex(
          hmacSha256(
            List.filled(131, 0xaa),
            utf8.encode(
              'Test Using Larger Than Block-Size Key - Hash Key First',
            ),
          ),
        ),
        '60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54',
      );
    });
  });

  const key = 'secret-key';
  const ticketId = 't-1';
  final opens = DateTime.utc(2026, 10, 22, 10);
  final closes = DateTime.utc(2026, 10, 22, 15);
  final now = DateTime.utc(2026, 10, 22, 12, 0, 10);
  final step = QrVerifier.stepAt(now);

  OfflineTicket ticket({
    TicketStatus status = TicketStatus.valid,
    String eventId = 'e-1',
    String sessionId = 's-1',
  }) => OfflineTicket(
    id: ticketId,
    eventId: eventId,
    sessionId: sessionId,
    status: status,
    qrSecretHash: key,
    phoneHash: 'h',
  );

  QrPayload qrAt(int s, {String k = key}) =>
      QrPayload(ticketId, s, QrVerifier.sign(k, ticketId, s));

  ScanResult decide({
    OfflineTicket? t,
    QrPayload? qr,
    DateTime? at,
    ScanMethod method = ScanMethod.qrScan,
  }) => QrVerifier.decide(
    ticket: t,
    qr: qr,
    method: method,
    eventId: 'e-1',
    sessionId: 's-1',
    scannedAt: at ?? now,
    checkinOpensAt: opens,
    checkinClosesAt: closes,
  );

  group('QR signature', () {
    test('payload round trip', () {
      final raw = '$ticketId.$step.${QrVerifier.sign(key, ticketId, step)}';
      final parsed = QrPayload.tryParse(raw);
      expect(parsed?.step, step);
      expect(QrPayload.tryParse('bad'), isNull);
      expect(QrPayload.tryParse('a.x.b'), isNull);
    });

    test('accepts steps within one of now, rejects beyond', () {
      for (final d in [-1, 0, 1]) {
        expect(QrVerifier.verify(qrAt(step + d), key, now), isTrue);
      }
      expect(QrVerifier.verify(qrAt(step + 2), key, now), isFalse);
      expect(QrVerifier.verify(qrAt(step - 2), key, now), isFalse);
    });

    test('rejects wrong key and tampered step', () {
      expect(QrVerifier.verify(qrAt(step, k: 'other'), key, now), isFalse);
      final good = qrAt(step);
      expect(
        QrVerifier.verify(
          QrPayload(ticketId, step + 1, good.signature),
          key,
          now,
        ),
        isFalse,
      );
    });
  });

  group('result order matches server', () {
    final good = qrAt(step);

    test('outside window is INVALID before anything else', () {
      expect(
        decide(
          t: ticket(status: TicketStatus.checkedIn),
          qr: good,
          at: closes,
        ),
        ScanResult.invalid,
      );
      expect(
        decide(
          t: ticket(eventId: 'other'),
          qr: good,
          at: opens.subtract(const Duration(seconds: 1)),
        ),
        ScanResult.invalid,
      );
    });

    test('missing ticket and bad signature are INVALID', () {
      expect(decide(t: null, qr: good), ScanResult.invalid);
      expect(
        decide(
          t: ticket(eventId: 'other'),
          qr: qrAt(step + 2),
        ),
        ScanResult.invalid,
      );
    });

    test('VOIDED beats wrong event', () {
      expect(
        decide(
          t: ticket(status: TicketStatus.voided, eventId: 'x'),
          qr: good,
        ),
        ScanResult.invalid,
      );
    });

    test('WRONG_EVENT before WRONG_SESSION before status', () {
      expect(
        decide(
          t: ticket(
            eventId: 'x',
            sessionId: 'y',
            status: TicketStatus.checkedIn,
          ),
          qr: good,
        ),
        ScanResult.wrongEvent,
      );
      expect(
        decide(
          t: ticket(sessionId: 'y', status: TicketStatus.checkedIn),
          qr: good,
        ),
        ScanResult.wrongSession,
      );
    });

    test('CHECKED_IN, VALID, CANCELLATION_PENDING', () {
      expect(
        decide(
          t: ticket(status: TicketStatus.checkedIn),
          qr: good,
        ),
        ScanResult.alreadyCheckedIn,
      );
      expect(decide(t: ticket(), qr: good), ScanResult.accepted);
      expect(
        decide(
          t: ticket(status: TicketStatus.cancellationPending),
          qr: good,
        ),
        ScanResult.invalid,
      );
    });

    test('MANUAL skips signature', () {
      expect(
        decide(t: ticket(), method: ScanMethod.manual),
        ScanResult.accepted,
      );
      expect(
        decide(t: ticket(), method: ScanMethod.qrScan),
        ScanResult.invalid,
      );
    });

    test('verification is well under 1 second (NFR04)', () {
      final watch = Stopwatch()..start();
      for (var i = 0; i < 100; i++) {
        decide(t: ticket(), qr: good);
      }
      expect(watch.elapsedMilliseconds / 100, lessThan(50));
    });
  });

  test('phone hash ignores formatting', () {
    expect(
      QrVerifier.phoneHash('090 123-4567'),
      QrVerifier.phoneHash('0901234567'),
    );
  });
}
