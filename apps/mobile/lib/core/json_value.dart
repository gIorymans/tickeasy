/// Parses a JSON object without allowing untyped data into app models.
Map<String, Object?> jsonObject(Object? value) {
  if (value is Map<String, Object?>) return value;
  throw const FormatException('Expected a JSON object');
}

/// Returns a required string from a JSON object.
String jsonString(Map<String, Object?> object, String key) {
  final value = object[key];
  if (value is String && value.isNotEmpty) return value;
  throw FormatException('Expected string: $key');
}

/// Returns a required UTC timestamp from a JSON object.
DateTime jsonUtc(Map<String, Object?> object, String key) {
  final value = jsonString(object, key);
  if (!RegExp(r'(Z|[+-]\d\d:\d\d)$').hasMatch(value)) {
    throw const FormatException('Timestamp requires a timezone');
  }
  return DateTime.parse(value).toUtc();
}
