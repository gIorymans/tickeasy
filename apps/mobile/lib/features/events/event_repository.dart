import '../../core/app_failure.dart';
import 'assigned_event.dart';

abstract interface class EventRepository {
  /// Returns only the server-authorized event projection, or a safe failure.
  Future<List<AssignedEvent>> fetchAssignedEvents();
}

/// Catalog/checker endpoints do not exist yet. Fail explicitly instead of
/// inventing URLs or silently exposing sample data in a production build.
class UnconfiguredEventRepository implements EventRepository {
  @override
  Future<List<AssignedEvent>> fetchAssignedEvents() async {
    throw const AppFailure(FailureKind.configuration);
  }
}
