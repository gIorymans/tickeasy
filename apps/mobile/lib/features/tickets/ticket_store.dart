import 'dart:convert';
import 'dart:math';

import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:sqflite_sqlcipher/sqflite.dart';

import '../../core/app_config.dart';
import '../../core/app_failure.dart';
import '../sync/sync_controller.dart';
import '../sync/sync_models.dart';
import 'offline_ticket.dart';
import 'qr_verifier.dart';

/// Device storage for offline check-in: tickets of downloaded sessions, the
/// session check-in window with clockOffset, and the sync queue.
///
/// Every row is scoped by account. The raw phone number is never stored.
/// Encrypted at rest with SQLCipher; the random 256-bit key lives only in
/// Android Keystore / iOS Keychain backed secure storage. All access goes
/// through [_open].
class TicketStore implements SyncQueue {
  Future<Database>? _opening;
  final _random = Random.secure();

  static const _tables = [
    'tickets',
    'datasets',
    'scan_queue',
    'sync_rejections',
  ];

  Future<Database> _database() => _opening ??= _open();

  static const _vault = FlutterSecureStorage(
    iOptions: IOSOptions(
      accessibility: KeychainAccessibility.first_unlock_this_device,
    ),
  );

  /// Reads the database key, creating a random one on first use. A missing
  /// key with an existing file means the data is unreadable: start over.
  Future<String> _key(String path) async {
    final name = AppConfig.useMock ? 'mock_ticket_db_key' : 'ticket_db_key';
    final saved = await _vault.read(key: name);
    if (saved != null) return saved;
    await deleteDatabase(path);
    final bytes = List<int>.generate(32, (_) => _random.nextInt(256));
    final key = base64Url.encode(bytes);
    await _vault.write(key: name, value: key);
    return key;
  }

  Future<Database> _open() async {
    try {
      final directory = await getDatabasesPath();
      final mode = AppConfig.useMock ? 'mock' : 'live';
      // Plain-text database from before encryption; never reopened.
      await deleteDatabase('$directory/checker_tickets_$mode.db');
      final path = '$directory/checker_tickets_enc_$mode.db';
      return await openDatabase(
        path,
        password: await _key(path),
        version: 1,
        onCreate: (db, _) async {
          await db.execute(
            'CREATE TABLE tickets ('
            'account_id TEXT NOT NULL, id TEXT NOT NULL, '
            'event_id TEXT NOT NULL, session_id TEXT NOT NULL, '
            'status TEXT NOT NULL, qr_secret_hash TEXT NOT NULL, '
            'phone_hash TEXT NOT NULL, checked_in_at INTEGER, '
            'ticket_class_name TEXT, seat_label TEXT, '
            'masked_name TEXT, masked_phone TEXT, '
            'PRIMARY KEY (account_id, id))',
          );
          await db.execute(
            'CREATE INDEX tickets_phone ON tickets '
            '(account_id, session_id, phone_hash)',
          );
          await db.execute(
            'CREATE TABLE datasets ('
            'account_id TEXT NOT NULL, session_id TEXT NOT NULL, '
            'event_id TEXT NOT NULL, opens_at INTEGER NOT NULL, '
            'closes_at INTEGER NOT NULL, clock_offset_ms INTEGER NOT NULL, '
            'total INTEGER NOT NULL, next_page INTEGER NOT NULL, '
            'completed_at INTEGER, '
            'PRIMARY KEY (account_id, session_id))',
          );
          await db.execute(
            'CREATE TABLE scan_queue ('
            'scan_id TEXT PRIMARY KEY, account_id TEXT NOT NULL, '
            'event_id TEXT NOT NULL, session_id TEXT NOT NULL, '
            'ticket_id TEXT NOT NULL, method TEXT NOT NULL, '
            'qr_payload TEXT, scanned_at INTEGER NOT NULL, '
            'local_result TEXT NOT NULL)',
          );
          await db.execute(
            'CREATE TABLE sync_rejections ('
            'scan_id TEXT PRIMARY KEY, account_id TEXT NOT NULL, '
            'event_id TEXT NOT NULL, session_id TEXT NOT NULL, '
            'scanned_at INTEGER NOT NULL, server_result TEXT NOT NULL, '
            'server_checked_in_at INTEGER, ticket_class_name TEXT, '
            'seat_label TEXT, masked_name TEXT, seen INTEGER NOT NULL)',
          );
          await db.execute(
            'CREATE TABLE sync_state ('
            'account_id TEXT PRIMARY KEY, last_synced_at INTEGER NOT NULL)',
          );
        },
      );
    } on DatabaseException {
      _opening = null;
      throw const AppFailure(FailureKind.storage);
    } on PlatformException {
      _opening = null;
      throw const AppFailure(FailureKind.storage);
    }
  }

