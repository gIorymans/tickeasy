import 'package:flutter/foundation.dart';

import '../../core/app_failure.dart';
import '../tickets/offline_ticket.dart';
import '../tickets/ticket_store.dart';
import 'ticket_lookup_repository.dart';

/// Search state and manual check-in of one session (CHECKER_TASKS task 8).
class LookupController extends ChangeNotifier {
  LookupController({
    required this.accountId,
    required this.dataset,
    required this.store,
    required this.repository,
  });
  final String accountId;
  final SessionDataset dataset;
  final TicketStore store;
  final TicketLookupRepository repository;

  List<OfflineTicket> results = const [];
  final Set<String> selected = {};
  bool searching = false;
  bool submitting = false;

  /// False after an online search failed for lack of network.
  bool online = true;

  /// The query of the last search that found no valid ticket.
  String? notFoundQuery;
  AppFailure? failure;

  /// Tickets checked in by the latest submit, and those the device refused.
  List<OfflineTicket> accepted = const [];
  List<OfflineVerdict> refused = const [];

  Future<void> searchPhone(String phone) => _search(
    phone,
    () => store.findByPhone(accountId, dataset.sessionId, phone),
  );

  Future<void> searchOnline(String query) => _search(
    query,
    () => repository.search(
      eventId: dataset.eventId,
      sessionId: dataset.sessionId,
      query: query,
    ),
  );

  Future<void> _search(
    String query,
    Future<List<OfflineTicket>> Function() load,
  ) async {
    if (searching || submitting || query.trim().isEmpty) return;
    searching = true;
    failure = null;
    notFoundQuery = null;
    accepted = const [];
    refused = const [];
    notifyListeners();
    try {
      final found = await load();
      results = found
          .where(
            (t) =>
                t.status == TicketStatus.valid &&
                t.sessionId == dataset.sessionId,
          )
          .toList();
      selected.clear();
      if (results.isEmpty) notFoundQuery = query.trim();
    } on AppFailure catch (e) {
      if (e.kind == FailureKind.network) online = false;
      failure = e;
    } finally {
      searching = false;
      notifyListeners();
    }
  }

  void toggle(String ticketId) {
    if (submitting) return;
    if (!selected.remove(ticketId)) selected.add(ticketId);
    notifyListeners();
  }

  /// Checks the selected tickets in on the device and queues them with
  /// method MANUAL. Repeated taps are ignored while a submit is running.
  Future<void> checkIn() async {
    if (submitting || selected.isEmpty) return;
    submitting = true;
    failure = null;
    notifyListeners();
    try {
      final ids = results.map((t) => t.id).where(selected.contains).toList();
      final verdicts = await store.checkInManual(
        accountId: accountId,
        eventId: dataset.eventId,
        sessionId: dataset.sessionId,
        ticketIds: ids,
        scannedAt: dataset.nowUtc(),
      );
      accepted = [
        for (final v in verdicts)
          if (v case OfflineVerdict(
            result: ScanResult.accepted,
            ticket: final OfflineTicket ticket,
          ))
            ticket,
      ];
      refused = verdicts.where((v) => v.result != ScanResult.accepted).toList();
      results = const [];
      selected.clear();
    } on AppFailure catch (e) {
      failure = e;
    } finally {
      submitting = false;
      notifyListeners();
    }
  }
}
