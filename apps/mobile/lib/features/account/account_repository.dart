import '../../core/gateway_client.dart';
import '../../core/json_value.dart';

/// The signed-in staff member as shown on the Account screen.
class AccountProfile {
  const AccountProfile({
    required this.email,
    required this.organizationName,
    this.fullName,
  });

  /// Parses `data` of the account response: `{ fullName?, displayName?, email,
  /// membership?: { organizationName } }`.
  factory AccountProfile.fromJson(Object? value) {
    final json = jsonObject(value);
    final name = json['fullName'] ?? json['displayName'];
    if (name != null && name is! String) {
      throw const FormatException('Invalid fullName');
    }
    final membership = json['membership'];
    return AccountProfile(
      fullName: name is String && name.isNotEmpty ? name : null,
      email: jsonString(json, 'email'),
      organizationName: membership == null
          ? '-'
          : jsonString(jsonObject(membership), 'organizationName'),
    );
  }

  final String? fullName;
  final String email;
  final String organizationName;
}

/// Source of the signed-in staff member's profile.
abstract interface class AccountRepository {
  Future<AccountProfile> fetchProfile();
}

/// `GET /api/v1/accounts/me` of Identity.
class GatewayAccountRepository implements AccountRepository {
  GatewayAccountRepository(this._client);
  final GatewayClient _client;

  @override
  Future<AccountProfile> fetchProfile() => _client.call(
    'GET',
    '/api/v1/accounts/me',
    (envelope) => AccountProfile.fromJson(envelope['data']),
  );
}
