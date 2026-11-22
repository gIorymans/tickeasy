package com.tickeasy.notification.service;

import static com.tickeasy.notification.service.EmailLayout.button;
import static com.tickeasy.notification.service.EmailLayout.details;
import static com.tickeasy.notification.service.EmailLayout.esc;
import static com.tickeasy.notification.service.EmailLayout.money;
import static com.tickeasy.notification.service.EmailLayout.page;
import static com.tickeasy.notification.service.EmailLayout.paragraph;
import static com.tickeasy.notification.service.EmailLayout.row;
import static com.tickeasy.notification.service.EmailLayout.shortId;
import static com.tickeasy.notification.service.EmailLayout.time;

import java.time.Instant;

/** Vietnamese email confirming that a refund reached the original payment method. */
public final class RefundEmailTemplate {

  private RefundEmailTemplate() {}

  /**
   * Values shown in the email.
   *
   * @param provider payment provider code such as {@code MOMO}
   * @param refundAmount refunded amount in dong
   */
  public record Data(
      String recipientName,
      String orderId,
      String eventName,
      String provider,
      long refundAmount,
      Instant completedAt,
      String ordersUrl) {}

  public static EmailContent render(Data data) {
    String name = blankTo(data.recipientName(), "Quý khách");
    String event = blankTo(data.eventName(), "sự kiện");
    String code = shortId(data.orderId());
    String method = providerName(data.provider());
    String amount = money(data.refundAmount());
    String subject = "Đã hoàn " + amount + " cho đơn hàng #" + code;

    StringBuilder text = new StringBuilder();
    text.append("Kính gửi ").append(name).append(",\n\n");
    text.append("Tickeasy đã hoàn ").append(amount).append(" cho đơn hàng #").append(code);
    text.append(" (").append(event).append(") về ").append(method);
    text.append(" lúc ").append(time(data.completedAt())).append(".\n");
    text.append("Thời gian khoản tiền hiển thị tùy ngân hàng hoặc ví của bạn.\n\n");
    text.append("Xem đơn hàng:\n").append(data.ordersUrl());
    text.append("\n\nTrân trọng,\nĐội ngũ Tickeasy\n\n");
    text.append("Đây là thư tự động, vui lòng không trả lời thư này.");

    String rows =
        row("Đơn hàng", "#" + esc(code), true)
            + row("Sự kiện", esc(event), false)
            + row("Số tiền hoàn", "<strong>" + esc(amount) + "</strong>", false)
            + row("Hoàn về", esc(method), false)
            + row("Thời điểm hoàn", esc(time(data.completedAt())), false);
    String intro = "Tickeasy đã hoàn tiền cho đơn hàng <strong>#" + esc(code) + "</strong>.";
    String body =
        paragraph("Kính gửi " + esc(name) + ",")
            + paragraph(intro)
            + details(rows)
            + paragraph("Thời gian khoản tiền hiển thị tùy ngân hàng hoặc ví của bạn.")
            + button(data.ordersUrl(), "Xem đơn hàng");
    String html =
        page(
            "Đã hoàn tiền",
            "Hoàn tiền",
            "Đã hoàn " + amount + " cho đơn hàng #" + code,
            body,
            "Đây là thư tự động từ Tickeasy, vui lòng không trả lời thư này.");
    return new EmailContent(subject, text.toString(), html);
  }

  private static String blankTo(String value, String fallback) {
    return value == null || value.isBlank() ? fallback : value;
  }

  private static String providerName(String provider) {
    return switch (provider == null ? "" : provider) {
      case "MOMO" -> "ví MoMo";
      case "VNPAY" -> "VNPay";
      default -> "phương thức thanh toán ban đầu";
    };
  }
}
