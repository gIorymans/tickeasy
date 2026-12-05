import '../../core/app_failure.dart';
import '../../core/gateway_client.dart';
import '../../core/json_value.dart';
import 'assigned_event.dart';

abstract interface class EventRepository {
  /// Returns only the server-authorized event projection, or a safe failure.
  Future<List<AssignedEvent>> fetchAssignedEvents();
}

/// `GET /api/v1/accounts/me/checkin-events` and the sessions of each event.
class GatewayEventRepository implements EventRepository {
  GatewayEventRepository(this._client);
  final GatewayClient _client;

  static const _path = '/api/v1/accounts/me/checkin-events';

  /// Events in other states are never offered for check-in, so their sessions
  /// are not requested.
  static const _listed = {'APPROVED', 'PUBLISHED', 'COMPLETED'};

  @override
  Future<List<AssignedEvent>> fetchAssignedEvents() async {
    final events = await _client.call('GET', _path, (envelope) {
      final data = envelope['data'];
      if (data is! List<Object?>) throw const FormatException('Invalid events');
      return data.map(jsonObject).toList();
    });
    final loaded = await Future.wait(
      events.where((e) => _listed.contains(e['status'])).map(_withSessions),
    );
    return loaded.nonNulls.toList();
  }

  /// Null when the assignment or the event disappeared between the two calls.
  Future<AssignedEvent?> _withSessions(Map<String, Object?> event) async {
    try {
      return await _client.call(
        'GET',
        '$_path/${jsonString(event, 'id')}/sessions',
        (envelope) => assignedEventFromGateway(
          event,
          jsonObject(envelope['data'])['sessions'],
        ),
      );
    } on AppFailure catch (error) {
      if (error.kind == FailureKind.checkinAccessDenied) return null;
      rethrow;
    }
  }
}

/// Maps one `CheckinEventResponse` and its sessions to the app model. Catalog
/// text may lack English and an event may lack a venue name.
AssignedEvent assignedEventFromGateway(
  Map<String, Object?> event,
  Object? sessions,
) {
  if (sessions is! List<Object?>) {
    throw const FormatException('Invalid sessions');
  }
  Map<String, Object?> text(Object? value) {
    final json = value == null ? const <String, Object?>{} : jsonObject(value);
    final vi = json['vi'] ?? json['en'] ?? '-';
    return {'vi': vi, 'en': json['en'] ?? vi};
  }

  return AssignedEvent.fromJson(<String, Object?>{
    '_id': event['id'],
    'name': text(event['name']),
    'venue': <String, Object?>{'name': text(event['venueName'])},
    'canCheckin': event['canCheckin'],
    'status': event['status'],
    'sessions': <Object?>[
      for (final session in sessions.map(jsonObject))
        // A session without a check-in window cannot be scanned.
        if (session['checkinOpensAt'] != null &&
            session['checkinClosesAt'] != null)
          <String, Object?>{...session, '_id': session['id']},
    ],
  });
}
