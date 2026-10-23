import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../core/app_failure.dart';
import '../tickets/offline_ticket.dart';
import '../tickets/qr_verifier.dart';
import '../tickets/ticket_store.dart';
import 'checkin_repository.dart';
import 'gate_feedback.dart';
import 'scan_logic.dart';

/// Where the session stands relative to its check-in window.
enum WindowState { notOpen, open, closed }

/// Gate loop of one session: online check-in with a 1 second budget,
/// device verification as fallback, counters and the visible verdict.
class ScanController extends ChangeNotifier {
  ScanController({
    required this._store,
    required this._repository,
    required this.accountId,
    required this.dataset,
    GateFeedback? feedback,
  }) : _feedback = feedback ?? GateFeedback();

  static const checkingDelay = Duration(milliseconds: 300);
  static const onlineBudget = Duration(seconds: 1);
  static const acceptHold = Duration(milliseconds: 1500);

  final String accountId;
  final SessionDataset dataset;
  final TicketStore _store;
  final CheckinRepository _repository;
  final GateFeedback _feedback;
  final _guard = RecentAcceptGuard();
  Timer? _ticker;
  Timer? _checkingTimer;
  Timer? _holdTimer;
  bool _busy = false;
  bool _disposed = false;

  bool online = true;
  bool checking = false;
  bool accessDenied = false;
  FailureKind? failure;
  ScanVerdict? verdict;
  int checkedIn = 0;
  int pending = 0;
  late DateTime now = dataset.nowUtc();

  int get total => dataset.total;
  int get frameStep => qrFrameStep(now);

  WindowState get window {
    if (now.isBefore(dataset.checkinOpensAt)) return WindowState.notOpen;
    if (!now.isBefore(dataset.checkinClosesAt)) return WindowState.closed;
    return WindowState.open;
  }

  /// Whole minutes until the window opens, rounded up.
  int get minutesToOpen {
    final seconds = dataset.checkinOpensAt.difference(now).inSeconds;
    return (seconds + 59) ~/ 60;
  }

  Future<void> start() async {
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) => _tick());
    await refreshCounts();
  }

  void _tick() {
    final previous = (frameStep, window, minutesToOpen);
    now = dataset.nowUtc();
    if (previous != (frameStep, window, minutesToOpen)) _emit();
  }

  Future<void> refreshCounts() async {
    try {
      final results = await Future.wait([
        _store.checkedInCount(accountId, dataset.sessionId),
        _store.pendingCount(accountId, sessionId: dataset.sessionId),
      ]);
      checkedIn = results[0];
      pending = results[1];
    } on AppFailure catch (error) {
      failure = error.kind;
    }
    _emit();
  }

  /// Handles one decoded QR. Ignored while a verdict is shown, while a scan
  /// is in flight, outside the window, or for a ticket accepted < 10 s ago.
  Future<void> onCode(String raw) async {
    if (_busy || verdict != null || accessDenied || _disposed) return;
    now = dataset.nowUtc();
    if (window != WindowState.open) return;
    final ticketId = QrPayload.tryParse(raw)?.ticketId;
    if (ticketId != null && _guard.suppresses(ticketId, now)) return;
    _busy = true;
    final scanId = _store.newScanId();
    final scannedAt = now;
    _checkingTimer = Timer(checkingDelay, () {
      checking = true;
      _emit();
    });
    try {
      final result = await _decide(raw, scanId, scannedAt);
      if (_disposed || result == null) return;
      verdict = result;
      if (result.result == ScanResult.accepted && ticketId != null) {
        _guard.remember(ticketId, scannedAt);
        _holdTimer = Timer(acceptHold, dismiss);
      }
      unawaited(_feedback.play(result.group));
    } on AppFailure catch (error) {
      failure = error.kind;
    } finally {
      _checkingTimer?.cancel();
      checking = false;
      _busy = false;
      _emit();
    }
    await refreshCounts();
  }

  Future<ScanVerdict?> _decide(
    String raw,
    String scanId,
    DateTime scannedAt,
  ) async {
    try {
      final server = await _repository
          .submitScan(
            scanId: scanId,
            qrPayload: raw,
            eventId: dataset.eventId,
            sessionId: dataset.sessionId,
            scannedAt: scannedAt,
          )
          .timeout(onlineBudget);
      online = true;
      await _mirror(server, scannedAt);
      return ScanVerdict(
        result: server.result,
        onDevice: false,
        ticketClassName: server.ticketClassName,
        seatLabel: server.seatLabel,
        maskedName: server.customerNameMasked,
        firstCheckedInAt: server.firstCheckedInAt,
      );
    } on TimeoutException {
      online = false;
    } on AppFailure catch (error) {
      if (error.kind == FailureKind.checkinAccessDenied) {
        accessDenied = true;
        return null;
      }
      if (error.kind == FailureKind.network) online = false;
    }
    final local = await _store.checkQr(
      accountId: accountId,
      eventId: dataset.eventId,
      sessionId: dataset.sessionId,
      rawPayload: raw,
      scanId: scanId,
      scannedAt: scannedAt,
    );
    final ticket = local.ticket;
    return ScanVerdict(
      result: local.result,
      onDevice: true,
      ticketClassName: ticket?.ticketClassName,
      seatLabel: ticket?.seatLabel,
      maskedName: ticket?.maskedName,
      firstCheckedInAt: local.result == ScanResult.alreadyCheckedIn
          ? ticket?.checkedInAt
          : null,
    );
  }

  /// Keeps device data aligned with the server so a later offline scan of
  /// the same ticket reports ALREADY_CHECKED_IN.
  Future<void> _mirror(ServerScan server, DateTime scannedAt) async {
    final id = server.ticketId;
    if (id == null) return;
    final at = switch (server.result) {
      ScanResult.accepted => scannedAt,
      ScanResult.alreadyCheckedIn => server.firstCheckedInAt ?? scannedAt,
      _ => null,
    };
    if (at == null) return;
    await _store.applyServerTicket(accountId, id, TicketStatus.checkedIn, at);
  }

  /// Returns to the camera ("Scan next ticket", or tap on a valid verdict).
  void dismiss() {
    _holdTimer?.cancel();
    if (verdict == null) return;
    verdict = null;
    _emit();
  }

  void _emit() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _ticker?.cancel();
    _checkingTimer?.cancel();
    _holdTimer?.cancel();
    _feedback.dispose();
    super.dispose();
  }
}
