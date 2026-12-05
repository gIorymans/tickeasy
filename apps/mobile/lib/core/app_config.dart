/// Build-time configuration.
abstract final class AppConfig {
  /// Base URL of the API Gateway, given with `--dart-define=GATEWAY_URL=`.
  static const gatewayUrl = String.fromEnvironment('GATEWAY_URL');
}
