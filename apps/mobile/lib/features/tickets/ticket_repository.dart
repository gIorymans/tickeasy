import '../../core/app_failure.dart';
import '../../core/gateway_client.dart';
import 'offline_ticket.dart';

/// Remote source of the offline ticket dataset
/// (`GET /api/v1/tickets?eventId=&sessionId=&page=&page_size=`).
abstract interface class TicketRepository {
  static const pageSize = 500;

  /// Fetches one page. Throws [AppFailure] with [FailureKind.network] when
  /// offline (the caller keeps committed pages and offers "resume"), or
  /// [FailureKind.checkinAccessDenied] on CHECKIN_ACCESS_DENIED.
  Future<TicketPage> fetchPage({
    required String eventId,
    required String sessionId,
    required int page,
  });
}

/// Paged ticket download of Ticketing Service.
class GatewayTicketRepository implements TicketRepository {
  GatewayTicketRepository(this._client);
  final GatewayClient _client;

  @override
  Future<TicketPage> fetchPage({
    required String eventId,
    required String sessionId,
    required int page,
  }) => _client.call(
    'GET',
    '/api/v1/tickets',
    TicketPage.fromEnvelope,
    query: {
      'eventId': eventId,
      'sessionId': sessionId,
      'page': '$page',
      'page_size': '${TicketRepository.pageSize}',
    },
  );
}
