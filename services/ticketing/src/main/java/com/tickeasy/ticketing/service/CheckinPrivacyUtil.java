package com.tickeasy.ticketing.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

/** Masks buyer PII for gate displays and computes normalized phone hashes for offline lookup. */
public final class CheckinPrivacyUtil {

  private static final HexFormat HEX = HexFormat.of();

  private CheckinPrivacyUtil() {}

  /** Computes lowercase SHA-256 hex of the digits-only phone string, matching Mobile lookup. */
  public static String hashPhone(String phone) {
    String digits = phone == null ? "" : phone.replaceAll("\\D", "");
    try {
      MessageDigest digest = MessageDigest.getInstance("SHA-256");
      return HEX.formatHex(digest.digest(digits.getBytes(StandardCharsets.UTF_8)));
    } catch (NoSuchAlgorithmException ex) {
      throw new IllegalStateException("SHA-256 algorithm is unavailable", ex);
    }
  }

  /** Masks a phone number while keeping outer digits recognizable at the gate. */
  public static String maskPhone(String phone) {
    if (phone == null || phone.isBlank()) {
      return null;
    }
    String trimmed = phone.trim();
    int len = trimmed.length();
    if (len >= 7) {
      return trimmed.substring(0, 3) + "*".repeat(len - 6) + trimmed.substring(len - 3);
    }
    if (len >= 4) {
      return trimmed.substring(0, 2) + "*".repeat(len - 4) + trimmed.substring(len - 2);
    }
    return "***";
  }

  /** Masks each whitespace-separated word of a buyer name, keeping only its first character. */
  public static String maskName(String name) {
    if (name == null || name.isBlank()) {
      return null;
    }
    String[] parts = name.trim().split("\\s+");
    StringBuilder masked = new StringBuilder();
    for (int i = 0; i < parts.length; i++) {
      if (i > 0) {
        masked.append(' ');
      }
      String word = parts[i];
      int codePoints = word.codePointCount(0, word.length());
      if (codePoints <= 1) {
        masked.append('*');
      } else {
        int secondOffset = word.offsetByCodePoints(0, 1);
        masked.append(word, 0, secondOffset).append("*".repeat(codePoints - 1));
      }
    }
    return masked.toString();
  }

  /** Escapes SQL LIKE wildcards so user queries match literal characters. */
  public static String escapeLike(String raw) {
    if (raw == null) {
      return "";
    }
    return raw.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
  }
}
