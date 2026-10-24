import 'dart:convert';

import '../../core/app_config.dart';
import '../../core/app_failure.dart';
import '../../core/gate_clock.dart';
import '../../core/json_value.dart';
import '../../features/account/account_repository.dart';
import '../../features/auth/auth_repository.dart';
import '../../features/auth/session.dart';
import '../../features/events/assigned_event.dart';
import '../../features/events/event_cache.dart';
import '../../features/events/event_repository.dart';
import '../../features/sync/sync_models.dart';
import '../../features/sync/sync_repository.dart';
import '../../features/tickets/offline_ticket.dart';
import '../../features/tickets/qr_verifier.dart';
import '../../features/tickets/ticket_repository.dart';

void _requireMock() {
  if (!AppConfig.useMock) throw StateError('Mock fixtures are debug-only');
}

String _activeScenario = AppConfig.mockScenario;

/// Selects a fixture through the attached debug VM without reinstalling the app.
/// This never enables mock mode; USE_MOCK must already be true in a debug build.
/// Hot restart resets this non-persisted override to the build-time scenario.
void setMockScenarioForDebug(String scenario) {
  _requireMock();
  const scenarios = {
    'normal',
    'empty',
    'offline',
    'offline-empty',
    'event-error',
    'expired',
    'revoked',
    'download-drop',
    'checkin-denied',
  };
  if (!scenarios.contains(scenario)) {
    throw ArgumentError.value(scenario, 'scenario', 'Unknown mock scenario');
  }
  _activeScenario = scenario;
}

Map<String, Object?> _errorFixture(String code) => {
  'error': {'code': code, 'message': code, 'details': <Object?>[]},
};

AppFailure _mockFailure(String code) {
  final envelope = _errorFixture(code);
  final parsedCode = jsonString(jsonObject(envelope['error']), 'code');
  return AppFailure(switch (parsedCode) {
    'AUTH_INVALID_CREDENTIALS' => FailureKind.invalidCredentials,
    'AUTH_ACCOUNT_LOCKED' => FailureKind.accountLocked,
    'AUTH_SESSION_REVOKED' => FailureKind.revoked,
    'NETWORK_UNAVAILABLE' => FailureKind.network,
    _ => FailureKind.unavailable,
  });
}

String _token(DateTime expiresAt) {
  final header = base64Url
      .encode(utf8.encode(jsonEncode({'alg': 'HS256', 'typ': 'JWT'})))
      .replaceAll('=', '');
  final claims = base64Url
      .encode(
        utf8.encode(
          jsonEncode({
            'sub': 'c7dca111-911e-4cc4-b3db-fb7d97a9d001',
            'role': 'TICKET_CHECKER',
            'exp': expiresAt.millisecondsSinceEpoch ~/ 1000,
          }),
        ),
      )
      .replaceAll('=', '');
  return '$header.$claims.debug-fixture';
}

/// Debug-only Identity fixture using the same token-pair data as the real service.
class MockAuthRepository implements AuthRepository {
  MockAuthRepository(this.clock);
  final GateClock clock;

  @override
  Future<Session> login(String email, String password) async {
    _requireMock();
    await Future<void>.delayed(const Duration(milliseconds: 700));
    if (email == 'locked@tickeasy.test') {
      throw _mockFailure('AUTH_ACCOUNT_LOCKED');
    }
    if (email == 'offline@tickeasy.test') {
      throw _mockFailure('NETWORK_UNAVAILABLE');
    }
    if (email != 'checker@tickeasy.test' || password != 'Tickeasy123') {
      throw _mockFailure('AUTH_INVALID_CREDENTIALS');
    }
    final lifetime = _activeScenario == 'expired'
        ? const Duration(seconds: 15)
        : const Duration(hours: 8);
    final response = <String, Object?>{
      'data': {
        'accessToken': _token(clock.nowUtc().add(lifetime)),
        'refreshToken': _token(clock.nowUtc().add(const Duration(days: 7))),
      },
      'meta': {'serverTime': clock.nowUtc().toIso8601String()},
    };
    return Session.fromJson(jsonObject(response['data']));
  }

