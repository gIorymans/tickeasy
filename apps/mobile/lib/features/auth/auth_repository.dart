import 'dart:async';
import 'dart:convert';
import 'dart:io';

import '../../core/app_config.dart';
import '../../core/app_failure.dart';
import '../../core/json_value.dart';
import 'session.dart';

abstract interface class AuthRepository {
  /// Authenticates an email/password pair or throws a safe domain failure.
  Future<Session> login(String email, String password);

  /// Checks the existing session with Identity and rotates its token pair.
  Future<Session> refresh(Session session);

  /// Releases resources owned by the repository.
  void dispose();
}

/// Uses only Gateway routes already implemented by the Identity service.
class GatewayAuthRepository implements AuthRepository {
  final _client = HttpClient()..connectionTimeout = const Duration(seconds: 10);

  @override
  Future<Session> login(String email, String password) =>
      _send('login', {'email': email, 'password': password}, refreshing: false);

  @override
  Future<Session> refresh(Session session) => _send('refresh', {
    'refreshToken': session.refreshToken,
  }, refreshing: true);

  Future<Session> _send(
    String action,
    Map<String, Object?> body, {
    required bool refreshing,
  }) async {
    final base = Uri.tryParse(AppConfig.gatewayUrl);
    if (base == null ||
        base.scheme != 'https' ||
        base.host.isEmpty ||
        base.userInfo.isNotEmpty ||
        base.hasQuery ||
        base.hasFragment) {
      throw const AppFailure(FailureKind.configuration);
    }
    HttpClientRequest? pending;
    try {
      return await (() async {
        final request = await _client.postUrl(
          base.resolve('/api/v1/auth/$action'),
        );
        pending = request;
        request.followRedirects = false;
        request.headers.contentType = ContentType.json;
        request.headers.set(HttpHeaders.acceptHeader, 'application/json');
        request.write(jsonEncode(body));
        final response = await request.close();
        final raw = await utf8.decoder.bind(response).join();
        final json = jsonObject(jsonDecode(raw));
        if (response.statusCode < 200 || response.statusCode >= 300) {
          final error = json['error'];
          final payload = error is Map<String, Object?> ? error : json;
          final code = payload['code'];
          final message = payload['message'];
          if (message == 'Account is disabled' ||
              code == 'AUTH_ACCOUNT_LOCKED') {
            throw const AppFailure(FailureKind.accountLocked);
          }
          if (response.statusCode == 401 || response.statusCode == 403) {
            throw AppFailure(
              refreshing ? FailureKind.revoked : FailureKind.invalidCredentials,
            );
          }
          throw const AppFailure(FailureKind.unavailable);
        }
        return Session.fromJson(jsonObject(json['data']));
      })().timeout(const Duration(seconds: 10));
    } on TimeoutException {
      pending?.abort();
      throw const AppFailure(FailureKind.network);
    } on SocketException {
      throw const AppFailure(FailureKind.network);
    } on HandshakeException {
      throw const AppFailure(FailureKind.network);
    } on HttpException {
      throw const AppFailure(FailureKind.unavailable);
    } on FormatException {
      throw const AppFailure(FailureKind.malformed);
    }
  }

  @override
  void dispose() => _client.close(force: true);
}
