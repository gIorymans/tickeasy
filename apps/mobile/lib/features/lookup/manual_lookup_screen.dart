import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:intl/intl.dart';

import '../../core/app_config.dart';
import '../../core/app_failure.dart';
import '../../core/gate_clock.dart';
import '../../core/theme/checker_tokens.dart';
import '../../data/mock/lookup_fixtures.dart';
import '../../l10n/app_localizations.dart';
import '../../l10n/failure_message.dart';
import '../../shared/checker_app_bar.dart';
import '../../shared/status_message.dart';
import '../events/assigned_event.dart';
import '../tickets/offline_ticket.dart';
import '../tickets/ticket_store.dart';
import 'lookup_controller.dart';
import 'ticket_lookup_repository.dart';

/// Manual ticket lookup and check-in for the session being scanned
/// (CHECKER_TASKS task 8). Phone search works offline; name or order code
/// search is online only.
class ManualLookupScreen extends StatefulWidget {
  const ManualLookupScreen({
    super.key,
    required this.accountId,
    required this.session,
    required this.dataset,
    required this.store,
    required this.clock,
    this.repository,
  });
  final String accountId;
  final EventSession session;
  final SessionDataset dataset;
  final TicketStore store;
  final GateClock clock;

  /// Online search source; defaults to mock or unconfigured by build mode.
  final TicketLookupRepository? repository;

  @override
  State<ManualLookupScreen> createState() => _ManualLookupScreenState();
}

class _ManualLookupScreenState extends State<ManualLookupScreen> {
  late final LookupController _c = LookupController(
    accountId: widget.accountId,
    dataset: widget.dataset,
    store: widget.store,
    repository:
        widget.repository ??
        (AppConfig.useMock
            ? MockTicketLookupRepository()
            : UnconfiguredTicketLookupRepository()),
  );
  final _phone = TextEditingController();
  final _query = TextEditingController();

  @override
  void dispose() {
    _c.dispose();
    _phone.dispose();
    _query.dispose();
    super.dispose();
  }

