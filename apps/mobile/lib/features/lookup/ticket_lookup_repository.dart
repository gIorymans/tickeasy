import '../../core/app_failure.dart';
import '../tickets/offline_ticket.dart';

/// Online search of tickets by buyer name or order code (FR32).
/// Mock contract until the Ticketing endpoint is published:
/// `GET /api/v1/tickets/search?eventId=&sessionId=&q=` returning `{ data, meta }`
/// with items shaped like the offline ticket download.
abstract interface class TicketLookupRepository {
  /// Throws [AppFailure] with [FailureKind.network] when offline.
  Future<List<OfflineTicket>> search({
    required String eventId,
    required String sessionId,
    required String query,
  });
}

/// The search endpoint is not wired to the Gateway yet; fail explicitly.
class UnconfiguredTicketLookupRepository implements TicketLookupRepository {
  @override
  Future<List<OfflineTicket>> search({
    required String eventId,
    required String sessionId,
    required String query,
  }) async => throw const AppFailure(FailureKind.configuration);
}