  @override
  Future<Session> refresh(Session session) async {
    _requireMock();
    await Future<void>.delayed(const Duration(milliseconds: 100));
    if (_activeScenario == 'revoked') {
      throw _mockFailure('AUTH_SESSION_REVOKED');
    }
    if (_activeScenario == 'offline' || _activeScenario == 'offline-empty') {
      throw _mockFailure('NETWORK_UNAVAILABLE');
    }
    if (_activeScenario == 'expired' &&
        session.expiresAt.difference(clock.nowUtc()) >
            const Duration(seconds: 15)) {
      return Session(
        accessToken: _token(clock.nowUtc().add(const Duration(seconds: 15))),
        refreshToken: session.refreshToken,
      );
    }
    return session;
  }

  @override
  void dispose() {}
}

Map<String, Object?> _session(
  String id,
  DateTime start, {
  String status = 'SCHEDULED',
  DateTime? closesAt,
}) => {
  '_id': id,
  'startsAt': start.toIso8601String(),
  'endsAt': start.add(const Duration(hours: 3)).toIso8601String(),
  'checkinOpensAt': start.subtract(const Duration(hours: 2)).toIso8601String(),
  'checkinClosesAt': (closesAt ?? start.add(const Duration(hours: 5)))
      .toIso8601String(),
  'status': status,
};

Map<String, Object?> _event(
  String id,
  String vi,
  String en,
  String venueVi,
  String venueEn,
  List<Map<String, Object?>> sessions, {
  bool allowed = true,
  String status = 'PUBLISHED',
}) => {
  '_id': id,
  'name': {'vi': vi, 'en': en},
  'venue': {
    'name': {'vi': venueVi, 'en': venueEn},
  },
  'status': status,
  'canCheckin': allowed,
  'sessions': sessions,
};

/// Synthetic Catalog-shaped data, including denied, cancelled and closed cases.
Map<String, Object?> eventListFixture(GateClock clock) {
  _requireMock();
  final day = clock.venueDay(clock.nowUtc());
  final evening = day.add(const Duration(hours: 12, minutes: 30));
  final future = evening.add(const Duration(days: 2));
  return {
    'data': [
      _event(
        '690000000000000000000001',
        'Đêm nhạc Trịnh Công Sơn · Một cõi đi về',
        'Trinh Cong Son concert · A place to return',
        'Nhà hát Hòa Bình',
        'Hoa Binh Theater',
        [
          _session('690000000000000000001001', evening),
          _session(
            '690000000000000000001002',
            evening.add(const Duration(hours: 2)),
          ),
        ],
      ),
      _event(
        '690000000000000000000002',
        'Hòa nhạc mùa thu: Những giai điệu Việt Nam qua các thế hệ cùng dàn nhạc giao hưởng và những giọng ca được yêu mến tại Sài Gòn',
        'Autumn concert: Vietnamese melodies through generations with the symphony orchestra and beloved voices of Saigon',
        'Nhà thi đấu Phú Thọ',
        'Phu Tho Indoor Stadium',
        [
          _session(
            '690000000000000000002001',
            evening.add(const Duration(minutes: 30)),
          ),
        ],
      ),
      _event(
        '690000000000000000000003',
        'Kịch Lưu Quang Vũ · Hồn Trương Ba, da hàng thịt',
        'Luu Quang Vu theatre · The soul of Truong Ba',
        'Nhà hát Thành phố',
        'Ho Chi Minh City Opera House',
        [_session('690000000000000000003001', future)],
      ),
      _event(
        '690000000000000000000004',
        'Sự kiện ngoài phạm vi được gán',
        'Unassigned event',
        'Nhà hát Thành phố',
        'City Opera House',
        [_session('690000000000000000004001', evening)],
        allowed: false,
      ),
      _event(
        '690000000000000000000005',
        'Suất đã đóng soát vé',
        'Closed session',
        'Nhà hát Hòa Bình',
        'Hoa Binh Theater',
        [
          _session(
            '690000000000000000005001',
            evening,
            closesAt: clock.nowUtc().subtract(const Duration(minutes: 1)),
          ),
        ],
      ),
      _event(
        '690000000000000000000006',
        'Suất đã hủy',
        'Cancelled session',
        'Nhà hát Hòa Bình',
        'Hoa Binh Theater',
        [_session('690000000000000000006001', future, status: 'CANCELLED')],
      ),
    ],
    'meta': {
      'total': 6,
      'page': 0,
      'page_size': 20,
      'has_next': false,
      'serverTime': clock.nowUtc().toIso8601String(),
    },
  };
}

