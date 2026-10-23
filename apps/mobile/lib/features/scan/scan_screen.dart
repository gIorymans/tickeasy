import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:wakelock_plus/wakelock_plus.dart';

import '../../core/app_preferences.dart';
import '../../core/gate_clock.dart';
import '../../core/theme/checker_theme.dart';
import '../../core/theme/checker_tokens.dart';
import '../../l10n/app_localizations.dart';
import '../../l10n/failure_message.dart';
import '../../navigation/route_shells.dart';
import '../../shared/checker_system_overlay.dart';
import '../../shared/status_message.dart';
import '../events/assigned_event.dart';
import '../lookup/manual_lookup_screen.dart';
import '../sync/sync_controller.dart';
import '../sync/sync_scope.dart';
import '../tickets/offline_ticket.dart';
import '../tickets/ticket_store.dart';
import 'scan_controller.dart';
import 'scan_logic.dart';

/// Gate screen: top bar, live camera, bottom actions and verdict overlay.
class ScanScreen extends StatefulWidget {
  const ScanScreen({
    super.key,
    required this.controller,
    required this.event,
    required this.session,
    required this.store,
    required this.clock,
    required this.preferences,
  });
  final ScanController controller;
  final AvailableEvent event;
  final EventSession session;
  final TicketStore store;
  final GateClock clock;
  final AppPreferences preferences;

  @override
  State<ScanScreen> createState() => _ScanScreenState();
}

class _ScanScreenState extends State<ScanScreen> {
  ScanController get _c => widget.controller;
  SyncController? _sync;
  bool _wasOnline = true;
  int _lastPending = 0;
  bool _reportedDenied = false;

  @override
  void initState() {
    super.initState();
    unawaited(WakelockPlus.enable());
    unawaited(_c.start());
    _c.addListener(_relayToSync);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _sync = SyncScope.of(context).sync;
  }

  /// Feeds gate events to the account-wide sync service: queued scans,
  /// network coming back, and CHECKIN_ACCESS_DENIED (sync the rest, then
  /// delete the event's ticket data).
  void _relayToSync() {
    final sync = _sync;
    if (sync == null) return;
    if (_c.pending != _lastPending) {
      _lastPending = _c.pending;
      unawaited(sync.scanQueued());
    }
    if (_c.online && !_wasOnline) unawaited(sync.networkAvailable());
    _wasOnline = _c.online;
    if (_c.accessDenied && !_reportedDenied) {
      _reportedDenied = true;
      unawaited(sync.reportAccessDenied(widget.event.event.id));
    }
  }

  @override
  void dispose() {
    _c.removeListener(_relayToSync);
    unawaited(WakelockPlus.disable());
    _c.dispose();
    super.dispose();
  }

  String _sessionTime(AppLocalizations l) =>
      DateFormat.Hm(l.localeName)
          .format(widget.clock.atVenue(widget.session.startsAt));

  Future<void> _push(Widget screen) async {
    await Navigator.of(context)
        .push<void>(MaterialPageRoute(builder: (_) => screen));
    if (mounted) await _c.refreshCounts();
  }

  void _openManual() => unawaited(
    _push(
      ManualLookupScreen(
        accountId: _c.accountId,
        session: widget.session,
        dataset: _c.dataset,
        store: widget.store,
        clock: widget.clock,
      ),
    ),
  );

  void _openRoute(CheckerRoute route) => unawaited(
    _push(
      RouteShell(
        route: route,
        event: widget.event,
        preferences: widget.preferences,
      ),
    ),
  );