  Future<T> _guard<T>(Future<T> Function(Database db) action) async {
    try {
      return await action(await _database());
    } on DatabaseException {
      throw const AppFailure(FailureKind.storage);
    } on FormatException {
      throw const AppFailure(FailureKind.malformed);
    } on TypeError {
      throw const AppFailure(FailureKind.malformed);
    }
  }

  /// Random UUID v4 for `scanId` (also checkin_scans.id on the server).
  @override
  String newScanId() {
    final bytes = List<int>.generate(16, (_) => _random.nextInt(256));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    final hex = bytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join();
    return '${hex.substring(0, 8)}-${hex.substring(8, 12)}-'
        '${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20)}';
  }

  // ---------------------------------------------------------------- dataset

  /// Download state of a session, or null if nothing was downloaded.
  Future<SessionDataset?> dataset(String accountId, String sessionId) =>
      _guard((db) async {
        final rows = await db.query(
          'datasets',
          where: 'account_id = ? AND session_id = ?',
          whereArgs: [accountId, sessionId],
        );
        if (rows.isEmpty) return null;
        final count = await _ticketCount(db, accountId, sessionId);
        return _datasetFrom(rows.first, count);
      });

  /// Download states of all sessions of this account, keyed by session ID.
  @override
  Future<Map<String, SessionDataset>> datasets(String accountId) =>
      _guard((db) async {
        final rows = await db.query(
          'datasets',
          where: 'account_id = ?',
          whereArgs: [accountId],
        );
        final result = <String, SessionDataset>{};
        for (final row in rows) {
          final sessionId = row['session_id'] as String;
          final count = await _ticketCount(db, accountId, sessionId);
          result[sessionId] = _datasetFrom(row, count);
        }
        return result;
      });

  Future<int> _ticketCount(
    DatabaseExecutor db,
    String accountId,
    String sessionId,
  ) async =>
      Sqflite.firstIntValue(
        await db.rawQuery(
          'SELECT COUNT(*) FROM tickets WHERE account_id = ? AND session_id = ?',
          [accountId, sessionId],
        ),
      ) ??
      0;

  SessionDataset _datasetFrom(Map<String, Object?> row, int downloaded) {
    final completed = row['completed_at'] as int?;
    return SessionDataset(
      eventId: row['event_id'] as String,
      sessionId: row['session_id'] as String,
      checkinOpensAt: _utc(row['opens_at'] as int),
      checkinClosesAt: _utc(row['closes_at'] as int),
      clockOffset: Duration(milliseconds: row['clock_offset_ms'] as int),
      total: row['total'] as int,
      downloaded: downloaded,
      nextPage: row['next_page'] as int,
      completedAt: completed == null ? null : _utc(completed),
    );
  }

