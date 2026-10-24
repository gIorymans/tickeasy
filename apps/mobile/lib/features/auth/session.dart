import 'dart:convert';

import '../../core/json_value.dart';

/// Tokens issued by Identity; JWT claims are used only for local expiry UX.
/// Authorization is always enforced by the Gateway and business services.
class Session {
  Session({required this.accessToken, required this.refreshToken})
    : accountId = _subject(accessToken),
      expiresAt = _expiry(accessToken);

  /// Parses both the documented mock and existing Identity response data.
  factory Session.fromJson(Map<String, Object?> data) => Session(
    accessToken: jsonString(data, 'accessToken'),
    refreshToken: jsonString(data, 'refreshToken'),
  );

  final String accessToken;
  final String refreshToken;
  final String accountId;
  final DateTime expiresAt;

  /// Serializes only for the platform secure vault, never preferences/SQLite.
  Map<String, Object?> toJson() => {
    'accessToken': accessToken,
    'refreshToken': refreshToken,
  };

  static Map<String, Object?> _claims(String token) {
    final parts = token.split('.');
    if (parts.length != 3) throw const FormatException('Invalid JWT shape');
    return jsonObject(
      jsonDecode(utf8.decode(base64Url.decode(base64Url.normalize(parts[1])))),
    );
  }

  static String _subject(String token) => jsonString(_claims(token), 'sub');

  static DateTime _expiry(String token) {
    final exp = _claims(token)['exp'];
    if (exp is! int) throw const FormatException('Missing JWT expiry');
    return DateTime.fromMillisecondsSinceEpoch(exp * 1000, isUtc: true);
  }
}
