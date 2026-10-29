package com.tickeasy.catalog.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.common.exception.ErrorCode;
import java.util.Set;
import org.bson.types.ObjectId;

/** Strict JSON readers: unknown fields, nulls and wrong types are rejected with one error code. */
final class JsonInput {
  private JsonInput() {}

  /** Requires a non-empty object whose fields all belong to the allowed set. */
  static void object(JsonNode body, Set<String> allowed, ErrorCode code) {
    if (body == null || !body.isObject() || body.isEmpty()) throw new EventException(code);
    body.fieldNames()
        .forEachRemaining(
            field -> {
              if (!allowed.contains(field) || body.get(field).isNull())
                throw new EventException(code);
            });
  }

  /** Requires an object containing exactly the given fields; null values are left to the caller. */
  static void exact(JsonNode body, Set<String> fields, ErrorCode code) {
    if (body == null || !body.isObject() || body.size() != fields.size())
      throw new EventException(code);
    for (String field : fields) if (!body.has(field)) throw new EventException(code);
  }

  /** Reads an integral value inside the inclusive range. */
  static long integer(JsonNode node, long min, long max, ErrorCode code) {
    if (node == null
        || !node.isIntegralNumber()
        || !node.canConvertToLong()
        || node.longValue() < min
        || node.longValue() > max) throw new EventException(code);
    return node.longValue();
  }

  /** Reads a JSON boolean without coercing strings or numbers. */
  static boolean bool(JsonNode node, ErrorCode code) {
    if (node == null || !node.isBoolean()) throw new EventException(code);
    return node.booleanValue();
  }

  /** Reads a non-blank string no longer than {@code max} characters. */
  static String text(JsonNode node, int max, ErrorCode code) {
    if (node == null
        || !node.isTextual()
        || node.textValue().isBlank()
        || node.textValue().length() > max) throw new EventException(code);
    return node.textValue().trim();
  }

  /** Reads exactly the Vietnamese and English variants of a localized text. */
  static Category.LocalizedString localized(JsonNode node, int max, ErrorCode code) {
    if (node == null || !node.isObject() || node.size() != 2) throw new EventException(code);
    return new Category.LocalizedString(
        text(node.get("vi"), max, code), text(node.get("en"), max, code));
  }

  /** Reads a 24-hex ObjectId. */
  static ObjectId objectId(String value, ErrorCode code) {
    if (value == null || !ObjectId.isValid(value)) throw new EventException(code);
    return new ObjectId(value);
  }
}