  /// Commits one downloaded page atomically: tickets, window, clockOffset
  /// (serverTime minus device time) and the next page to resume from.
  /// Page 0 replaces any previous tickets of the session. [completedAt] is
  /// set when [TicketPage.hasNext] is false.
  Future<SessionDataset> savePage({
    required String accountId,
    required String eventId,
    required String sessionId,
    required TicketPage page,
  }) => _guard((db) async {
    final offset = page.serverTime.difference(DateTime.now().toUtc());
    await db.transaction((txn) async {
      if (page.page == 0) {
        await txn.delete(
          'tickets',
          where: 'account_id = ? AND session_id = ?',
          whereArgs: [accountId, sessionId],
        );
      }
      final batch = txn.batch();
      for (final ticket in page.tickets) {
        if (ticket.sessionId != sessionId || ticket.eventId != eventId) {
          throw const FormatException('Ticket outside requested session');
        }
        batch.insert(
          'tickets',
          _ticketRow(accountId, ticket),
          conflictAlgorithm: ConflictAlgorithm.replace,
        );
      }
      await batch.commit(noResult: true);
      await txn.insert('datasets', {
        'account_id': accountId,
        'session_id': sessionId,
        'event_id': eventId,
        'opens_at': page.checkinOpensAt.millisecondsSinceEpoch,
        'closes_at': page.checkinClosesAt.millisecondsSinceEpoch,
        'clock_offset_ms': offset.inMilliseconds,
        'total': page.total,
        'next_page': page.page + 1,
        'completed_at': page.hasNext
            ? null
            : DateTime.now().toUtc().add(offset).millisecondsSinceEpoch,
      }, conflictAlgorithm: ConflictAlgorithm.replace);
    });
    final saved = await db.query(
      'datasets',
      where: 'account_id = ? AND session_id = ?',
      whereArgs: [accountId, sessionId],
    );
    return _datasetFrom(
      saved.first,
      await _ticketCount(db, accountId, sessionId),
    );
  });

  Map<String, Object?> _ticketRow(String accountId, OfflineTicket t) => {
    'account_id': accountId,
    'id': t.id,
    'event_id': t.eventId,
    'session_id': t.sessionId,
    'status': t.status.code,
    'qr_secret_hash': t.qrSecretHash,
    'phone_hash': t.phoneHash,
    'checked_in_at': t.checkedInAt?.millisecondsSinceEpoch,
    'ticket_class_name': t.ticketClassName,
    'seat_label': t.seatLabel,
    'masked_name': t.maskedName,
    'masked_phone': t.maskedPhone,
  };

  OfflineTicket _ticketFrom(Map<String, Object?> row) {
    final checkedIn = row['checked_in_at'] as int?;
    return OfflineTicket(
      id: row['id'] as String,
      eventId: row['event_id'] as String,
      sessionId: row['session_id'] as String,
      status: TicketStatus.parse(row['status'] as String),
      qrSecretHash: row['qr_secret_hash'] as String,
      phoneHash: row['phone_hash'] as String,
      checkedInAt: checkedIn == null ? null : _utc(checkedIn),
      ticketClassName: row['ticket_class_name'] as String?,
      seatLabel: row['seat_label'] as String?,
      maskedName: row['masked_name'] as String?,
      maskedPhone: row['masked_phone'] as String?,
    );
  }

  static DateTime _utc(int ms) =>
      DateTime.fromMillisecondsSinceEpoch(ms, isUtc: true);

  // ---------------------------------------------------------------- tickets

  /// Reads one ticket of this account by ID (any session on the device).
  Future<OfflineTicket?> ticket(String accountId, String ticketId) =>
      _guard((db) => _readTicket(db, accountId, ticketId));

  Future<OfflineTicket?> _readTicket(
    DatabaseExecutor db,
    String accountId,
    String ticketId,
  ) async {
    final rows = await db.query(
      'tickets',
      where: 'account_id = ? AND id = ?',
      whereArgs: [accountId, ticketId],
    );
    return rows.isEmpty ? null : _ticketFrom(rows.first);
  }

  /// Tickets of [sessionId] whose phone hash matches the typed phone number
  /// (hashed with [QrVerifier.phoneHash]); all statuses are returned so the
  /// caller can show used ones as such.
  Future<List<OfflineTicket>> findByPhone(
    String accountId,
    String sessionId,
    String phone,
  ) => _guard((db) async {
    final rows = await db.query(
      'tickets',
      where: 'account_id = ? AND session_id = ? AND phone_hash = ?',
      whereArgs: [accountId, sessionId, QrVerifier.phoneHash(phone)],
      orderBy: 'ticket_class_name, seat_label',
    );
    return rows.map(_ticketFrom).toList();
  });

  /// Number of CHECKED_IN tickets of the session on this device.
  Future<int> checkedInCount(String accountId, String sessionId) =>
      _guard((db) async {
        return Sqflite.firstIntValue(
              await db.rawQuery(
                'SELECT COUNT(*) FROM tickets WHERE account_id = ? '
                'AND session_id = ? AND status = ?',
                [accountId, sessionId, TicketStatus.checkedIn.code],
              ),
            ) ??
            0;
      });

