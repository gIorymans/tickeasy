import '../../core/app_failure.dart';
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

/// The Ticketing endpoint is not wired to the Gateway yet; fail explicitly.
class UnconfiguredTicketRepository implements TicketRepository {
  @override
  Future<TicketPage> fetchPage({
    required String eventId,
    required String sessionId,
    required int page,
  }) async => throw const AppFailure(FailureKind.configuration);
}