/// Simulates complete ticket datasets strictly in the separate mock database.
/// No production event fetch is ever allowed to create a dataset marker.
class MockEventRepository implements EventRepository {
  MockEventRepository(this.clock, this.cache, this.accountId);
  final GateClock clock;
  final EventCache cache;
  final String accountId;

  @override
  Future<List<AssignedEvent>> fetchAssignedEvents() async {
    _requireMock();
    await Future<void>.delayed(const Duration(milliseconds: 550));
    if (_activeScenario == 'offline' || _activeScenario == 'offline-empty') {
      if (_activeScenario == 'offline-empty') {
        await cache.clear(accountId);
      }
      throw _mockFailure('NETWORK_UNAVAILABLE');
    }
    if (_activeScenario == 'event-error') {
      throw _mockFailure('SERVICE_UNAVAILABLE');
    }
    if (_activeScenario == 'empty') return [];
    final envelope = eventListFixture(clock);
    final data = envelope['data'];
    if (data is! List<Object?>) throw const AppFailure(FailureKind.malformed);
    final events = data.map(AssignedEvent.fromJson).toList();
    return events;
  }
}

/// Synthetic ticket of a mock session. The mock QR key is derived from the
/// ticket ID so a debug harness can sign matching payloads.
Map<String, Object?> mockTicketJson(String eventId, String sessionId, int i) {
  final suffix = i.toString().padLeft(12, '0');
  final id =
      '7c1e${sessionId.substring(sessionId.length - 4)}-0000-4000-8000-$suffix';
  final phone = '0901${(234000 + i % 1000).toString()}';
  final vip = i % 5 == 0;
  return {
    'id': id,
    'eventId': eventId,
    'sessionId': sessionId,
    'status': i % 97 == 0 ? 'CHECKED_IN' : (i % 211 == 0 ? 'VOIDED' : 'VALID'),
    'qrSecretHash': 'mock-qr-key-$id',
    'checkedInAt': null,
    'ticketClassName': vip ? 'VIP' : 'GA',
    'seatLabel': vip ? 'A${i ~/ 5 + 1}' : null,
    'customerNameMasked': 'N*** V. ${String.fromCharCode(65 + i % 26)}',
    'customerPhoneMasked': '090****${phone.substring(phone.length - 3)}',
    'customerPhoneHash': QrVerifier.phoneHash(phone),
  };
}

/// Session of the mock event that also carries the Web App's mock tickets.
const webTicketSessionId = '690000000000000000001001';

/// Tickets from the Web App mock wallet (apps/web/src/mocks/tickets.mock.ts),
/// so a QR code shown on the Web App scans as valid here.
const _webTickets = [
  (
    id: 'b7f1c2a0-0002-4d1e-9a10-000000000001',
    ticketClass: 'VIP',
    seat: 'Khu A · F12',
    name: 'N*** V. An',
    phone: '0901234567',
  ),
];

/// FNV-1a 32-bit, the `mockHash` of the Web App mocks.
int _webMockHash(String value) {
  var hash = 0x811c9dc5;
  for (final unit in value.codeUnits) {
    hash ^= unit;
    hash = (hash * 0x01000193) & 0xffffffff;
  }
  return hash;
}

/// QR key the Web App mock hands out: `btoa("mock-qr-key:{id}:{mockHash(id)}")`.
String webMockQrKey(String ticketId) => base64.encode(
  utf8.encode('mock-qr-key:$ticketId:${_webMockHash(ticketId)}'),
);

List<Map<String, Object?>> _webTicketJson(String eventId, String sessionId) => [
  if (sessionId == webTicketSessionId)
    for (final t in _webTickets)
      {
        'id': t.id,
        'eventId': eventId,
        'sessionId': sessionId,
        'status': 'VALID',
        'qrSecretHash': webMockQrKey(t.id),
        'checkedInAt': null,
        'ticketClassName': t.ticketClass,
        'seatLabel': t.seat,
        'customerNameMasked': t.name,
        'customerPhoneMasked':
            '${t.phone.substring(0, 3)}****${t.phone.substring(7)}',
        'customerPhoneHash': QrVerifier.phoneHash(t.phone),
      },
];

/// Debug-only paged ticket download in the `{ data, meta }` envelope.
class MockTicketRepository implements TicketRepository {
  MockTicketRepository(this.clock);
  final GateClock clock;
  static const _total = 1200;
  bool _dropped = false;

