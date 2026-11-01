package com.tickeasy.common.validation;

/** Regular expressions shared by Bean Validation constraints. */
public final class Patterns {
  /** Textual UUID in any letter case. */
  public static final String UUID =
      "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$";

  /** 24 hexadecimal characters, the textual form of a MongoDB ObjectId. */
  public static final String OBJECT_ID = "^[0-9a-fA-F]{24}$";

  private Patterns() {}
}