  void _searchPhone() => unawaited(_c.searchPhone(_phone.text));
  void _searchOnline() => unawaited(_c.searchOnline(_query.text));

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final tokens = CheckerTokens.of(context);
    final time = DateFormat.Hm(l.localeName)
        .format(widget.clock.atVenue(widget.session.startsAt));
    return Scaffold(
      backgroundColor: tokens.colors.neutral,
      appBar: CheckerAppBar.forContext(context, l.manualTitle),
      body: SafeArea(
        top: false,
        child: ListenableBuilder(
          listenable: _c,
          builder: (context, _) {
            final failure = _c.failure;
            final notFound = _c.notFoundQuery;
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Expanded(
                  child: ListView(
                    padding: EdgeInsets.all(tokens.spacing.marginMobile),
                    children: [
                      _SearchField(
                        controller: _phone,
                        label: l.lookupPhoneLabel,
                        phone: true,
                        enabled: !_c.searching,
                        onSubmit: _searchPhone,
                      ),
                      SizedBox(height: tokens.spacing.lg),
                      if (_c.online)
                        _SearchField(
                          controller: _query,
                          label: l.lookupOnlineLabel,
                          phone: false,
                          enabled: !_c.searching,
                          onSubmit: _searchOnline,
                        )
                      else
                        Text(
                          l.lookupOnlineHidden,
                          style: tokens.typography.bodySm.copyWith(
                            color: tokens.colors.inkMuted,
                          ),
                        ),
                      SizedBox(height: tokens.spacing.lg),
                      if (_c.accepted.isNotEmpty)
                        _AcceptedBlock(tickets: _c.accepted),
                      if (_c.refused.isNotEmpty)
                        StatusMessage(
                          message: l.lookupRefused(_c.refused.length),
                          error: true,
                        ),
                      if (failure != null &&
                          failure.kind != FailureKind.network)
                        StatusMessage(
                          message: failureMessage(l, failure.kind),
                          error: true,
                        ),
                      if (notFound != null)
                        StatusMessage(
                          message:
                              '${l.lookupNotFound(notFound, time)} '
                              '${l.lookupCheckAgain}',
                        ),
                      for (final ticket in _c.results) ...[
                        _TicketRow(
                          ticket: ticket,
                          selected: _c.selected.contains(ticket.id),
                          onTap: () => _c.toggle(ticket.id),
                        ),
                        SizedBox(height: tokens.spacing.sm),
                      ],
                    ],
                  ),
                ),
                if (_c.results.isNotEmpty)
                  Padding(
                    padding: EdgeInsets.all(tokens.spacing.marginMobile),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Text(
                          l.lookupVerifyHint,
                          style: tokens.typography.bodySm,
                        ),
                        SizedBox(height: tokens.spacing.sm),
                        ElevatedButton(
                          onPressed: _c.selected.isEmpty || _c.submitting
                              ? null
                              : () => unawaited(_c.checkIn()),
                          child: Text(
                            l.lookupCheckIn(_c.selected.length),
                            textAlign: TextAlign.center,
                          ),
                        ),
                      ],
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

class _SearchField extends StatelessWidget {
  const _SearchField({
    required this.controller,
    required this.label,
    required this.phone,
    required this.enabled,
    required this.onSubmit,
  });
  final TextEditingController controller;
  final String label;
  final bool phone;
  final bool enabled;
  final VoidCallback onSubmit;

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    final l = AppLocalizations.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(label, style: tokens.typography.labelMd),
        SizedBox(height: tokens.spacing.xs),
        TextField(
          controller: controller,
          autofocus: phone,
          enabled: enabled,
          keyboardType: phone ? TextInputType.phone : TextInputType.text,
          inputFormatters: phone
              ? [FilteringTextInputFormatter.allow(RegExp('[0-9+ ]'))]
              : null,
          textInputAction: TextInputAction.search,
          onSubmitted: (_) => onSubmit(),
        ),
        SizedBox(height: tokens.spacing.sm),
        OutlinedButton(
          onPressed: enabled ? onSubmit : null,
          child: Text(l.lookupSearch, textAlign: TextAlign.center),
        ),
      ],
    );
  }
}

String _classSeat(AppLocalizations l, OfflineTicket t) =>
    '${t.ticketClassName ?? ''} · ${t.seatLabel ?? l.lookupNoSeat}';

class _TicketRow extends StatelessWidget {
  const _TicketRow({
    required this.ticket,
    required this.selected,
    required this.onTap,
  });
  final OfflineTicket ticket;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    final l = AppLocalizations.of(context);
    final row = tokens.components.lookupTicketRow;
    final selectedRow = tokens.components.lookupTicketRowSelected;
    final fg =
        (selected ? selectedRow.textColor : row.textColor) ?? tokens.colors.ink;
    final tag = tokens.components.statusTagValid;
    return Semantics(
      checked: selected,
      button: true,
      child: Material(
        color: selected ? selectedRow.backgroundColor : row.backgroundColor,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(tokens.rounded.md),
          side: BorderSide(color: tokens.colors.border),
        ),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(tokens.rounded.md),
          child: Padding(
            padding: EdgeInsets.all(row.padding ?? tokens.spacing.lg),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                ExcludeSemantics(
                  child: Checkbox(
                    value: selected,
                    onChanged: (_) => onTap(),
                    side: BorderSide(color: fg, width: 1.5),
                    checkColor: tokens.colors.ink,
                    fillColor: WidgetStateProperty.resolveWith(
                      (states) => states.contains(WidgetState.selected)
                          ? tokens.colors.onInk
                          : null,
                    ),
                  ),
                ),
                SizedBox(width: tokens.spacing.sm),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        _classSeat(l, ticket),
                        style: (row.typography ?? tokens.typography.labelLg)
                            .copyWith(color: fg),
                      ),
                      SizedBox(height: tokens.spacing.xs),
                      Text(
                        [
                          ticket.maskedName,
                          ticket.maskedPhone,
                        ].whereType<String>().join(' · '),
                        style: tokens.typography.bodySm.copyWith(color: fg),
                      ),
                      SizedBox(height: tokens.spacing.xs),
                      Container(
                        padding: EdgeInsets.all(tag.padding ?? 0),
                        decoration: BoxDecoration(
                          color: tag.backgroundColor,
                          borderRadius: BorderRadius.circular(tag.rounded ?? 0),
                        ),
                        child: Text(
                          l.lookupStatusValid,
                          style: (tag.typography ?? tokens.typography.labelSm)
                              .copyWith(color: tag.textColor),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _AcceptedBlock extends StatelessWidget {
  const _AcceptedBlock({required this.tickets});
  final List<OfflineTicket> tickets;

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    final l = AppLocalizations.of(context);
    final block = tokens.components.verdictAccept;
    final detail = tokens.components.verdictDetail;
    return Semantics(
      liveRegion: true,
      child: Container(
        padding: EdgeInsets.all(block.padding ?? tokens.spacing.xl),
        color: block.backgroundColor,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              l.lookupAccepted(tickets.length),
              style: (block.typography ?? tokens.typography.verdict).copyWith(
                color: block.textColor,
              ),
            ),
            SizedBox(height: tokens.spacing.sm),
            for (final t in tickets)
              Text(
                _classSeat(l, t),
                style: (detail.typography ?? tokens.typography.verdictDetail)
                    .copyWith(color: detail.textColor),
              ),
          ],
        ),
      ),
    );
  }
}
