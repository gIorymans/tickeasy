import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../core/gate_clock.dart';
import '../../core/theme/checker_tokens.dart';
import '../../l10n/app_localizations.dart';
import 'assigned_event.dart';

class EventRow extends StatelessWidget {
  const EventRow({
    super.key,
    required this.available,
    required this.clock,
    required this.groupDay,
    required this.onTap,
  });
  final AvailableEvent available;
  final GateClock clock;
  final DateTime groupDay;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    final l = AppLocalizations.of(context);
    final name = available.event.name.inLocale(l.localeName);
    final venue = available.event.venue.inLocale(l.localeName);
    final today = clock.venueDay(clock.nowUtc());
    final todayCount = available.sessions
        .where((s) => clock.venueDay(s.startsAt) == today)
        .length;
    final sessionLabel = todayCount > 0
        ? l.todaySessionsCount(todayCount)
        : l.sessionsCount(available.sessions.length);
    final scaled = MediaQuery.textScalerOf(context)
        .scale(tokens.typography.bodyMd.fontSize ?? tokens.spacing.lg);
    final largeText = scaled > tokens.spacing.xl;
    final metadata = EventMetadata(
      name: name,
      venue: venue,
      sessionLabel: sessionLabel,
    );
    return Semantics(
      button: true,
      label:
          '${DateFormat.yMMMMd(l.localeName).format(groupDay)}, $name, $venue, $sessionLabel',
      excludeSemantics: true,
      child: Material(
        color: tokens.colors.surface,
        child: InkWell(
          onTap: onTap,
          enableFeedback: false,
          child: Padding(
            padding: EdgeInsets.all(tokens.spacing.lg),
            child: largeText
                ? Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      DateStub(day: groupDay),
                      SizedBox(height: tokens.spacing.md),
                      metadata,
                    ],
                  )
                : Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      DateStub(day: groupDay),
                      SizedBox(width: tokens.spacing.lg),
                      Expanded(child: metadata),
                    ],
                  ),
          ),
        ),
      ),
    );
  }
}

class DateStub extends StatelessWidget {
  const DateStub({super.key, required this.day});
  final DateTime day;

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    final l = AppLocalizations.of(context);
    return DecoratedBox(
      decoration: BoxDecoration(
        color: tokens.colors.primary,
        borderRadius: BorderRadius.circular(tokens.rounded.sm),
      ),
      child: ConstrainedBox(
        constraints: BoxConstraints(
          minWidth: tokens.components.dateStub.width ?? tokens.spacing.topBar,
        ),
        child: Padding(
          padding: EdgeInsets.all(tokens.spacing.sm),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                DateFormat('dd', l.localeName).format(day),
                style: tokens.typography.stubDate.copyWith(
                  color: tokens.colors.onPrimary,
                ),
              ),
              SizedBox(height: tokens.spacing.xs),
              Text(
                l.localeName == 'en'
                    ? DateFormat.MMM('en').format(day)
                    : l.monthNumber(day.month),
                style: tokens.typography.labelSm.copyWith(
                  color: tokens.colors.onPrimary,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class EventMetadata extends StatelessWidget {
  const EventMetadata({
    super.key,
    required this.name,
    required this.venue,
    required this.sessionLabel,
  });
  final String name;
  final String venue;
  final String sessionLabel;

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          name,
          maxLines: 2,
          overflow: TextOverflow.ellipsis,
          style: tokens.typography.headlineSm,
        ),
        SizedBox(height: tokens.spacing.sm),
        Text(
          '$venue · $sessionLabel',
          style: tokens.typography.bodySm.copyWith(
            color: tokens.colors.inkSubtle,
          ),
        ),
      ],
    );
  }
}