  Future<void> _confirmExit() async {
    final l = AppLocalizations.of(context);
    final title = l.scanStopTitle(_sessionTime(l));
    final stop = await showModalBottomSheet<bool>(
      context: context,
      builder: (_) => Theme(
        data: checkerTheme(),
        child: StopScanSheet(title: title),
      ),
    );
    if (stop == true && mounted) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) => Theme(
    data: checkerTheme(scan: true),
    child: CheckerSystemOverlay(
      scan: true,
      child: PopScope(
        canPop: false,
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop) unawaited(_confirmExit());
        },
        child: Scaffold(
          body: SafeArea(
            child: ListenableBuilder(
              listenable: _c,
              builder: (context, _) {
                final l = AppLocalizations.of(context);
                if (_c.accessDenied) {
                  return AccessDeniedNotice(
                    onBack: () =>
                        Navigator.of(context)
                            .popUntil((route) => route.isFirst),
                  );
                }
                final verdict = _c.verdict;
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    ScanTopBar(
                      controller: _c,
                      eventName: widget.event.event.name.inLocale(l.localeName),
                      startsAt: widget.clock.atVenue(widget.session.startsAt),
                      onSync: () => _openRoute(CheckerRoute.sync),
                    ),
                    Expanded(
                      child: Stack(
                        fit: StackFit.expand,
                        children: [
                          Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Expanded(
                                child: ScanBody(
                                  controller: _c,
                                  clock: widget.clock,
                                ),
                              ),
                              ScanBottomBar(
                                pending: _c.pending,
                                onManual: _openManual,
                                onSync: () => _openRoute(CheckerRoute.sync),
                                onAccount: () =>
                                    _openRoute(CheckerRoute.account),
                              ),
                            ],
                          ),
                          if (verdict != null)
                            VerdictPanel(
                              verdict: verdict,
                              clock: widget.clock,
                              now: _c.now,
                              onDismiss: _c.dismiss,
                            )
                          else if (_c.checking)
                            const CheckingPanel(),
                        ],
                      ),
                    ),
                  ],
                );
              },
            ),
          ),
        ),
      ),
    ),
  );
}

class ScanTopBar extends StatelessWidget {
  const ScanTopBar({
    super.key,
    required this.controller,
    required this.eventName,
    required this.startsAt,
    required this.onSync,
  });
  final ScanController controller;
  final String eventName;
  final DateTime startsAt;
  final VoidCallback onSync;

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    final components = tokens.components;
    final bar = components.scanTopBar;
    final meta = components.scanTopBarMeta;
    final counter = components.checkinCounter;
    final l = AppLocalizations.of(context);
    final numbers = NumberFormat.decimalPattern(l.localeName);
    final date = DateFormat('EEE dd/MM', l.localeName).format(startsAt);
    final time = DateFormat.Hm(l.localeName).format(startsAt);
    return ColoredBox(
      color: bar.backgroundColor ?? tokens.colors.ink,
      child: Padding(
        padding: EdgeInsets.all(bar.padding ?? tokens.spacing.lg),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Text(
                    '$date · $time',
                    style: bar.typography?.copyWith(color: bar.textColor),
                  ),
                ),
                SizedBox(width: tokens.spacing.sm),
                Flexible(
                  child: NetworkChip(
                    online: controller.online,
                    pending: controller.pending,
                    onTap: onSync,
                  ),
                ),
              ],
            ),
            Text(
              eventName,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: meta.typography?.copyWith(color: meta.textColor),
            ),
            SizedBox(height: tokens.spacing.xs),
            Text.rich(
              TextSpan(
                children: [
                  TextSpan(
                    text: numbers.format(controller.checkedIn),
                    style: counter.typography,
                  ),
                  TextSpan(
                    text:
                        ' ${l.scanCounterTotal(numbers.format(controller.total))}',
                    style: tokens.typography.bodySm,
                  ),
                ],
              ),
              style: TextStyle(color: counter.textColor),
            ),
          ],
        ),
      ),
    );
  }
}

