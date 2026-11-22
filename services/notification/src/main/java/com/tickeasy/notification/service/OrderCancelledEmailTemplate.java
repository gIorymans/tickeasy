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

/**
 * Vietnamese email telling a buyer that a paid order was cancelled, with the refunded amount, the
 * part that is not refunded and where to follow the refund.
 */
public final class OrderCancelledEmailTemplate {

  private OrderCancelledEmailTemplate() {}

  /**
   * Values shown in the email.
   *
   * @param reasonType cancellation reason of ORDER_CANCELLED such as {@code BUYER_CANCELLED}
   * @param payableAmount order value in dong
   * @param refundedAmount amount refunded with this cancellation, in dong
   * @param retainedAmount amount that is not refunded, in dong
   */
  public record Data(
      String recipientName,
      String orderId,
      String eventName,
      String reasonType,
      long payableAmount,
      long refundedAmount,
      long retainedAmount,
      Instant cancelledAt,
      String ordersUrl) {}

  public static EmailContent render(Data data) {
    String name = blankTo(data.recipientName(), "Quý khách");
    String event = blankTo(data.eventName(), "sự kiện");
    String code = shortId(data.orderId());
    String reason = reasonText(data.reasonType());
    String refund = refundSentence(data.refundedAmount());
    String subject = "Đơn hàng #" + code + " đã được hủy";

    StringBuilder text = new StringBuilder();
    text.append("Kính gửi ").append(name).append(",\n\n");
    text.append("Đơn hàng #").append(code).append(" cho ").append(event);
    text.append(" đã được hủy (").append(reason).append(").\n\n");
    text.append("- Giá trị đơn hàng: ").append(money(data.payableAmount())).append("\n");
    text.append("- Đã hoàn: ").append(money(data.refundedAmount())).append("\n");
    text.append("- Không hoàn: ").append(money(data.retainedAmount())).append("\n");
    text.append("- Thời điểm hủy: ").append(time(data.cancelledAt())).append("\n\n");
    text.append(refund).append("\n\nTheo dõi trạng thái hoàn tiền trong đơn hàng:\n");
    text.append(data.ordersUrl());
    text.append("\n\nTrân trọng,\nĐội ngũ Tickeasy\n\n");
    text.append("Đây là thư tự động, vui lòng không trả lời thư này.");

    String rows =
        row("Đơn hàng", "#" + esc(code), true)
            + row("Sự kiện", esc(event), false)
            + row("Lý do", esc(reason), false)
            + row("Giá trị đơn hàng", esc(money(data.payableAmount())), false)
            + row("Đã hoàn", "<strong>" + esc(money(data.refundedAmount())) + "</strong>", false)
            + row("Không hoàn", esc(money(data.retainedAmount())), false)
            + row("Thời điểm hủy", esc(time(data.cancelledAt())), false);
    String intro = "Đơn hàng <strong>#" + esc(code) + "</strong> đã được hủy.";
    String body =
        paragraph("Kính gửi " + esc(name) + ",")
            + paragraph(intro)
            + details(rows)
            + paragraph(esc(refund))
            + button(data.ordersUrl(), "Xem đơn hàng");
    String html =
        page(
            "Đơn hàng đã được hủy",
            "Hủy đơn hàng",
            "Đơn hàng #" + code + " đã được hủy",
            body,
            "Đây là thư tự động từ Tickeasy, vui lòng không trả lời thư này.");
    return new EmailContent(subject, text.toString(), html);
  }

  private static String refundSentence(long refundedAmount) {
    if (refundedAmount <= 0) {
      return "Đơn hàng này không có khoản nào được hoàn.";
    }
    return "Số tiền hoàn: "
        + money(refundedAmount)
        + ". Tiền được hoàn về phương thức thanh toán ban đầu; thời gian nhận tiền tùy ngân hàng"
        + " hoặc ví.";
  }

  private static String blankTo(String value, String fallback) {
    return value == null || value.isBlank() ? fallback : value;
  }

  private static String reasonText(String reasonType) {
    return switch (reasonType == null ? "" : reasonType) {
      case "BUYER_CANCELLED" -> "theo yêu cầu của bạn";
      case "EVENT_CANCELLED" -> "sự kiện bị hủy";
      case "PAYMENT_EXPIRED" -> "hết hạn thanh toán";
      case "PAYMENT_FAILED" -> "thanh toán không thành công";
      default -> "theo quy định của Tickeasy";
    };
  }
}
