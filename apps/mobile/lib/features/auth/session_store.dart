import 'dart:convert';
import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import '../../core/app_config.dart';
import '../../core/app_failure.dart';
import '../../core/json_value.dart';
import 'session.dart';

/// Stores credentials only in Android Keystore / iOS Keychain backed storage.
class SessionStore {
  static const _vault = FlutterSecureStorage(
    iOptions: IOSOptions(
      accessibility: KeychainAccessibility.first_unlock_this_device,
    ),
  );
  static const _key = AppConfig.useMock ? 'mock_session_v1' : 'session_v1';
  Future<void> _mutations = Future<void>.value();

  Future<void> _mutate(Future<void> Function() operation) {
    final completion = Completer<void>();
    _mutations = _mutations.then((_) async {
      try {
        await operation();
        completion.complete();
      } catch (error, stack) {
        // Forward errors to the caller while keeping the vault queue usable.
        completion.completeError(error, stack);
      }
    });
    return completion.future;
  }

  /// Restores a session or returns null when the vault contains no session.
  /// Corrupt sessions are removed so they cannot repeatedly block startup.
  Future<Session?> read() async {
    try {
      final raw = await _vault.read(key: _key);
      if (raw == null) return null;
      return Session.fromJson(jsonObject(jsonDecode(raw)));
    } on FormatException {
      await clear();
      throw const AppFailure(FailureKind.expired);
    } on PlatformException {
      throw const AppFailure(FailureKind.storage);
    }
  }

  /// Atomically replaces the secured token pair after login or refresh.
  Future<void> write(Session session) async {
    try {
      await _mutate(
        () => _vault.write(key: _key, value: jsonEncode(session.toJson())),
      );
    } on PlatformException {
      throw const AppFailure(FailureKind.storage);
    }
  }

  /// Deletes this build mode's session without touching other app vault keys.
  Future<void> clear() async {
    try {
      await _mutate(() => _vault.delete(key: _key));
    } on PlatformException {
      throw const AppFailure(FailureKind.storage);
    }
  }

  /// Reads the in-app language preference; Vietnamese is the default.
  Future<String> readLocale() async {
    try {
      final code = await _vault.read(key: 'locale');
      return code == 'en' ? 'en' : 'vi';
    } on PlatformException {
      throw const AppFailure(FailureKind.storage);
    }
  }

  /// Persists the selected locale without storing any session in preferences.
  Future<void> writeLocale(String code) async {
    try {
      await _vault.write(key: 'locale', value: code);
    } on PlatformException {
      throw const AppFailure(FailureKind.storage);
    }
  }
}
