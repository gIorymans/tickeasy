import '../../core/app_failure.dart';
import '../../core/gateway_client.dart';
import '../../core/json_value.dart';
import '../tickets/offline_ticket.dart';

/// Online search of tickets by buyer name or order code (FR32).
/// Results are shaped like the items of the offline ticket download.
abstract interface class TicketLookupRepository {
  /// Throws [AppFailure] with [FailureKind.network] when offline.
  Future<List<OfflineTicket>> search({
    required String eventId,
    required String sessionId,
    required String query,
  });
}

/// `GET /api/v1/tickets/search`.
class GatewayTicketLookupRepository implements TicketLookupRepository {
  GatewayTicketLookupRepository(this._client);
  final GatewayClient _client;

  @override
  Future<List<OfflineTicket>> search({
    required String eventId,
    required String sessionId,
    required String query,
  }) => _client.call('GET', '/api/v1/tickets/search', (envelope) {
    final content = jsonObject(envelope['data'])['content'];
    if (content is! List<Object?>) {
      throw const FormatException('Invalid search result');
    }
    return content.map(OfflineTicket.fromJson).toList();
  }, query: {'eventId': eventId, 'sessionId': sessionId, 'q': query.trim()});
}
