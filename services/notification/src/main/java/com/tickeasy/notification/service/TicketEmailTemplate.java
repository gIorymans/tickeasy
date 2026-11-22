package com.tickeasy.notification.service;

import static com.tickeasy.notification.service.EmailLayout.button;
import static com.tickeasy.notification.service.EmailLayout.details;
import static com.tickeasy.notification.service.EmailLayout.esc;
import static com.tickeasy.notification.service.EmailLayout.page;
import static com.tickeasy.notification.service.EmailLayout.paragraph;
import static com.tickeasy.notification.service.EmailLayout.row;
import static com.tickeasy.notification.service.EmailLayout.shortId;
import static com.tickeasy.notification.service.EmailLayout.time;

import java.time.Instant;
import java.util.List;

/**
 * Vietnamese e-ticket email. It lists the tickets and links to "Vé của tôi"; the QR code is never
 * put in an email because it is dynamic and only shown in the signed-in app.
 */
public final class TicketEmailTemplate {

  private TicketEmailTemplate() {}

  /** One issued ticket line. */
  public record Ticket(String ticketTypeName, String seatLabel) {}

  /** Values shown in the email. */
  public record Data(
      String recipientName,
      String orderId,
      String eventName,
      Instant sessionStartAt,
      List<Ticket> tickets,
      String myTicketsUrl) {}

  public static EmailContent render(Data data) {
    String event = blankTo(data.eventName(), "sự kiện");
    String name = blankTo(data.recipientName(), "Quý khách");
    String code = shortId(data.orderId());
    String when = time(data.sessionStartAt());
    String subject = "Vé của bạn cho " + event + " - đơn #" + code;

    StringBuilder text = new StringBuilder();
    text.append("Kính gửi ").append(name).append(",\n\n");
    text.append("Vé của đơn hàng #").append(code).append(" cho ").append(event);
    text.append(" đã sẵn sàng.\n\n");
    if (!when.isBlank()) {
      text.append("Thời gian: ").append(when).append("\n");
    }
    text.append("Danh sách vé:\n");
    for (Ticket ticket : data.tickets()) {
      text.append("- ").append(describe(ticket)).append("\n");
    }
    text.append("\nMã QR hiển thị trong mục Vé của tôi sau khi đăng nhập, không gửi qua email:\n");
    text.append(data.myTicketsUrl());
    text.append("\n\nTrân trọng,\nĐội ngũ Tickeasy\n\n");
    text.append("Đây là thư tự động, vui lòng không trả lời thư này.");

    StringBuilder rows = new StringBuilder();
    rows.append(row("Đơn hàng", "#" + esc(code), true));
    rows.append(row("Sự kiện", esc(event), false));
    if (!when.isBlank()) {
      rows.append(row("Thời gian", esc(when), false));
    }
    StringBuilder list = new StringBuilder();
    for (Ticket ticket : data.tickets()) {
      list.append(esc(describe(ticket))).append("<br>");
    }
    rows.append(row("Vé", list.toString(), false));

    String intro = "Vé của đơn hàng <strong>#" + esc(code) + "</strong> đã sẵn sàng.";
    String note =
        "<p style=\"margin:16px 0 0 0;font-size:14px;color:#4a4f5a;\">Mã QR thay đổi liên tục"
            + " nên chỉ hiển thị trong mục Vé của tôi sau khi đăng nhập, không gửi qua email.</p>";
    String body =
        paragraph("Kính gửi " + esc(name) + ",")
            + paragraph(intro)
            + details(rows.toString())
            + button(data.myTicketsUrl(), "Xem vé và mã QR")
            + note;
    String html =
        page(
            "Vé của bạn đã sẵn sàng",
            "Vé điện tử",
            "Vé của đơn hàng #" + code + " cho " + event,
            body,
            "Đây là thư tự động từ Tickeasy, vui lòng không trả lời thư này.");
    return new EmailContent(subject, text.toString(), html);
  }

  private static String blankTo(String value, String fallback) {
    return value == null || value.isBlank() ? fallback : value;
  }

  private static String describe(Ticket ticket) {
    String type = ticket.ticketTypeName() == null ? "Vé" : ticket.ticketTypeName();
    boolean hasSeat = ticket.seatLabel() != null && !ticket.seatLabel().isBlank();
    return hasSeat ? type + " - ghế " + ticket.seatLabel() : type;
  }
}
