package com.tickeasy.ticketing.service;

import com.tickeasy.ticketing.model.entity.Ticket;

public final class AttendeeCsvFormatter {

  public static final String UTF8_BOM = "\uFEFF";
  public static final String HEADER =
      "ticket_id,order_id,session_id,customer_name,customer_phone,"
          + "customer_email,ticket_class,seat_label,status,checked_in_at";
  public static final String LINE_SEPARATOR = "\r\n";

  private AttendeeCsvFormatter() {}

  public static String formatCell(String value) {
    String raw = value == null ? "" : value;
    String safe = isFormulaTrigger(raw) ? "'" + raw : raw;
    return "\"" + safe.replace("\"", "\"\"") + "\"";
  }

  public static String formatRow(Ticket ticket) {
    String checkedInAt = ticket.getCheckedInAt() != null ? ticket.getCheckedInAt().toString() : "";
    return String.join(
        ",",
        formatCell(ticket.getId().toString()),
        formatCell(ticket.getOrderId().toString()),
        formatCell(ticket.getSessionId().toString()),
        formatCell(ticket.getCustomerName()),
        formatCell(AttendeePrivacyUtil.maskPhone(ticket.getCustomerPhone())),
        formatCell(AttendeePrivacyUtil.maskEmail(ticket.getCustomerEmail())),
        formatCell(ticket.getTicketClassName()),
        formatCell(ticket.getSeatLabel()),
        formatCell(ticket.getStatus().name()),
        formatCell(checkedInAt));
  }

  private static boolean isFormulaTrigger(String value) {
    int index = 0;
    while (index < value.length()) {
      char ch = value.charAt(index);
      if (Character.isWhitespace(ch) || ch <= '\u001F') {
        index++;
        continue;
      }
      return ch == '=' || ch == '+' || ch == '-' || ch == '@';
    }
    return false;
  }
}