  /// Applies the server's view of a ticket after sync (status, first entry).
  Future<void> applyServerTicket(
    String accountId,
    String ticketId,
    TicketStatus status,
    DateTime? checkedInAt,
  ) => _guard(
    (db) => db.update(
      'tickets',
      {
        'status': status.code,
        'checked_in_at': checkedInAt?.millisecondsSinceEpoch,
      },
      where: 'account_id = ? AND id = ?',
      whereArgs: [accountId, ticketId],
    ),
  );

  // ------------------------------------------------------- offline checking

  /// Verifies a scanned QR against device data and, in one transaction,
  /// checks the ticket in (if ACCEPTED) and queues the scan (whenever the
  /// ticket exists). [scannedAt] must be device time plus clockOffset
  /// ([SessionDataset.nowUtc]); [scanId] comes from [newScanId].
  Future<OfflineVerdict> checkQr({
    required String accountId,
    required String eventId,
    required String sessionId,
    required String rawPayload,
    required String scanId,
    required DateTime scannedAt,
  }) => _guard(
    (db) => db.transaction(
      (txn) => _check(
        txn,
        accountId: accountId,
        eventId: eventId,
        sessionId: sessionId,
        method: ScanMethod.qrScan,
        qr: QrPayload.tryParse(rawPayload),
        rawPayload: rawPayload,
        ticketId: null,
        scanId: scanId,
        scannedAt: scannedAt,
      ),
    ),
  );

  /// Manual check-in of several tickets (method MANUAL, no signature check),
  /// all in one transaction. Returns one verdict per ID, in order.
  Future<List<OfflineVerdict>> checkInManual({
    required String accountId,
    required String eventId,
    required String sessionId,
    required List<String> ticketIds,
    required DateTime scannedAt,
  }) => _guard(
    (db) => db.transaction((txn) async {
      final verdicts = <OfflineVerdict>[];
      for (final id in ticketIds) {
        verdicts.add(
          await _check(
            txn,
            accountId: accountId,
            eventId: eventId,
            sessionId: sessionId,
            method: ScanMethod.manual,
            qr: null,
            rawPayload: null,
            ticketId: id,
            scanId: newScanId(),
            scannedAt: scannedAt,
          ),
        );
      }
      return verdicts;
    }),
  );

  Future<OfflineVerdict> _check(
    Transaction txn, {
    required String accountId,
    required String eventId,
    required String sessionId,
    required ScanMethod method,
    required QrPayload? qr,
    required String? rawPayload,
    required String? ticketId,
    required String scanId,
    required DateTime scannedAt,
  }) async {
    final windowRows = await txn.query(
      'datasets',
      where: 'account_id = ? AND session_id = ?',
      whereArgs: [accountId, sessionId],
    );
    if (windowRows.isEmpty) throw const AppFailure(FailureKind.storage);
    final window = _datasetFrom(windowRows.first, 0);
    final id = ticketId ?? qr?.ticketId;
    final ticket = id == null ? null : await _readTicket(txn, accountId, id);
    final result = QrVerifier.decide(
      ticket: ticket,
      qr: qr,
      method: method,
      eventId: eventId,
      sessionId: sessionId,
      scannedAt: scannedAt,
      checkinOpensAt: window.checkinOpensAt,
      checkinClosesAt: window.checkinClosesAt,
    );
    if (ticket == null) return OfflineVerdict(result, null, queued: false);
    if (result == ScanResult.accepted) {
      await txn.update(
        'tickets',
        {
          'status': TicketStatus.checkedIn.code,
          'checked_in_at': scannedAt.millisecondsSinceEpoch,
        },
        where: 'account_id = ? AND id = ? AND status = ?',
        whereArgs: [accountId, ticket.id, TicketStatus.valid.code],
      );
    }
    await txn.insert('scan_queue', {
      'scan_id': scanId,
      'account_id': accountId,
      'event_id': eventId,
      'session_id': sessionId,
      'ticket_id': ticket.id,
      'method': method.code,
      'qr_payload': method == ScanMethod.qrScan ? rawPayload : null,
      'scanned_at': scannedAt.millisecondsSinceEpoch,
      'local_result': result.code,
    }, conflictAlgorithm: ConflictAlgorithm.ignore);
    return OfflineVerdict(result, ticket, queued: true);
  }

