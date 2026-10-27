package com.tickeasy.common.outbox;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * PostgreSQL access to the outbox table. Uses plain JDBC so services do not need to scan a library
 * entity; the shared DataSource makes every statement join the caller's JPA transaction.
 */
public class JdbcOutboxRepository {

  private static final int MAX_ERROR_LENGTH = 500;

  private final JdbcTemplate jdbcTemplate;
  private final String insertSql;
  private final String lockDueSql;
  private final String markPublishedSql;
  private final String scheduleRetrySql;
  private final String markFailedSql;
  private final String deletePublishedSql;

  public JdbcOutboxRepository(JdbcTemplate jdbcTemplate, String tableName) {
    this.jdbcTemplate = jdbcTemplate;
    String table = SqlIdentifiers.requireValid(tableName);
    this.insertSql =
        "INSERT INTO "
            + table
            + " (id, aggregate_type, aggregate_id, topic, event_type, event_version, payload,"
            + " producer, correlation_id, causation_id, occurred_at, status, attempt_count,"
            + " next_attempt_at, created_at)"
            + " VALUES (?, ?, ?, ?, ?, ?, CAST(? AS jsonb), ?, ?, ?, ?, 'PENDING', 0, ?, ?)";
    // SKIP LOCKED lets several service instances relay in parallel without double sending.
    this.lockDueSql =
        "SELECT id, aggregate_type, aggregate_id, topic, event_type, event_version,"
            + " payload::text AS payload, producer, correlation_id, causation_id, occurred_at,"
            + " attempt_count FROM "
            + table
            + " WHERE status = 'PENDING' AND next_attempt_at <= ?"
            + " ORDER BY created_at, id LIMIT ? FOR UPDATE SKIP LOCKED";
    this.markPublishedSql =
        "UPDATE "
            + table
            + " SET status = 'PUBLISHED', attempt_count = attempt_count + 1, published_at = ?,"
            + " last_error = NULL WHERE id = ?";
    this.scheduleRetrySql =
        "UPDATE "
            + table
            + " SET attempt_count = ?, next_attempt_at = ?, last_error = ? WHERE id = ?";
    this.markFailedSql =
        "UPDATE "
            + table
            + " SET status = 'FAILED', attempt_count = ?, last_error = ? WHERE id = ?";
    this.deletePublishedSql =
        "DELETE FROM "
            + table
            + " WHERE id IN (SELECT id FROM "
            + table
            + " WHERE status = 'PUBLISHED' AND published_at < ? LIMIT ?)";
  }

  /** Inserts a pending event that becomes due immediately. */
  public void insert(OutboxRecord record, Instant now) {
    jdbcTemplate.update(
        insertSql,
        record.id(),
        record.aggregateType(),
        record.aggregateId(),
        record.topic(),
        record.eventType(),
        record.eventVersion(),
        record.payload(),
        record.producer(),
        record.correlationId(),
        record.causationId(),
        toTimestamp(record.occurredAt()),
        toTimestamp(now),
        toTimestamp(now));
  }

  /** Locks up to {@code limit} due events until the surrounding transaction ends. */
  public List<OutboxRecord> lockDue(Instant now, int limit) {
    return jdbcTemplate.query(lockDueSql, this::mapRecord, toTimestamp(now), limit);
  }

  public void markPublished(List<UUID> ids, Instant publishedAt) {
    if (ids.isEmpty()) {
      return;
    }
    OffsetDateTime timestamp = toTimestamp(publishedAt);
    jdbcTemplate.batchUpdate(
        markPublishedSql,
        ids,
        ids.size(),
        (ps, id) -> {
          ps.setObject(1, timestamp);
          ps.setObject(2, id);
        });
  }

  public void scheduleRetry(UUID id, int attemptCount, Instant nextAttemptAt, String error) {
    jdbcTemplate.update(
        scheduleRetrySql, attemptCount, toTimestamp(nextAttemptAt), truncate(error), id);
  }

  public void markFailed(UUID id, int attemptCount, String error) {
    jdbcTemplate.update(markFailedSql, attemptCount, truncate(error), id);
  }

  /**
   * Deletes at most {@code limit} published events older than {@code before}.
   *
   * @return number of deleted rows
   */
  public int deletePublishedBefore(Instant before, int limit) {
    return jdbcTemplate.update(deletePublishedSql, toTimestamp(before), limit);
  }

  private OutboxRecord mapRecord(ResultSet rs, int rowNum) throws SQLException {
    return new OutboxRecord(
        rs.getObject("id", UUID.class),
        rs.getString("aggregate_type"),
        rs.getString("aggregate_id"),
        rs.getString("topic"),
        rs.getString("event_type"),
        rs.getInt("event_version"),
        rs.getString("payload"),
        rs.getString("producer"),
        rs.getString("correlation_id"),
        rs.getString("causation_id"),
        rs.getObject("occurred_at", OffsetDateTime.class).toInstant(),
        rs.getInt("attempt_count"));
  }

  private static OffsetDateTime toTimestamp(Instant instant) {
    return OffsetDateTime.ofInstant(instant, ZoneOffset.UTC);
  }

  private static String truncate(String error) {
    if (error == null || error.length() <= MAX_ERROR_LENGTH) {
      return error;
    }
    return error.substring(0, MAX_ERROR_LENGTH);
  }
}