  @override
  Future<TicketPage> fetchPage({
    required String eventId,
    required String sessionId,
    required int page,
  }) async {
    _requireMock();
    await Future<void>.delayed(const Duration(milliseconds: 400));
    if (_activeScenario == 'offline' || _activeScenario == 'offline-empty') {
      throw _mockFailure('NETWORK_UNAVAILABLE');
    }
    if (_activeScenario == 'checkin-denied') {
      throw const AppFailure(FailureKind.checkinAccessDenied);
    }
    if (_activeScenario == 'download-drop' && page == 1 && !_dropped) {
      _dropped = true;
      throw _mockFailure('NETWORK_UNAVAILABLE');
    }
    final events = eventListFixture(clock)['data'];
    if (events is! List<Object?>) throw const AppFailure(FailureKind.malformed);
    final session = events
        .map(AssignedEvent.fromJson)
        .expand((e) => e.sessions)
        .where((s) => s.id == sessionId)
        .firstOrNull;
    if (session == null) throw const AppFailure(FailureKind.unavailable);
    const size = TicketRepository.pageSize;
    final web = _webTicketJson(eventId, sessionId);
    final total = _total + web.length;
    final start = page * size;
    final end = (start + size).clamp(0, total);
    final envelope = <String, Object?>{
      'data': [
        for (var i = start; i < end; i++)
          i < _total ? mockTicketJson(eventId, sessionId, i) : web[i - _total],
      ],
      'meta': {
        'total': total,
        'page': page,
        'page_size': size,
        'has_next': end < total,
        'checkinOpensAt': session.checkinOpensAt.toIso8601String(),
        'checkinClosesAt': session.checkinClosesAt.toIso8601String(),
        'serverTime': clock.nowUtc().toIso8601String(),
      },
    };
    try {
      return TicketPage.fromEnvelope(envelope);
    } on FormatException {
      throw const AppFailure(FailureKind.malformed);
    }
  }
}

/// Debug-only sync endpoint. Tickets whose ID ends in 7 were "already used
/// on another device" three minutes earlier, to exercise First-Scan Wins.
class MockSyncRepository implements SyncRepository {
  @override
  Future<SyncBatchResult> submitBatch({
    required String syncBatchId,
    required String eventId,
    required String sessionId,
    required List<QueuedScan> scans,
  }) async {
    _requireMock();
    await Future<void>.delayed(const Duration(milliseconds: 500));
    if (_activeScenario == 'offline' || _activeScenario == 'offline-empty') {
      throw _mockFailure('NETWORK_UNAVAILABLE');
    }
    final envelope = <String, Object?>{
      'data': {
        'syncBatchId': syncBatchId,
        'accessRevoked': _activeScenario == 'checkin-denied',
        'results': [
          for (final scan in scans)
            if (scan.ticketId.endsWith('7'))
              {
                'scanId': scan.scanId,
                'result': 'ALREADY_CHECKED_IN',
                'checkedInAt': scan.scannedAt
                    .subtract(const Duration(minutes: 3))
                    .toIso8601String(),
              }
            else
              {
                'scanId': scan.scanId,
                'result': scan.localResult.code,
                'checkedInAt': scan.localResult == ScanResult.accepted
                    ? scan.scannedAt.toIso8601String()
                    : null,
              },
        ],
      },
      'meta': <String, Object?>{},
    };
    try {
      return SyncBatchResult.fromEnvelope(envelope);
    } on FormatException {
      throw const AppFailure(FailureKind.malformed);
    }
  }
}

/// Debug-only profile of the fixture checker account.
class MockAccountRepository implements AccountRepository {
  @override
  Future<AccountProfile> fetchProfile() async {
    _requireMock();
    await Future<void>.delayed(const Duration(milliseconds: 300));
    if (_activeScenario == 'offline' || _activeScenario == 'offline-empty') {
      throw _mockFailure('NETWORK_UNAVAILABLE');
    }
    final envelope = <String, Object?>{
      'data': {
        'fullName': 'Trần Minh Khoa',
        'email': 'checker@tickeasy.test',
        'organizationName': 'Saigon Live Entertainment',
      },
      'meta': <String, Object?>{},
    };
    try {
      return AccountProfile.fromJson(envelope['data']);
    } on FormatException {
      throw const AppFailure(FailureKind.malformed);
    }
  }
}
