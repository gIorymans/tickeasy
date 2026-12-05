import '../../core/app_failure.dart';
import '../../core/gateway_client.dart';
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

/// Identity sessions behind the Gateway.
class GatewayAuthRepository implements AuthRepository {
  GatewayAuthRepository([GatewayClient? client])
    : _client = client ?? GatewayClient();

  final GatewayClient _client;

  @override
  Future<Session> login(String email, String password) => _send(
    '/api/v1/sessions',
    {'email': email, 'password': password},
    refreshing: false,
  );

  @override
  Future<Session> refresh(Session session) => _send(
    '/api/v1/sessions/current/refresh',
    {'refreshToken': session.refreshToken},
    refreshing: true,
  );

  Future<Session> _send(
    String path,
    Map<String, Object?> body, {
    required bool refreshing,
  }) async {
    try {
      final envelope = await _client.send('POST', path, body: body);
      return Session.fromJson(jsonObject(envelope['data']));
    } on GatewayRefusal catch (refusal) {
      if (refusal.code == 'AUTH_ACCOUNT_LOCKED') {
        throw const AppFailure(FailureKind.accountLocked);
      }
      if (refusal.status == 401 ||
          refusal.status == 403 ||
          refusal.code == 'AUTH_REFRESH_TOKEN_INVALID') {
        throw AppFailure(
          refreshing ? FailureKind.revoked : FailureKind.invalidCredentials,
        );
      }
      throw const AppFailure(FailureKind.unavailable);
    } on FormatException {
      throw const AppFailure(FailureKind.malformed);
    }
  }

  @override
  void dispose() => _client.close();
}
