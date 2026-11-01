package com.tickeasy.common.outbox;

import java.util.regex.Pattern;

final class SqlIdentifiers {

  // Table names come from configuration and are concatenated into SQL, so only plain
  // (optionally schema-qualified) snake_case identifiers are accepted.
  private static final Pattern IDENTIFIER =
      Pattern.compile("^[a-z_][a-z0-9_]*(\\.[a-z_][a-z0-9_]*)?$");

  private SqlIdentifiers() {}

  static String requireValid(String tableName) {
    if (tableName == null || !IDENTIFIER.matcher(tableName).matches()) {
      throw new IllegalStateException("Invalid table name: " + tableName);
    }
    return tableName;
  }
}
