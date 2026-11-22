package com.tickeasy.notification.service;

import java.text.NumberFormat;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import org.springframework.web.util.HtmlUtils;

/**
 * Shared frame and formatting of the transactional emails. Table layout and inline styles because
 * many mail clients drop style blocks; colors follow the web theme (ink #16181d, primary #ffc629,
 * border #e2e4e9).
 */
final class EmailLayout {

  /** Buyers and organizers are in Vietnam; payloads carry UTC instants. */
  static final ZoneId DISPLAY_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

  private static final DateTimeFormatter DATE_TIME =
      DateTimeFormatter.ofPattern("HH:mm 'ngày' dd/MM/yyyy").withZone(DISPLAY_ZONE);

  private EmailLayout() {}

  /** Escapes a value for an HTML text node or attribute. */
  static String esc(String value) {
    return HtmlUtils.htmlEscape(value == null ? "" : value, "UTF-8");
  }

  /** Formats whole dong, for example {@code 1.500.000 ₫}. */
  static String money(long amount) {
    return NumberFormat.getIntegerInstance(Locale.forLanguageTag("vi-VN")).format(amount) + " ₫";
  }

  /** Formats an instant in Vietnam time; blank when absent. */
  static String time(Instant instant) {
    return instant == null ? "" : DATE_TIME.format(instant) + " (giờ Việt Nam)";
  }

  /** Short order reference shown to people, the first block of the UUID in upper case. */
  static String shortId(String id) {
    if (id == null || id.isBlank()) {
      return "";
    }
    int dash = id.indexOf('-');
    return (dash > 0 ? id.substring(0, dash) : id).toUpperCase(Locale.ROOT);
  }

  /** One label/value row of a detail table; {@code first} drops the top border. */
  static String row(String label, String valueHtml, boolean first) {
    String border = first ? "" : "border-top:1px solid #e2e4e9;";
    return "<tr><td style=\"padding:12px 0;"
        + border
        + "width:38%;color:#676d7a;vertical-align:top;\">"
        + esc(label)
        + "</td><td style=\"padding:12px 0;"
        + border
        + "color:#16181d;vertical-align:top;\">"
        + valueHtml
        + "</td></tr>";
  }

  /** Yellow call-to-action button. */
  static String button(String url, String label) {
    return "<table role=\"presentation\" cellspacing=\"0\" cellpadding=\"0\" border=\"0\"><tr>"
        + "<td style=\"background-color:#ffc629;\"><a href=\""
        + esc(url)
        + "\" target=\"_blank\" style=\"display:inline-block;padding:14px 28px;"
        + "font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;"
        + "color:#16181d;text-decoration:none;\">"
        + esc(label)
        + "</a></td></tr></table>";
  }

  /**
   * Wraps content in the Tickeasy frame.
   *
   * @param heading text of the page title and the first line
   * @param kicker small upper-case line above the heading
   * @param preheader hidden preview text of the inbox list
   * @param bodyHtml already escaped HTML placed under the heading
   * @param footer plain footer sentence, escaped here
   */
  static String page(
      String heading, String kicker, String preheader, String bodyHtml, String footer) {
    return "<!DOCTYPE html><html lang=\"vi\"><head><meta charset=\"UTF-8\">"
        + "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">"
        + "<title>"
        + esc(heading)
        + "</title></head><body style=\"margin:0;padding:0;background-color:#f4f5f7;\">"
        + "<div style=\"display:none;max-height:0;overflow:hidden;\">"
        + esc(preheader)
        + "</div><table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\""
        + " border=\"0\" style=\"background-color:#f4f5f7;\"><tr><td align=\"center\""
        + " style=\"padding:32px 16px;\"><table role=\"presentation\" width=\"600\""
        + " cellspacing=\"0\" cellpadding=\"0\" border=\"0\" style=\"width:100%;max-width:600px;"
        + "background-color:#ffffff;border:1px solid #e2e4e9;\">"
        + "<tr><td style=\"background-color:#16181d;padding:20px 32px;"
        + "font-family:Arial,Helvetica,sans-serif;font-size:20px;font-weight:bold;"
        + "letter-spacing:0.5px;color:#ffffff;\">Tickeasy</td></tr>"
        + "<tr><td style=\"height:4px;line-height:4px;font-size:0;background-color:#ffc629;\">"
        + "&nbsp;</td></tr><tr><td style=\"padding:36px 32px 24px 32px;"
        + "font-family:Arial,Helvetica,sans-serif;color:#16181d;font-size:15px;line-height:24px;\">"
        + "<p style=\"margin:0 0 6px 0;font-size:12px;letter-spacing:1.5px;"
        + "text-transform:uppercase;color:#676d7a;\">"
        + esc(kicker)
        + "</p><h1 style=\"margin:0 0 24px 0;font-size:24px;line-height:32px;color:#16181d;\">"
        + esc(heading)
        + "</h1>"
        + bodyHtml
        + "</td></tr><tr><td style=\"padding:20px 32px;background-color:#f4f5f7;"
        + "border-top:1px solid #e2e4e9;font-family:Arial,Helvetica,sans-serif;font-size:12px;"
        + "line-height:18px;color:#676d7a;\">"
        + esc(footer)
        + "</td></tr></table></td></tr></table></body></html>";
  }

  /** Wraps detail rows in the bordered table used by every email. */
  static String details(String rowsHtml) {
    return "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\""
        + " border=\"0\" style=\"border-top:1px solid #e2e4e9;border-bottom:1px solid #e2e4e9;"
        + "font-size:14px;line-height:20px;margin:0 0 24px 0;\">"
        + rowsHtml
        + "</table>";
  }

  /** Paragraph of body text; {@code textHtml} must already be escaped. */
  static String paragraph(String textHtml) {
    return "<p style=\"margin:0 0 16px 0;\">" + textHtml + "</p>";
  }
}
