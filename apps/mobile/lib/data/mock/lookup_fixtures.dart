import '../../core/app_config.dart';
import '../../core/app_failure.dart';
import '../../features/lookup/ticket_lookup_repository.dart';
import '../../features/tickets/offline_ticket.dart';
import 'checker_fixtures.dart';

/// Debug-only online search over the same synthetic tickets as the download.
/// Matches the masked name or the mock order code `TE` + 6 digits.
class MockTicketLookupRepository implements TicketLookupRepository {
  static const _total = 1200;

  @override
  Future<List<OfflineTicket>> search({
    required String eventId,
    required String sessionId,
    required String query,
  }) async {
    if (!AppConfig.useMock) throw StateError('Mock fixtures are debug-only');
    await Future<void>.delayed(const Duration(milliseconds: 400));
    final needle = query.trim().toLowerCase();
    final envelope = <String, Object?>{
      'data': [
        for (var i = 0; i < _total; i++)
          if (_matches(mockTicketJson(eventId, sessionId, i), i, needle))
            mockTicketJson(eventId, sessionId, i),
      ],
      'meta': {'page': 0, 'page_size': 50, 'total': null, 'has_next': false},
    };
    final data = envelope['data'];
    if (data is! List<Object?>) throw const AppFailure(FailureKind.malformed);
    try {
      return data.take(50).map(OfflineTicket.fromJson).toList();
    } on FormatException {
      throw const AppFailure(FailureKind.malformed);
    }
  }

  bool _matches(Map<String, Object?> json, int i, String needle) {
    if (needle.isEmpty) return false;
    final order = 'te${(i ~/ 2).toString().padLeft(6, '0')}';
    final name = json['customerNameMasked'];
    return order == needle ||
        (name is String && name.toLowerCase().contains(needle));
  }
}
