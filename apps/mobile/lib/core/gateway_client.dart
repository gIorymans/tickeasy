import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';

import 'app_config.dart';
import 'app_failure.dart';
import 'json_value.dart';

/// A refusal answered by the Gateway or a service behind it.
class GatewayRefusal implements Exception {
  const GatewayRefusal(this.status, this.code);
  final int status;
  final String? code;

  /// The failure a signed-in feature call reports for this refusal.
  AppFailure toFailure() => AppFailure(switch ((status, code)) {
    (_, 'CHECKIN_ACCESS_DENIED') => FailureKind.checkinAccessDenied,
    (401, _) => FailureKind.expired,
    _ => FailureKind.unavailable,
  });
}

/// JSON calls to the API Gateway, the app's only entry point.
class GatewayClient {
  GatewayClient({this.accessToken, this.baseUrl = AppConfig.gatewayUrl});

  static const _timeout = Duration(seconds: 10);

  final String? Function()? accessToken;
  final String baseUrl;
  final _client = HttpClient()..connectionTimeout = _timeout;

  /// Sends one request and returns the success envelope.
  ///
  /// Throws [GatewayRefusal] on an error status and [AppFailure] when the
  /// Gateway is not configured, unreachable or answers something unreadable.
  Future<Map<String, Object?>> send(
    String method,
    String path, {
    Map<String, String>? query,
    Object? body,
  }) async {
    final target = _resolve(path, query);
    HttpClientRequest? pending;
    try {
      return await (() async {
        final request = await _client.openUrl(method, target);
        pending = request;
        request.followRedirects = false;
        request.headers.set(HttpHeaders.acceptHeader, 'application/json');
        final token = accessToken?.call();
        if (token != null) {
          request.headers.set(HttpHeaders.authorizationHeader, 'Bearer $token');
        }
        if (body != null) {
          request.headers.contentType = ContentType.json;
          request.add(utf8.encode(jsonEncode(body)));
        }
        final response = await request.close();
        final raw = await utf8.decoder.bind(response).join();
        final status = response.statusCode;
        if (status < 200 || status >= 300) {
          throw GatewayRefusal(status, _errorCode(raw));
        }
        return jsonObject(jsonDecode(raw));
      })().timeout(_timeout);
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

  /// [send] for signed-in features: refusals become domain failures and
  /// [parse] errors are reported as a malformed response.
  Future<T> call<T>(
    String method,
    String path,
    T Function(Map<String, Object?> envelope) parse, {
    Map<String, String>? query,
    Object? body,
  }) async {
    try {
      return parse(await send(method, path, query: query, body: body));
    } on GatewayRefusal catch (refusal) {
      throw refusal.toFailure();
    } on FormatException {
      throw const AppFailure(FailureKind.malformed);
    }
  }

  /// HTTPS only in release builds; plain HTTP reaches a local Gateway while
  /// developing.
  Uri _resolve(String path, Map<String, String>? query) {
    final base = Uri.tryParse(baseUrl);
    if (base == null ||
        !(base.scheme == 'https' || (!kReleaseMode && base.scheme == 'http')) ||
        base.host.isEmpty ||
        base.userInfo.isNotEmpty ||
        base.hasQuery ||
        base.hasFragment) {
      throw const AppFailure(FailureKind.configuration);
    }
    return base.resolve(path).replace(queryParameters: query);
  }

  static String? _errorCode(String raw) {
    try {
      final code = jsonObject(jsonDecode(raw))['code'];
      return code is String ? code : null;
    } on FormatException {
      return null;
    }
  }

  void close() => _client.close(force: true);
}
