import 'dart:async';

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../core/theme/checker_tokens.dart';
import '../../l10n/app_localizations.dart';
import '../../l10n/failure_message.dart';
import '../../shared/checker_app_bar.dart';
import '../../shared/status_message.dart';
import '../events/assigned_event.dart';
import '../events/event_row.dart';
import '../tickets/offline_ticket.dart';
import 'session_controller.dart';

/// Choose a session and download its ticket data (CHECKER_TASKS task 4).
class SessionScreen extends StatefulWidget {
  const SessionScreen({
    super.key,
    required this.controller,
    required this.onStart,
  });
  final SessionController controller;

  /// Opens the scan screen for a fully downloaded session.
  final void Function(EventSession session, SessionDataset dataset) onStart;

  @override
  State<SessionScreen> createState() => _SessionScreenState();
}

class _SessionScreenState extends State<SessionScreen> {
  @override
  void initState() {
    super.initState();
    unawaited(widget.controller.load());
  }

  @override
  void dispose() {
    widget.controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final tokens = CheckerTokens.of(context);
    final c = widget.controller;
    return Scaffold(
      appBar: CheckerAppBar.forContext(context, l.sessionTitle),
      body: SafeArea(
        top: false,
        child: ListenableBuilder(
          listenable: c,
          builder: (context, _) {
            if (c.accessDenied) return const _AccessDenied();
            if (c.loading) return StatusMessage(message: l.loadingSessionData);
            final sessions = c.sessions;
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Expanded(
                  child: ListView(
                    padding: EdgeInsets.all(tokens.spacing.marginMobile),
                    children: [
                      _Header(event: c.event, clock: c.clock.venueDay),
                      SizedBox(height: tokens.spacing.xl),
                      if (sessions.isEmpty)
                        Text(l.emptySessions, style: tokens.typography.bodyMd)
                      else ...[
                        Text(l.chooseSession, style: tokens.typography.labelLg),
                        SizedBox(height: tokens.spacing.sm),
                        for (final session in sessions) ...[
                          _SessionRow(
                            session: session,
                            dataset: c.datasets[session.id],
                            selected: session.id == c.selectedId,
                            venueTime: c.clock.atVenue,
                            onTap: () => c.select(session.id),
                          ),
                          SizedBox(height: tokens.spacing.sm),
                        ],
                      ],
                    ],
                  ),
                ),
                if (sessions.isNotEmpty)
                  _ActionPanel(controller: c, onStart: widget.onStart),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({required this.event, required this.clock});
  final AvailableEvent event;
  final DateTime Function(DateTime) clock;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final tokens = CheckerTokens.of(context);
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        DateStub(day: clock(event.nextStart)),
        SizedBox(width: tokens.spacing.lg),
        Expanded(
          child: EventMetadata(
            name: event.event.name.inLocale(l.localeName),
            venue: event.event.venue.inLocale(l.localeName),
            sessionLabel: l.sessionsCount(event.sessions.length),
          ),
        ),
      ],
    );
  }
}

String _number(AppLocalizations l, int value) =>
    NumberFormat.decimalPattern(l.localeName).format(value);

String _dataStatus(
  AppLocalizations l,
  SessionDataset? dataset,
  DateTime Function(DateTime) venueTime,
) {
  if (dataset == null) return l.dataNotDownloaded;
  final completed = dataset.completedAt;
  if (completed == null) {
    return l.dataPartial(
      _number(l, dataset.downloaded),
      _number(l, dataset.total),
    );
  }
  return l.dataDownloaded(
    _number(l, dataset.downloaded),
    DateFormat.Hm(l.localeName).format(venueTime(completed)),
  );
}

class _SessionRow extends StatelessWidget {
  const _SessionRow({
    required this.session,
    required this.dataset,
    required this.selected,
    required this.venueTime,
    required this.onTap,
  });
  final EventSession session;
  final SessionDataset? dataset;
  final bool selected;
  final DateTime Function(DateTime) venueTime;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final tokens = CheckerTokens.of(context);
    final row = tokens.components.sessionRow;
    final active = tokens.components.sessionRowSelected;
    final foreground = selected ? active.textColor : row.textColor;
    final hm = DateFormat.Hm(l.localeName);
    final date = DateFormat.yMd(l.localeName);
    final start = venueTime(session.startsAt);
    final window = l.checkinWindow(
      hm.format(venueTime(session.checkinOpensAt)),
      hm.format(venueTime(session.checkinClosesAt)),
    );
    final status = _dataStatus(l, dataset, venueTime);
    return Semantics(
      button: true,
      selected: selected,
      child: Material(
        color: selected ? active.backgroundColor : row.backgroundColor,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(row.rounded ?? 0),
          side: BorderSide(color: tokens.colors.border),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          enableFeedback: false,
          child: ConstrainedBox(
            constraints: BoxConstraints(minHeight: tokens.spacing.tapGate),
            child: Padding(
              padding: EdgeInsets.all(row.padding ?? tokens.spacing.lg),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '${hm.format(start)} · ${date.format(start)}',
                    style: row.typography?.copyWith(color: foreground),
                  ),
                  SizedBox(height: tokens.spacing.xs),
                  Text(
                    window,
                    style: tokens.typography.bodySm.copyWith(color: foreground),
                  ),
                  SizedBox(height: tokens.spacing.xs),
                  Text(
                    status,
                    style: tokens.typography.bodySm.copyWith(
                      color: selected
                          ? tokens.colors.onInkMuted
                          : tokens.colors.inkSubtle,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _ActionPanel extends StatelessWidget {
  const _ActionPanel({required this.controller, required this.onStart});
  final SessionController controller;
  final void Function(EventSession session, SessionDataset dataset) onStart;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final tokens = CheckerTokens.of(context);
    final c = controller;
    final session = c.selected;
    final dataset = c.selectedDataset;
    final failure = c.failure;
    final complete = dataset != null && dataset.complete;
    final showProgress =
        dataset != null && (c.downloading || !dataset.complete);
    final String label;
    VoidCallback? action;
    if (session == null) {
      label = l.downloadTickets;
    } else if (c.downloading) {
      label = l.downloadingProgress(
        _number(l, dataset?.downloaded ?? 0),
        _number(l, dataset?.total ?? 0),
      );
    } else if (complete) {
      label = l.startScanning;
      action = () => onStart(session, dataset);
    } else {
      label = dataset == null ? l.downloadTickets : l.resumeDownload;
      action = () => unawaited(c.download());
    }
    final String? reason = session == null
        ? l.selectSessionFirst
        : (!complete && !c.downloading ? l.needDownloadFirst : null);
    return DecoratedBox(
      decoration: BoxDecoration(
        color: tokens.colors.surface,
        border: Border(top: BorderSide(color: tokens.colors.border)),
      ),
      child: Padding(
        padding: EdgeInsets.all(tokens.spacing.marginMobile),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: [
            if (showProgress) ...[
              _DownloadProgress(dataset: dataset),
              SizedBox(height: tokens.spacing.md),
            ],
            if (c.interrupted) ...[
              Text(
                l.downloadInterrupted,
                style: tokens.typography.bodySm.copyWith(
                  color: tokens.colors.danger,
                ),
              ),
              SizedBox(height: tokens.spacing.md),
            ],
            if (failure != null) ...[
              Text(
                failureMessage(l, failure),
                style: tokens.typography.bodySm.copyWith(
                  color: tokens.colors.danger,
                ),
              ),
              SizedBox(height: tokens.spacing.md),
            ],
            ElevatedButton(
              onPressed: action,
              child: Text(label, textAlign: TextAlign.center),
            ),
            if (reason != null) ...[
              SizedBox(height: tokens.spacing.sm),
              Text(
                reason,
                style: tokens.typography.bodySm.copyWith(
                  color: tokens.colors.inkSubtle,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _DownloadProgress extends StatelessWidget {
  const _DownloadProgress({required this.dataset});
  final SessionDataset dataset;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final tokens = CheckerTokens.of(context);
    final track = tokens.components.downloadProgress;
    final fill = tokens.components.downloadProgressFill;
    final ratio = dataset.total == 0
        ? 0.0
        : (dataset.downloaded / dataset.total).clamp(0.0, 1.0);
    final text = l.downloadProgress(
      _number(l, dataset.downloaded),
      _number(l, dataset.total),
    );
    return Semantics(
      label: text,
      excludeSemantics: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SizedBox(
            height: track.height,
            child: DecoratedBox(
              decoration: BoxDecoration(color: track.backgroundColor),
              child: FractionallySizedBox(
                alignment: Alignment.centerLeft,
                widthFactor: ratio,
                child: ColoredBox(
                  color: fill.backgroundColor ?? tokens.colors.ink,
                ),
              ),
            ),
          ),
          SizedBox(height: tokens.spacing.sm),
          Text(text, style: tokens.typography.bodySm),
        ],
      ),
    );
  }
}

class _AccessDenied extends StatelessWidget {
  const _AccessDenied();

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final tokens = CheckerTokens.of(context);
    final notice = tokens.components.noticeRevoked;
    return ListView(
      padding: EdgeInsets.all(tokens.spacing.marginMobile),
      children: [
        ColoredBox(
          color: notice.backgroundColor ?? tokens.colors.dangerSurface,
          child: Padding(
            padding: EdgeInsets.all(notice.padding ?? tokens.spacing.lg),
            child: Semantics(
              liveRegion: true,
              child: Text(l.checkinAccessDenied, style: notice.typography),
            ),
          ),
        ),
        SizedBox(height: tokens.spacing.lg),
        OutlinedButton(
          onPressed: () => Navigator.of(context).pop(),
          child: Text(l.backToEvents, textAlign: TextAlign.center),
        ),
      ],
    );
  }
}
