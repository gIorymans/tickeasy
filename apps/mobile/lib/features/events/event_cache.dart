import 'dart:convert';

import 'package:sqflite/sqflite.dart';

import '../../core/app_config.dart';
import '../../core/app_failure.dart';
import 'assigned_event.dart';

/// SQLite metadata cache. Never stores tokens, buyer details or ticket secrets.
/// Ticket storage/encryption belongs to task 7 and is not implemented here.
class EventCache {
  Future<Database>? _opening;

  Future<Database> _database() => _opening ??= _open();

  Future<Database> _open() async {
    try {
      final directory = await getDatabasesPath();
      final mode = AppConfig.useMock ? 'mock' : 'live';
      return await openDatabase(
        '$directory/checker_metadata_$mode.db',
        version: 1,
        onCreate: (db, _) async {
          await db.execute(
            'CREATE TABLE event_snapshots ('
            'account_id TEXT NOT NULL, event_id TEXT NOT NULL, '
            'payload TEXT NOT NULL, PRIMARY KEY (account_id, event_id))',
          );
          await db.execute(
            'CREATE TABLE ticket_datasets ('
            'account_id TEXT NOT NULL, session_id TEXT NOT NULL, '
            'PRIMARY KEY (account_id, session_id))',
          );
        },
      );
    } on DatabaseException {
      _opening = null;
      throw const AppFailure(FailureKind.storage);
    }
  }

  /// Replaces only this account's assigned-event metadata after a successful fetch.
  Future<void> replaceSnapshots(
    String accountId,
    List<AssignedEvent> events,
  ) async {
    try {
      final db = await _database();
      await db.transaction((txn) async {
        await txn.delete(
          'event_snapshots',
          where: 'account_id = ?',
          whereArgs: [accountId],
        );
        final batch = txn.batch();
        for (final event in events.where((e) => e.canCheckin)) {
          batch.insert('event_snapshots', {
            'account_id': accountId,
            'event_id': event.id,
            'payload': jsonEncode(event.toJson()),
          });
        }
        await batch.commit(noResult: true);
      });
    } on DatabaseException {
      throw const AppFailure(FailureKind.storage);
    }
  }

  /// Reads metadata scoped to the signed-in account; cached lists alone do not
  /// establish that tickets have been downloaded.
  Future<List<AssignedEvent>> snapshots(String accountId) async {
    try {
      final db = await _database();
      final rows = await db.query(
        'event_snapshots',
        where: 'account_id = ?',
        whereArgs: [accountId],
      );
      return rows.map((row) {
        final payload = row['payload'];
        if (payload is! String) {
          throw const FormatException('Invalid cache row');
        }
        return AssignedEvent.fromJson(jsonDecode(payload));
      }).toList();
    } on DatabaseException {
      throw const AppFailure(FailureKind.storage);
    } on FormatException {
      throw const AppFailure(FailureKind.malformed);
    }
  }

  /// Returns session IDs whose ticket dataset is complete on this device.
  Future<Set<String>> downloadedSessions(String accountId) async {
    try {
      final db = await _database();
      final rows = await db.query(
        'ticket_datasets',
        where: 'account_id = ?',
        whereArgs: [accountId],
      );
      return rows.map((row) {
        final value = row['session_id'];
        if (value is! String) {
          throw const FormatException('Invalid dataset row');
        }
        return value;
      }).toSet();
    } on DatabaseException {
      throw const AppFailure(FailureKind.storage);
    } on FormatException {
      throw const AppFailure(FailureKind.malformed);
    }
  }

  /// Records a complete ticket download. The task-4/7 ticket repository must
  /// call this only after all tickets commit successfully. Mock fixtures also
  /// use this boundary; they live in a separate debug-only database.
  Future<void> recordDownloadedSession(
    String accountId,
    String sessionId,
  ) async {
    try {
      final db = await _database();
      await db.insert('ticket_datasets', {
        'account_id': accountId,
        'session_id': sessionId,
      }, conflictAlgorithm: ConflictAlgorithm.replace);
    } on DatabaseException {
      throw const AppFailure(FailureKind.storage);
    }
  }

  /// Drops the "downloaded" mark of sessions whose tickets were deleted
  /// (revoked access or closed sessions), so they no longer show offline.
  Future<void> forgetDownloadedSessions(
    String accountId,
    Iterable<String> sessionIds,
  ) async {
    try {
      final db = await _database();
      await db.transaction((txn) async {
        for (final id in sessionIds) {
          await txn.delete(
            'ticket_datasets',
            where: 'account_id = ? AND session_id = ?',
            whereArgs: [accountId, id],
          );
        }
      });
    } on DatabaseException {
      throw const AppFailure(FailureKind.storage);
    }
  }

  /// Removes this account's metadata after the login session is invalidated.
  Future<void> clear(String accountId) async {
    try {
      final db = await _database();
      await db.transaction((txn) async {
        await txn.delete(
          'event_snapshots',
          where: 'account_id = ?',
          whereArgs: [accountId],
        );
        await txn.delete(
          'ticket_datasets',
          where: 'account_id = ?',
          whereArgs: [accountId],
        );
      });
    } on DatabaseException {
      throw const AppFailure(FailureKind.storage);
    }
  }

  /// Closes the lazily opened SQLite connection.
  Future<void> close() async {
    final opening = _opening;
    if (opening != null) {
      final db = await opening;
      await db.close();
    }
  }
}
