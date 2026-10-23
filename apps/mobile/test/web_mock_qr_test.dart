import 'package:flutter_test/flutter_test.dart';
import 'package:tickeasy_scanner/data/mock/checker_fixtures.dart';
import 'package:tickeasy_scanner/features/tickets/qr_verifier.dart';

void main() {
  test('Web App mock ticket signs the same QR payload', () {
    const id = 'b7f1c2a0-0002-4d1e-9a10-000000000001';
    final key = webMockQrKey(id);
    expect(
      key,
      'bW9jay1xci1rZXk6YjdmMWMyYTAtMDAwMi00ZDFlLTlhMTAtMDAwMDAwMDAwMDAxOjE2NjQ0ODY2MTc=',
    );
    // Signature computed by the Web App code path (Node HMAC-SHA256, base64url).
    expect(
      QrVerifier.sign(key, id, 12345),
      'GV2NNregKM82G8PJag83Ry_b6Ais19wIgItpEsqgXq0',
    );
  });
}
