import 'dart:async';

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../core/theme/checker_tokens.dart';
import '../../l10n/app_localizations.dart';
import '../../l10n/failure_message.dart';
import '../../shared/checker_app_bar.dart';
import '../../shared/status_message.dart';
import '../tickets/offline_ticket.dart';
import 'sync_controller.dart';
import 'sync_models.dart';

/// Sync screen: pending count, batch progress, last sync time, "Đồng bộ
/// ngay" and the list of scans rejected on sync (First-Scan Wins).
class SyncScreen extends StatefulWidget {
  const SyncScreen({super.key, required this.controller});
  final SyncController controller;

  @override
  State<SyncScreen> createState() => _SyncScreenState();
}

class _SyncScreenState extends State<SyncScreen> {
  @override
  void initState() {
    super.initState();
    unawaited(widget.controller.markRejectedSeen());
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final tokens = CheckerTokens.of(context);
    final c = widget.controller;
    return Scaffold(
      appBar: CheckerAppBar.forContext(context, l.syncTitle),
      body: SafeArea(
        top: false,
        child: ListenableBuilder(
          listenable: c,
          builder: (context, _) {
            final failure = c.failure;
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Expanded(
                  child: ListView(
                    padding: EdgeInsets.all(tokens.spacing.marginMobile),
                    children: [
                      _SyncRow(controller: c),
                      if (failure != null)
                        StatusMessage(
                          message: failureMessage(l, failure),
                          error: true,
                        ),
                      SizedBox(height: tokens.spacing.xl),
                      Text(
                        l.syncRejectedTitle,
                        style: tokens.typography.headlineSm,
                      ),
                      SizedBox(height: tokens.spacing.sm),
                      Text(
                        c.rejected.isEmpty
                            ? l.syncRejectedEmpty
                            : l.syncRejectedHint,
                        style: tokens.typography.bodySm.copyWith(
                          color: tokens.colors.inkMuted,
                        ),
                      ),
                      for (final r in c.rejected) ...[
                        SizedBox(height: tokens.spacing.sm),
                        RejectedScanRow(scan: r, venueTime: c.clock.atVenue),
                      ],
                    ],
                  ),
                ),
                Padding(
                  padding: EdgeInsets.all(tokens.spacing.marginMobile),
                  child: ElevatedButton(
                    onPressed: c.syncing || c.pending == 0
                        ? null
                        : () => unawaited(c.syncNow()),
                    child: Text(l.syncNowAction, textAlign: TextAlign.center),
                  ),
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _SyncRow extends StatelessWidget {
  const _SyncRow({required this.controller});
  final SyncController controller;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final tokens = CheckerTokens.of(context);
    final style = tokens.components.syncRow;
    final c = controller;
    final last = c.lastSyncedAt;
    final lastText = last == null
        ? l.syncNever
        : l.syncLastAt(
            DateFormat.Hms(l.localeName).format(c.clock.atVenue(last)),
          );
    return Container(
      color: style.backgroundColor,
      padding: EdgeInsets.all(style.padding ?? tokens.spacing.lg),
      child: Semantics(
        liveRegion: true,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              c.pending == 0 ? l.syncAllDone : l.syncPending(c.pending),
              style: tokens.typography.labelLg.copyWith(color: style.textColor),
            ),
            if (c.syncing) ...[
              SizedBox(height: tokens.spacing.xs),
              Text(
                l.syncInProgress(c.sent, c.total),
                style: style.typography?.copyWith(color: style.textColor),
              ),
            ],
            SizedBox(height: tokens.spacing.xs),
            Text(
              lastText,
              style: style.typography?.copyWith(color: tokens.colors.inkMuted),
            ),
          ],
        ),
      ),
    );
  }
}

/// One scan the device accepted offline but the server rejected.
class RejectedScanRow extends StatelessWidget {
  const RejectedScanRow({
    super.key,
    required this.scan,
    required this.venueTime,
  });
  final RejectedScan scan;
  final DateTime Function(DateTime utc) venueTime;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final tokens = CheckerTokens.of(context);
    final style = tokens.components.syncRowRejected;
    final tag = tokens.components.statusTagRejected;
    final hms = DateFormat.Hms(l.localeName);
    final first = scan.serverCheckedInAt;
    final server = switch (scan.serverResult) {
      ScanResult.alreadyCheckedIn when first != null => l.syncServerUsedAt(
        hms.format(venueTime(first)),
      ),
      ScanResult.alreadyCheckedIn => l.syncServerAlreadyUsed,
      ScanResult.invalid => l.syncServerInvalid,
      ScanResult.wrongSession => l.syncServerWrongSession,
      ScanResult.wrongEvent => l.syncServerWrongEvent,
      ScanResult.accepted => l.syncServerAccepted,
    };
    final ticket = [
      scan.ticketClassName,
      scan.seatLabel,
    ].whereType<String>().join(' · ');
    final text = style.typography?.copyWith(color: style.textColor);
    return Container(
      color: style.backgroundColor,
      padding: EdgeInsets.all(style.padding ?? tokens.spacing.lg),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            decoration: BoxDecoration(
              color: tag.backgroundColor,
              borderRadius: BorderRadius.circular(tag.rounded ?? 0),
            ),
            padding: EdgeInsets.all(tag.padding ?? tokens.spacing.xs),
            child: Text(
              l.syncRejectedTag,
              style: tag.typography?.copyWith(color: tag.textColor),
            ),
          ),
          SizedBox(height: tokens.spacing.sm),
          if (ticket.isNotEmpty)
            Text(
              ticket,
              style: tokens.typography.labelLg.copyWith(color: style.textColor),
            ),
          if (scan.maskedName case final name?) Text(name, style: text),
          Text(
            l.syncScannedAt(hms.format(venueTime(scan.scannedAt))),
            style: text,
          ),
          Text(server, style: text),
        ],
      ),
    );
  }
}
