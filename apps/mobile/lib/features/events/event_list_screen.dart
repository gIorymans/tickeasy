import 'dart:async';

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/theme/checker_tokens.dart';
import '../../l10n/app_localizations.dart';
import '../../l10n/failure_message.dart';
import '../../shared/status_message.dart';
import '../../shared/checker_app_bar.dart';
import 'assigned_event.dart';
import 'event_controller.dart';
import 'event_row.dart';

class EventListScreen extends StatelessWidget {
  const EventListScreen({
    super.key,
    required this.controller,
    required this.onEvent,
    required this.onAccount,
  });
  final EventController controller;
  final ValueChanged<AvailableEvent> onEvent;
  final VoidCallback onAccount;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final tokens = CheckerTokens.of(context);
    return Scaffold(
      appBar: CheckerAppBar.forContext(
        context,
        l.eventTitle,
        hasBack: false,
        actions: [
          IconButton(
            tooltip: l.accountTitle,
            onPressed: onAccount,
            icon: const Icon(LucideIcons.circleUser),
          ),
          SizedBox(width: tokens.spacing.sm),
        ],
      ),
      body: SafeArea(
        top: false,
        child: ListenableBuilder(
          listenable: controller,
          builder: (context, _) {
            final failure = controller.failure;
            final items = controller.events;
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (controller.offline)
                  ColoredBox(
                    color: tokens.colors.warningSurface,
                    child: Padding(
                      padding: EdgeInsets.all(tokens.spacing.lg),
                      child: Text(
                        l.offlineNotice,
                        style: tokens.typography.bodySm,
                      ),
                    ),
                  ),
                Expanded(
                  child: controller.loading
                      ? const EventLoadingState()
                      : failure != null
                      ? ListView(
                          children: [
                            StatusMessage(
                              message: failureMessage(l, failure),
                              error: true,
                            ),
                          ],
                        )
                      : items.isEmpty
                      ? ListView(
                          children: [
                            StatusMessage(
                              message: controller.offline
                                  ? l.emptyOfflineEvents
                                  : l.emptyEvents,
                            ),
                          ],
                        )
                      : ListView.builder(
                          itemCount: items.length,
                          itemBuilder: (context, index) {
                            final item = items[index];
                            final day = controller.groupDay(item);
                            final showGroup =
                                index == 0 ||
                                controller.groupDay(items[index - 1]) != day;
                            return Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                if (showGroup)
                                  EventDayHeading(
                                    day: day,
                                    today: controller.clock.venueDay(
                                      controller.clock.nowUtc(),
                                    ),
                                  ),
                                EventRow(
                                  available: item,
                                  clock: controller.clock,
                                  groupDay: day,
                                  onTap: () => onEvent(item),
                                ),
                                const Divider(),
                              ],
                            );
                          },
                        ),
                ),
                Padding(
                  padding: EdgeInsets.all(tokens.spacing.marginMobile),
                  child: OutlinedButton(
                    onPressed: controller.loading
                        ? null
                        : () => unawaited(controller.load()),
                    child: Text(
                      failure != null ? l.retry : l.refreshEvents,
                      textAlign: TextAlign.center,
                    ),
                  ),
                ),
                if (controller.loading)
                  Padding(
                    padding: EdgeInsets.only(
                      left: tokens.spacing.lg,
                      right: tokens.spacing.lg,
                      bottom: tokens.spacing.lg,
                    ),
                    child: Text(
                      l.loadingEvents,
                      style: tokens.typography.bodySm,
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

class EventDayHeading extends StatelessWidget {
  const EventDayHeading({super.key, required this.day, required this.today});
  final DateTime day;
  final DateTime today;

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    final l = AppLocalizations.of(context);
    return Padding(
      padding: EdgeInsets.all(tokens.spacing.lg),
      child: Semantics(
        header: true,
        child: Text(
          day == today ? l.today : DateFormat.yMMMMd(l.localeName).format(day),
          style: tokens.typography.labelMd,
        ),
      ),
    );
  }
}

class EventLoadingState extends StatelessWidget {
  const EventLoadingState({super.key});

  @override
  Widget build(BuildContext context) {
    final tokens = CheckerTokens.of(context);
    return ExcludeSemantics(
      child: ListView.builder(
        itemCount: 3,
        itemBuilder: (context, index) {
          return Padding(
            padding: EdgeInsets.all(tokens.spacing.lg),
            child: SizedBox(
              height: tokens.spacing.topBar,
              child: ColoredBox(color: tokens.colors.border),
            ),
          );
        },
      ),
    );
  }
}
