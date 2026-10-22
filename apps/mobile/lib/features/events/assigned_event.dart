import '../../core/json_value.dart';

enum EventStatus {
  draft,
  pendingApproval,
  approved,
  rejected,
  published,
  completed,
  cancelled,
}

enum SessionStatus { scheduled, cancelled, completed }

/// A bilingual Catalog value; user-facing text always follows the app locale.
class LocalizedName {
  const LocalizedName(this.vi, this.en);
  factory LocalizedName.fromJson(Object? value) {
    final json = jsonObject(value);
    return LocalizedName(jsonString(json, 'vi'), jsonString(json, 'en'));
  }
  final String vi;
  final String en;

  /// Returns the text in the current UI language.
  String inLocale(String code) => code == 'en' ? en : vi;

  /// Serializes the original bilingual Catalog field for the metadata cache.
  Map<String, Object?> toJson() => {'vi': vi, 'en': en};
}

/// Session fields mirror Catalog's event_sessions collection.
class EventSession {
  const EventSession({
    required this.id,
    required this.startsAt,
    required this.endsAt,
    required this.checkinOpensAt,
    required this.checkinClosesAt,
    required this.status,
  });

  factory EventSession.fromJson(Object? value) {
    final json = jsonObject(value);
    return EventSession(
      id: jsonString(json, '_id'),
      startsAt: jsonUtc(json, 'startsAt'),
      endsAt: jsonUtc(json, 'endsAt'),
      checkinOpensAt: jsonUtc(json, 'checkinOpensAt'),
      checkinClosesAt: jsonUtc(json, 'checkinClosesAt'),
      status: switch (jsonString(json, 'status')) {
        'SCHEDULED' => SessionStatus.scheduled,
        'CANCELLED' => SessionStatus.cancelled,
        'COMPLETED' => SessionStatus.completed,
        _ => throw const FormatException('Unknown session status'),
      },
    );
  }

  final String id;
  final DateTime startsAt;
  final DateTime endsAt;
  final DateTime checkinOpensAt;
  final DateTime checkinClosesAt;
  final SessionStatus status;

  /// A not-yet-open session is selectable; cancelled/closed ones are excluded.
  bool isAvailable(DateTime now) =>
      status == SessionStatus.scheduled && now.isBefore(checkinClosesAt);

  /// Serializes UTC instants, keeping venue conversion at the presentation layer.
  Map<String, Object?> toJson() => {
    '_id': id,
    'startsAt': startsAt.toIso8601String(),
    'endsAt': endsAt.toIso8601String(),
    'checkinOpensAt': checkinOpensAt.toIso8601String(),
    'checkinClosesAt': checkinClosesAt.toIso8601String(),
    'status': switch (status) {
      SessionStatus.scheduled => 'SCHEDULED',
      SessionStatus.cancelled => 'CANCELLED',
      SessionStatus.completed => 'COMPLETED',
    },
  };
}

/// A checker-list projection of Catalog event fields and assigned permission.
/// This is a local mock contract until a checker event endpoint exists.
class AssignedEvent {
  const AssignedEvent({
    required this.id,
    required this.name,
    required this.venue,
    required this.canCheckin,
    required this.status,
    required this.sessions,
  });

  factory AssignedEvent.fromJson(Object? value) {
    final json = jsonObject(value);
    final sessions = json['sessions'];
    final allowed = json['canCheckin'];
    if (sessions is! List<Object?> || allowed is! bool) {
      throw const FormatException('Invalid checker event projection');
    }
    return AssignedEvent(
      id: jsonString(json, '_id'),
      name: LocalizedName.fromJson(json['name']),
      venue: LocalizedName.fromJson(jsonObject(json['venue'])['name']),
      canCheckin: allowed,
      status: switch (jsonString(json, 'status')) {
        'DRAFT' => EventStatus.draft,
        'PENDING_APPROVAL' => EventStatus.pendingApproval,
        'APPROVED' => EventStatus.approved,
        'REJECTED' => EventStatus.rejected,
        'PUBLISHED' => EventStatus.published,
        'COMPLETED' => EventStatus.completed,
        'CANCELLED' => EventStatus.cancelled,
        _ => throw const FormatException('Unknown event status'),
      },
      sessions: List.unmodifiable(sessions.map(EventSession.fromJson)),
    );
  }

  final String id;
  final LocalizedName name;
  final LocalizedName venue;
  final bool canCheckin;
  final EventStatus status;
  final List<EventSession> sessions;

  /// Serializes metadata only. Buyer data and QR secrets never enter this cache.
  Map<String, Object?> toJson() => {
    '_id': id,
    'name': name.toJson(),
    'venue': {'name': venue.toJson()},
    'canCheckin': canCheckin,
    'status': switch (status) {
      EventStatus.draft => 'DRAFT',
      EventStatus.pendingApproval => 'PENDING_APPROVAL',
      EventStatus.approved => 'APPROVED',
      EventStatus.rejected => 'REJECTED',
      EventStatus.published => 'PUBLISHED',
      EventStatus.completed => 'COMPLETED',
      EventStatus.cancelled => 'CANCELLED',
    },
    'sessions': sessions.map((s) => s.toJson()).toList(),
  };
}

/// The displayable sessions of an assigned event after access/time/cache filtering.
class AvailableEvent {
  const AvailableEvent(this.event, this.sessions);
  final AssignedEvent event;
  final List<EventSession> sessions;
  DateTime get nextStart => sessions.first.startsAt;
}