  // ------------------------------------------------------------ sync queue

  /// Queued scans sorted by scannedAt, optionally for one session.
  @override
  Future<List<QueuedScan>> pendingScans(
    String accountId, {
    String? sessionId,
    int? limit,
  }) => _guard((db) async {
    final rows = await db.query(
      'scan_queue',
      where: sessionId == null
          ? 'account_id = ?'
          : 'account_id = ? AND session_id = ?',
      whereArgs: sessionId == null ? [accountId] : [accountId, sessionId],
      orderBy: 'scanned_at, scan_id',
      limit: limit,
    );
    return rows
        .map(
          (row) => QueuedScan(
            scanId: row['scan_id'] as String,
            eventId: row['event_id'] as String,
            sessionId: row['session_id'] as String,
            ticketId: row['ticket_id'] as String,
            method: ScanMethod.parse(row['method'] as String),
            scannedAt: _utc(row['scanned_at'] as int),
            localResult: ScanResult.parse(row['local_result'] as String),
            qrPayload: row['qr_payload'] as String?,
          ),
        )
        .toList();
  });

  /// Number of queued scans, optionally for one session.
  @override
  Future<int> pendingCount(String accountId, {String? sessionId}) =>
      _guard((db) async {
        return Sqflite.firstIntValue(
              await db.rawQuery(
                sessionId == null
                    ? 'SELECT COUNT(*) FROM scan_queue WHERE account_id = ?'
                    : 'SELECT COUNT(*) FROM scan_queue WHERE account_id = ? '
                          'AND session_id = ?',
                sessionId == null ? [accountId] : [accountId, sessionId],
              ),
            ) ??
            0;
      });

  /// Removes scans the server has acknowledged (by scanId).
  Future<void> removeSynced(String accountId, List<String> scanIds) =>
      _guard((db) async {
        if (scanIds.isEmpty) return;
        final marks = List.filled(scanIds.length, '?').join(', ');
        await db.delete(
          'scan_queue',
          where: 'account_id = ? AND scan_id IN ($marks)',
          whereArgs: [accountId, ...scanIds],
        );
      });

  /// Applies one acknowledged sync batch atomically: removes the scans from
  /// the queue, applies the server's ticket state, records scans the device
  /// accepted but the server rejected, and stamps the last sync time.
  @override
  Future<void> commitSyncBatch(
    String accountId,
    List<QueuedScan> sent,
    List<SyncedScan> results,
    DateTime syncedAt,
  ) => _guard((db) async {
    final byId = {for (final scan in sent) scan.scanId: scan};
    await db.transaction((txn) async {
      for (final r in results) {
        final scan = byId[r.scanId];
        if (scan == null) continue;
        await txn.delete(
          'scan_queue',
          where: 'account_id = ? AND scan_id = ?',
          whereArgs: [accountId, r.scanId],
        );
        final checkedInAt = r.checkedInAt;
        final checkedIn =
            r.result == ScanResult.accepted ||
            r.result == ScanResult.alreadyCheckedIn;
        if (checkedIn && checkedInAt != null) {
          await txn.update(
            'tickets',
            {
              'status': TicketStatus.checkedIn.code,
              'checked_in_at': checkedInAt.millisecondsSinceEpoch,
            },
            where: 'account_id = ? AND id = ?',
            whereArgs: [accountId, scan.ticketId],
          );
        }
        if (scan.localResult != ScanResult.accepted ||
            r.result == ScanResult.accepted) {
          continue;
        }
        final ticket = await _readTicket(txn, accountId, scan.ticketId);
        await txn.insert('sync_rejections', {
          'scan_id': scan.scanId,
          'account_id': accountId,
          'event_id': scan.eventId,
          'session_id': scan.sessionId,
          'scanned_at': scan.scannedAt.millisecondsSinceEpoch,
          'server_result': r.result.code,
          'server_checked_in_at': checkedInAt?.millisecondsSinceEpoch,
          'ticket_class_name': ticket?.ticketClassName,
          'seat_label': ticket?.seatLabel,
          'masked_name': ticket?.maskedName,
          'seen': 0,
        }, conflictAlgorithm: ConflictAlgorithm.replace);
      }
      await txn.insert('sync_state', {
        'account_id': accountId,
        'last_synced_at': syncedAt.millisecondsSinceEpoch,
      }, conflictAlgorithm: ConflictAlgorithm.replace);
    });
  });

