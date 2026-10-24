/// Owns the device clock and the most recently observed server offset.
class GateClock {
  Duration _offset = Duration.zero;

  /// Returns the UTC business instant, corrected using server time.
  DateTime nowUtc() => DateTime.now().toUtc().add(_offset);

  /// Updates the server offset. Call only with a trusted server timestamp.
  void synchronize(DateTime serverTime) {
    _offset = serverTime.toUtc().difference(DateTime.now().toUtc());
  }

  /// Converts UTC into Asia/Ho_Chi_Minh wall time (UTC+07, no DST).
  DateTime atVenue(DateTime utc) => utc.toUtc().add(const Duration(hours: 7));

  /// Returns the venue calendar day for grouping event sessions.
  DateTime venueDay(DateTime utc) {
    final local = atVenue(utc);
    return DateTime.utc(local.year, local.month, local.day);
  }
}
