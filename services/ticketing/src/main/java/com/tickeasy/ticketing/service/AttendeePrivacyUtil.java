package com.tickeasy.ticketing.service;

public final class AttendeePrivacyUtil {

  private AttendeePrivacyUtil() {}

  public static String maskPhone(String phone) {
    if (phone == null || phone.isBlank()) {
      return null;
    }
    String trimmed = phone.trim();
    int len = trimmed.length();
    if (len >= 7) {
      return trimmed.substring(0, 3) + "*".repeat(len - 6) + trimmed.substring(len - 3);
    }
    if (len >= 5) {
      return trimmed.substring(0, 2) + "*".repeat(len - 4) + trimmed.substring(len - 2);
    }
    if (len == 4) {
      return trimmed.substring(0, 1) + "**" + trimmed.substring(3);
    }
    return "***";
  }

  public static String maskEmail(String email) {
    if (email == null || email.isBlank()) {
      return null;
    }
    String trimmed = email.trim();
    int atIndex = trimmed.indexOf('@');
    if (atIndex <= 0 || atIndex == trimmed.length() - 1) {
      return "***";
    }
    String local = trimmed.substring(0, atIndex);
    String domain = trimmed.substring(atIndex + 1);
    int codePoints = local.codePointCount(0, local.length());
    if (codePoints <= 1) {
      return "*@" + domain;
    }
    if (codePoints == 2) {
      return local.substring(0, local.offsetByCodePoints(0, 1)) + "*@" + domain;
    }
    return local.substring(0, local.offsetByCodePoints(0, 2))
        + "*".repeat(codePoints - 2)
        + "@"
        + domain;
  }
}
