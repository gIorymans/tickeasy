import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../core/app_failure.dart';
import '../../core/gate_clock.dart';
import '../events/event_cache.dart';
import 'auth_repository.dart';
import 'session.dart';
import 'session_store.dart';

/// Manages restoring, securely persisting, expiring and revalidating sessions.
class AuthController extends ChangeNotifier {
  AuthController(this._repository, this._store, this._cache, this.clock);
  final AuthRepository _repository;
  final SessionStore _store;
  final EventCache _cache;
  final GateClock clock;
  Session? _session;
  Session? get session => _session;
  bool restoring = true;
  bool submitting = false;
  bool invalidating = false;
  bool _checking = false;
  bool _disposed = false;
  FailureKind? failure;
  Timer? _expiry;
  Timer? _poll;

  /// Opens directly into assigned events if the secured session is valid.
  Future<void> restore() async {
    try {
      final saved = await _store.read();
      if (_disposed) return;
      if (saved != null) {
        if (!clock.nowUtc().isBefore(saved.expiresAt)) {
          await _renew(saved);
        } else {
          _accept(saved);
        }
      }
    } on AppFailure catch (error) {
      failure = error.kind;
    } finally {
      restoring = false;
      _emit();
    }
    if (_session != null) unawaited(revalidate());
  }

  /// Exchanges the refresh token of an expired session; without an answer from
  /// Identity the session is over.
  Future<void> _renew(Session expired) async {
    final before = _session;
    try {
      final next = await _repository.refresh(expired);
      if (_disposed || _session != before) return;
      await _store.write(next);
      if (_disposed || _session != before) return;
      _accept(next);
    } on AppFailure catch (error) {
      final kind =
          error.kind == FailureKind.revoked ||
              error.kind == FailureKind.accountLocked
          ? error.kind
          : FailureKind.expired;
      await _invalidate(kind, expired.accountId);
    }
  }

  /// Serializes login submissions and opens events only after secure storage succeeds.
  Future<bool> login(String email, String password) async {
    if (submitting || invalidating || _disposed) return false;
    submitting = true;
    failure = null;
    _emit();
    var success = false;
    try {
      final next = await _repository.login(email.trim(), password);
      if (_disposed) return false;
      if (!clock.nowUtc().isBefore(next.expiresAt)) {
        throw const AppFailure(FailureKind.expired);
      }
      await _store.write(next);
      if (_disposed) return false;
      _accept(next);
      success = true;
    } on AppFailure catch (error) {
      failure = error.kind;
    } finally {
      submitting = false;
      _emit();
    }
    return success;
  }

  void _accept(Session next) {
    _session = next;
    failure = null;
    _expiry?.cancel();
    _poll?.cancel();
    _expiry = Timer(next.expiresAt.difference(clock.nowUtc()), () {
      unawaited(revalidate());
    });
    _poll = Timer.periodic(const Duration(minutes: 1), (_) {
      unawaited(revalidate());
    });
  }

  /// Rechecks revocation on resume and periodically while the app is active.
  /// Offline devices retain a still-valid secured session until its expiry.
  Future<void> revalidate() async {
    final current = _session;
    if (current == null || _checking || _disposed) return;
    // One refresh at a time: Identity accepts each refresh token only once.
    _checking = true;
    try {
      if (!clock.nowUtc().isBefore(current.expiresAt)) {
        await _renew(current);
        _emit();
        return;
      }
      final next = await _repository.refresh(current);
      if (_disposed || _session != current) return;
      await _store.write(next);
      if (_disposed || _session != current) return;
      _accept(next);
      _emit();
    } on AppFailure catch (error) {
      if (_session == current &&
          (error.kind == FailureKind.revoked ||
              error.kind == FailureKind.accountLocked ||
              error.kind == FailureKind.expired)) {
        await _invalidate(error.kind, current.accountId);
      } else if (error.kind == FailureKind.storage) {
        await _invalidate(FailureKind.storage, current.accountId);
      }
      // Transient network/service failures do not discard an unexpired session.
    } finally {
      _checking = false;
    }
  }

  /// Signs out on the staff member's request. The caller deletes ticket data
  /// first (only when nothing is left to sync); expiry never does that.
  Future<void> logout() async {
    final current = _session;
    if (current == null) return;
    await _invalidate(null, current.accountId);
  }

  Future<void> _invalidate(FailureKind? reason, String accountId) async {
    if (invalidating || _disposed) return;
    invalidating = true;
    _expiry?.cancel();
    _poll?.cancel();
    _session = null;
    failure = reason;
    _emit();
    try {
      await _store.clear();
      await _cache.clear(accountId);
    } on AppFailure catch (error) {
      failure = error.kind;
    } finally {
      invalidating = false;
      _emit();
    }
  }

  void _emit() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _expiry?.cancel();
    _poll?.cancel();
    _repository.dispose();
    super.dispose();
  }
}
