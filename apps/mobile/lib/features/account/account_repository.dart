import '../../core/app_failure.dart';
import '../../core/json_value.dart';

/// The signed-in staff member as shown on the Account screen.
class AccountProfile {
  const AccountProfile({
    required this.email,
    required this.organizationName,
    this.fullName,
  });

  /// Parses `data` of the profile response: `{ fullName?, email,
  /// organizationName }` (accounts.full_name is nullable).
  factory AccountProfile.fromJson(Object? value) {
    final json = jsonObject(value);
    final name = json['fullName'];
    if (name != null && name is! String) {
      throw const FormatException('Invalid fullName');
    }
    return AccountProfile(
      fullName: name is String && name.isNotEmpty ? name : null,
      email: jsonString(json, 'email'),
      organizationName: jsonString(json, 'organizationName'),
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

/// The profile endpoint is not documented for the Gateway yet; fail explicitly.
class UnconfiguredAccountRepository implements AccountRepository {
  @override
  Future<AccountProfile> fetchProfile() async =>
      throw const AppFailure(FailureKind.configuration);
}
