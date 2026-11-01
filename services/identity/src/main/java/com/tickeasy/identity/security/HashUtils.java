package com.tickeasy.identity.security;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

/** Utility methods for cryptographic hashing operations. */
public final class HashUtils {

  private HashUtils() {}

  /**
   * Computes the SHA-256 hexadecimal hash string for the given input.
   *
   * @param input plain text string to hash
   * @return lowercase hexadecimal string of the SHA-256 hash
   */
  public static String sha256(String input) {
    if (input == null) {
      return null;
    }
    try {
      MessageDigest md = MessageDigest.getInstance("SHA-256");
      byte[] hash = md.digest(input.getBytes(StandardCharsets.UTF_8));
      return HexFormat.of().formatHex(hash);
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException("SHA-256 algorithm not available", e);
    }
  }
}