class NetworkChip extends StatelessWidget {
  const NetworkChip({
    super.key,
    required this.online,
    required this.pending,
    required this.onTap,
  });
  final bool online;
  final int pending;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    final l = AppLocalizations.of(context);
    final chip = online
        ? tokens.components.networkChipOnline
        : tokens.components.networkChipOffline;
    return Semantics(
      button: true,
      child: InkWell(
        onTap: onTap,
        child: ConstrainedBox(
          constraints: BoxConstraints(minHeight: tokens.spacing.tapMin),
          child: Align(
            alignment: Alignment.topRight,
            widthFactor: 1,
            heightFactor: 1,
            child: DecoratedBox(
              decoration: BoxDecoration(
                color: chip.backgroundColor,
                borderRadius: BorderRadius.circular(chip.rounded ?? 0),
              ),
              child: Padding(
                padding: EdgeInsets.all(chip.padding ?? tokens.spacing.xs),
                child: Text(
                  online ? l.scanNetworkOnline : l.scanNetworkOffline(pending),
                  style: chip.typography?.copyWith(color: chip.textColor),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Camera with viewfinder, or the window notice outside check-in hours.
class ScanBody extends StatelessWidget {
  const ScanBody({super.key, required this.controller, required this.clock});
  final ScanController controller;
  final GateClock clock;

  void _onDetect(BarcodeCapture capture) {
    for (final code in capture.barcodes) {
      final raw = code.rawValue;
      if (raw != null) {
        unawaited(controller.onCode(raw));
        return;
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final tokens = CheckerTokens.of(context);
    final hm = DateFormat.Hm(l.localeName);
    final failure = controller.failure;
    final notice = switch (controller.window) {
      WindowState.notOpen => l.scanWindowNotOpen(
        hm.format(clock.atVenue(controller.dataset.checkinOpensAt)),
        controller.minutesToOpen,
      ),
      WindowState.closed => l.scanWindowClosed(
        hm.format(clock.atVenue(controller.dataset.checkinClosesAt)),
      ),
      WindowState.open => null,
    };
    if (notice != null) return ScanNotice(message: notice);
    return Stack(
      fit: StackFit.expand,
      children: [
        MobileScanner(
          fit: BoxFit.cover,
          onDetect: _onDetect,
          errorBuilder: (context, error) => ScanNotice(
            message: error.errorCode == MobileScannerErrorCode.permissionDenied
                ? l.scanCameraDenied
                : l.scanCameraError,
          ),
        ),
        ViewfinderOverlay(step: controller.frameStep),
        if (failure != null)
          Align(
            alignment: Alignment.topCenter,
            child: ColoredBox(
              color: tokens.colors.ink,
              child: StatusMessage(
                message: failureMessage(l, failure),
                error: true,
              ),
            ),
          ),
      ],
    );
  }
}

class ScanNotice extends StatelessWidget {
  const ScanNotice({super.key, required this.message});
  final String message;

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    final notice = tokens.components.noticeWindow;
    return ColoredBox(
      color: tokens.colors.ink,
      child: SingleChildScrollView(
        padding: EdgeInsets.all(tokens.spacing.marginMobile),
        child: DecoratedBox(
          decoration: BoxDecoration(color: notice.backgroundColor),
          child: Padding(
            padding: EdgeInsets.all(notice.padding ?? tokens.spacing.lg),
            child: Text(
              message,
              style: notice.typography?.copyWith(color: notice.textColor),
            ),
          ),
        ),
      ),
    );
  }
}

/// Dimmed surround, L-shaped corners and the QR frame colour hint.
class ViewfinderOverlay extends StatelessWidget {
  const ViewfinderOverlay({super.key, required this.step});
  final int step;

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    return LayoutBuilder(
      builder: (context, box) {
        final side = math.min(
          tokens.spacing.viewfinder,
          math.min(
            box.maxWidth - tokens.spacing.marginMobile * 2,
            box.maxHeight * 0.6,
          ),
        );
        final rect = Rect.fromCenter(
          center: Offset(
            box.maxWidth / 2,
            box.maxHeight / 2 - tokens.spacing.xl,
          ),
          width: side,
          height: side,
        );
        return Stack(
          children: [
            Positioned.fill(
              child: CustomPaint(
                painter: ViewfinderPainter(
                  rect: rect,
                  dim: tokens.colors.ink.withValues(alpha: 0.4),
                  corner:
                      tokens.components.viewfinder.textColor ??
                      tokens.colors.onInk,
                  stroke: tokens.spacing.xs,
                  length: tokens.spacing.twoXl,
                ),
              ),
            ),
            Positioned(
              top: rect.bottom + tokens.spacing.md,
              left: tokens.spacing.marginMobile,
              right: tokens.spacing.marginMobile,
              child: Center(child: FrameHint(step: step)),
            ),
          ],
        );
      },
    );
  }
}

class ViewfinderPainter extends CustomPainter {
  const ViewfinderPainter({
    required this.rect,
    required this.dim,
    required this.corner,
    required this.stroke,
    required this.length,
  });
  final Rect rect;
  final Color dim;
  final Color corner;
  final double stroke;
  final double length;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.drawPath(
      Path.combine(
        PathOperation.difference,
        Path()..addRect(Offset.zero & size),
        Path()..addRect(rect),
      ),
      Paint()..color = dim,
    );
    final paint = Paint()
      ..color = corner
      ..strokeWidth = stroke
      ..style = PaintingStyle.stroke;
    for (final (point, dx, dy) in [
      (rect.topLeft, 1.0, 1.0),
      (rect.topRight, -1.0, 1.0),
      (rect.bottomLeft, 1.0, -1.0),
      (rect.bottomRight, -1.0, -1.0),
    ]) {
      canvas.drawPath(
        Path()
          ..moveTo(point.dx + dx * length, point.dy)
          ..lineTo(point.dx, point.dy)
          ..lineTo(point.dx, point.dy + dy * length),
        paint,
      );
    }
  }

  @override
  bool shouldRepaint(ViewfinderPainter oldDelegate) => oldDelegate.rect != rect;
}

class FrameHint extends StatelessWidget {
  const FrameHint({super.key, required this.step});
  final int step;

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    final l = AppLocalizations.of(context);
    final c = tokens.components;
    final (swatch, name) = switch (step) {
      1 => (c.frameHintStep1, l.scanColorBlack),
      2 => (c.frameHintStep2, l.scanColorBlue),
      3 => (c.frameHintStep3, l.scanColorGreen),
      _ => (c.frameHintStep4, l.scanColorPurple),
    };
    final hint = c.frameHint;
    return DecoratedBox(
      decoration: BoxDecoration(
        color: hint.backgroundColor,
        borderRadius: BorderRadius.circular(hint.rounded ?? 0),
      ),
      child: ConstrainedBox(
        constraints: BoxConstraints(minHeight: hint.height ?? 0),
        child: Padding(
          padding: EdgeInsets.all(hint.padding ?? tokens.spacing.sm),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              DecoratedBox(
                decoration: BoxDecoration(
                  color: swatch.backgroundColor,
                  borderRadius: BorderRadius.circular(tokens.rounded.full),
                ),
                child: SizedBox.square(
                  dimension: swatch.size ?? tokens.spacing.xl,
                ),
              ),
              SizedBox(width: tokens.spacing.sm),
              Flexible(
                child: Text(
                  l.scanFrameHint(name),
                  style: hint.typography?.copyWith(color: hint.textColor),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class ScanBottomBar extends StatelessWidget {
  const ScanBottomBar({
    super.key,
    required this.pending,
    required this.onManual,
    required this.onSync,
    required this.onAccount,
  });
  final int pending;
  final VoidCallback onManual;
  final VoidCallback onSync;
  final VoidCallback onAccount;

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    final l = AppLocalizations.of(context);
    return ColoredBox(
      color: tokens.colors.ink,
      child: ConstrainedBox(
        constraints: BoxConstraints(minHeight: tokens.spacing.bottomBar),
        child: Padding(
          padding: EdgeInsets.all(tokens.spacing.marginMobile),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton(
                      onPressed: onManual,
                      child: Text(l.manualTitle, textAlign: TextAlign.center),
                    ),
                  ),
                  SizedBox(width: tokens.spacing.sm),
                  IconButton(
                    tooltip: l.accountTitle,
                    constraints: BoxConstraints.tightFor(
                      width: tokens.spacing.tapGate,
                      height: tokens.spacing.tapGate,
                    ),
                    onPressed: onAccount,
                    icon: Icon(LucideIcons.user, color: tokens.colors.onInk),
                  ),
                ],
              ),
              SizedBox(height: tokens.spacing.sm),
              OutlinedButton(
                onPressed: onSync,
                child: Text(
                  l.scanSyncEntry(pending),
                  textAlign: TextAlign.center,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class CheckingPanel extends StatelessWidget {
  const CheckingPanel({super.key});

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    final block = tokens.components.verdictChecking;
    return ColoredBox(
      color: block.backgroundColor ?? tokens.colors.ink,
      child: Center(
        child: Padding(
          padding: EdgeInsets.all(block.padding ?? tokens.spacing.xl),
          child: Semantics(
            liveRegion: true,
            child: Text(
              AppLocalizations.of(context).scanChecking,
              textAlign: TextAlign.center,
              style: block.typography?.copyWith(color: block.textColor),
            ),
          ),
        ),
      ),
    );
  }
}

/// Full-area verdict block: icon, title, details, source line, action.
class VerdictPanel extends StatelessWidget {
  const VerdictPanel({
    super.key,
    required this.verdict,
    required this.clock,
    required this.now,
    required this.onDismiss,
  });
  final ScanVerdict verdict;
  final GateClock clock;
  final DateTime now;
  final VoidCallback onDismiss;

  List<String> _details(AppLocalizations l) {
    final first = verdict.firstCheckedInAt;
    final lines = switch (verdict.result) {
      ScanResult.accepted => [verdict.classAndSeat, verdict.maskedName],
      ScanResult.alreadyCheckedIn => [
        if (first != null)
          l.scanFirstEntry(
            DateFormat.Hms(l.localeName).format(clock.atVenue(first)),
            math.max(0, now.difference(first).inMinutes),
          ),
        verdict.classAndSeat,
      ],
      ScanResult.invalid => [l.scanInvalidDetail],
      ScanResult.wrongSession => [l.scanWrongSessionDetail],
      ScanResult.wrongEvent => [l.scanWrongEventDetail],
    };
    return lines.whereType<String>().toList();
  }

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    final l = AppLocalizations.of(context);
    final c = tokens.components;
    final block = switch (verdict.group) {
      VerdictGroup.admit => c.verdictAccept,
      VerdictGroup.stop => c.verdictStop,
      VerdictGroup.redirect => c.verdictRedirect,
    };
    final (icon, title) = switch (verdict.result) {
      ScanResult.accepted => (LucideIcons.check, l.scanVerdictAccepted),
      ScanResult.alreadyCheckedIn => (
        LucideIcons.history,
        l.scanVerdictAlreadyUsed,
      ),
      ScanResult.invalid => (LucideIcons.x, l.scanVerdictInvalid),
      ScanResult.wrongSession => (
        LucideIcons.calendar,
        l.scanVerdictWrongSession,
      ),
      ScanResult.wrongEvent => (LucideIcons.signpost, l.scanVerdictWrongEvent),
    };
    final admit = verdict.group == VerdictGroup.admit;
    final onInk = block.textColor ?? tokens.colors.onInk;
    final padding = block.padding ?? tokens.spacing.xl;
    final detailStyle = c.verdictDetail.typography?.copyWith(color: onInk);
    final action = c.buttonOnVerdict;
    final content = ColoredBox(
      color: block.backgroundColor ?? tokens.colors.ink,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Expanded(
            child: SingleChildScrollView(
              padding: EdgeInsets.all(padding),
              child: Semantics(
                liveRegion: true,
                container: true,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Icon(
                      icon,
                      size: tokens.spacing.threeXl + tokens.spacing.lg,
                      color: onInk,
                    ),
                    SizedBox(height: tokens.spacing.lg),
                    Text(
                      title,
                      style: block.typography?.copyWith(color: onInk),
                    ),
                    for (final line in _details(l)) ...[
                      SizedBox(height: tokens.spacing.sm),
                      Text(line, style: detailStyle),
                    ],
                    if (verdict.onDevice) ...[
                      SizedBox(height: tokens.spacing.lg),
                      Text(
                        l.offlineVerdictNote,
                        style: tokens.typography.bodySm.copyWith(color: onInk),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
          if (admit)
            const HoldBar()
          else
            Padding(
              padding: EdgeInsets.all(padding),
              child: OutlinedButton(
                style: OutlinedButton.styleFrom(
                  backgroundColor: action.backgroundColor,
                  foregroundColor: action.textColor,
                  side: BorderSide.none,
                  minimumSize: Size.fromHeight(
                    action.height ?? tokens.spacing.tapGate,
                  ),
                ),
                onPressed: onDismiss,
                child: Text(l.scanNext, textAlign: TextAlign.center),
              ),
            ),
        ],
      ),
    );
    if (!admit) return content;
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onDismiss,
      child: content,
    );
  }
}

/// 4dp bar shrinking over 1.5 s until the camera returns. Hidden when the
/// system asks to reduce motion.
class HoldBar extends StatelessWidget {
  const HoldBar({super.key});

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    if (MediaQuery.disableAnimationsOf(context)) {
      return const SizedBox.shrink();
    }
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 1, end: 0),
      duration: ScanController.acceptHold,
      builder: (context, value, _) => Align(
        alignment: Alignment.centerLeft,
        child: FractionallySizedBox(
          widthFactor: value,
          child: SizedBox(
            height: tokens.spacing.xs,
            child: ColoredBox(color: tokens.colors.onInk),
          ),
        ),
      ),
    );
  }
}

class StopScanSheet extends StatelessWidget {
  const StopScanSheet({super.key, required this.title});
  final String title;

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    final l = AppLocalizations.of(context);
    final sheet = tokens.components.bottomSheet;
    return ColoredBox(
      color: sheet.backgroundColor ?? tokens.colors.surface,
      child: SafeArea(
        top: false,
        child: Padding(
          padding: EdgeInsets.all(sheet.padding ?? tokens.spacing.lg),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                title,
                style: tokens.typography.headlineSm.copyWith(
                  color: sheet.textColor,
                ),
              ),
              SizedBox(height: tokens.spacing.xl),
              ElevatedButton(
                onPressed: () => Navigator.of(context).pop(false),
                child: Text(l.scanKeepScanning, textAlign: TextAlign.center),
              ),
              SizedBox(height: tokens.spacing.sm),
              OutlinedButton(
                onPressed: () => Navigator.of(context).pop(true),
                child: Text(l.scanStopConfirm, textAlign: TextAlign.center),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class AccessDeniedNotice extends StatelessWidget {
  const AccessDeniedNotice({super.key, required this.onBack});
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    final l = AppLocalizations.of(context);
    final notice = tokens.components.noticeRevoked;
    return ListView(
      padding: EdgeInsets.all(tokens.spacing.marginMobile),
      children: [
        DecoratedBox(
          decoration: BoxDecoration(color: notice.backgroundColor),
          child: Padding(
            padding: EdgeInsets.all(notice.padding ?? tokens.spacing.lg),
            child: Text(
              l.checkinAccessDenied,
              style: notice.typography?.copyWith(color: notice.textColor),
            ),
          ),
        ),
        SizedBox(height: tokens.spacing.lg),
        OutlinedButton(onPressed: onBack, child: Text(l.backToEvents)),
      ],
    );
  }
}
