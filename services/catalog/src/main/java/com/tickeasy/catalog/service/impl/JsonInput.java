package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.common.exception.ErrorCode;
import org.bson.types.ObjectId;

/** Persistence identifier conversion retained for embedded MongoDB child IDs. */
final class JsonInput {
  private JsonInput() {}

  /** Reads a 24-hex ObjectId. */
  static ObjectId objectId(String value, ErrorCode code) {
    if (value == null || !ObjectId.isValid(value)) throw new EventException(code);
    return new ObjectId(value);
  }
}
