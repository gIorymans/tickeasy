import 'package:flutter/foundation.dart';

/// Build-time configuration; mock data is never enabled in release builds.
abstract final class AppConfig {
  static const mockRequested = bool.fromEnvironment('USE_MOCK');
  static const useMock = !kReleaseMode && mockRequested;
  static const gatewayUrl = String.fromEnvironment('GATEWAY_URL');
  static const mockScenario = String.fromEnvironment(
    'MOCK_SCENARIO',
    defaultValue: 'normal',
  );
  static const mockLocale = String.fromEnvironment('MOCK_LOCALE');

  /// Fails closed if a release build accidentally requests mock mode.
  static void validate() {
    if (kReleaseMode && mockRequested) {
      throw StateError('Mock builds cannot run in release mode');
    }
  }
}