  /// Time of the last acknowledged sync batch, or null.
  @override
  Future<DateTime?> lastSyncedAt(String accountId) => _guard((db) async {
    final rows = await db.query(
      'sync_state',
      where: 'account_id = ?',
      whereArgs: [accountId],
    );
    return rows.isEmpty ? null : _utc(rows.first['last_synced_at'] as int);
  });

  /// Scans rejected on sync, newest scan first.
  @override
  Future<List<RejectedScan>> rejectedScans(String accountId) =>
      _guard((db) async {
        final rows = await db.query(
          'sync_rejections',
          where: 'account_id = ?',
          whereArgs: [accountId],
          orderBy: 'scanned_at DESC',
        );
        return rows.map((row) {
          final first = row['server_checked_in_at'] as int?;
          return RejectedScan(
            scanId: row['scan_id'] as String,
            eventId: row['event_id'] as String,
            sessionId: row['session_id'] as String,
            scannedAt: _utc(row['scanned_at'] as int),
            serverResult: ScanResult.parse(row['server_result'] as String),
            serverCheckedInAt: first == null ? null : _utc(first),
            ticketClassName: row['ticket_class_name'] as String?,
            seatLabel: row['seat_label'] as String?,
            maskedName: row['masked_name'] as String?,
            seen: row['seen'] == 1,
          );
        }).toList();
      });

  /// Marks every rejection as seen (the staff member opened the list).
  @override
  Future<void> markRejectionsSeen(String accountId) => _guard(
    (db) => db.update(
      'sync_rejections',
      {'seen': 1},
      where: 'account_id = ?',
      whereArgs: [accountId],
    ),
  );

  // ---------------------------------------------------------------- cleanup

  /// Deletes tickets, window and queue of one session (revoked access, or a
  /// closed session after the queue is empty; the caller checks the queue).
  Future<void> clearSession(String accountId, String sessionId) =>
      _guard((db) async {
        await db.transaction((txn) async {
          for (final table in _tables) {
            await txn.delete(
              table,
              where: 'account_id = ? AND session_id = ?',
              whereArgs: [accountId, sessionId],
            );
          }
        });
      });

  /// Deletes all ticket data of one event (CHECKIN_ACCESS_DENIED).
  @override
  Future<void> clearEvent(String accountId, String eventId) =>
      _guard((db) async {
        await db.transaction((txn) async {
          for (final table in _tables) {
            await txn.delete(
              table,
              where: 'account_id = ? AND event_id = ?',
              whereArgs: [accountId, eventId],
            );
          }
        });
      });

  /// Deletes everything of this account (logout).
  Future<void> clearAccount(String accountId) => _guard((db) async {
    await db.transaction((txn) async {
      for (final table in [..._tables, 'sync_state']) {
        await txn.delete(
          table,
          where: 'account_id = ?',
          whereArgs: [accountId],
        );
      }
    });
  });

  /// Removes datasets of sessions past checkinClosesAt with an empty queue.
  /// Returns the session IDs that were removed.
  @override
  Future<List<String>> purgeClosedSessions(String accountId, DateTime now) =>
      _guard((db) async {
        final rows = await db.rawQuery(
          'SELECT session_id FROM datasets WHERE account_id = ? AND '
          'closes_at <= ? AND session_id NOT IN '
          '(SELECT session_id FROM scan_queue WHERE account_id = ?)',
          [accountId, now.millisecondsSinceEpoch, accountId],
        );
        final ids = rows.map((r) => r['session_id'] as String).toList();
        for (final id in ids) {
          await clearSession(accountId, id);
        }
        return ids;
      });

  /// Closes the lazily opened connection.
  Future<void> close() async {
    final opening = _opening;
    if (opening != null) await (await opening).close();
  }
}
