package com.tickeasy.notification.service;

import static com.tickeasy.notification.service.EmailLayout.esc;
import static com.tickeasy.notification.service.EmailLayout.page;

/** Email of an organizer broadcast. The organizer text is escaped and keeps its line breaks. */
public final class BroadcastEmailTemplate {

  private BroadcastEmailTemplate() {}

  /** Values shown in the email. */
  public record Data(String subject, String content, String eventName) {}

  public static EmailContent render(Data data) {
    String event =
        data.eventName() == null || data.eventName().isBlank() ? "sự kiện" : data.eventName();
    String reason =
        "Thông báo từ ban tổ chức " + event + " qua Tickeasy. Bạn nhận thư này vì đã mua vé.";
    String text =
        data.content()
            + "\n\n--\n"
            + reason
            + "\nĐây là thư tự động, vui lòng không trả lời thư này.";
    String bodyText = esc(data.content()).replace("\r\n", "\n").replace("\n", "<br>");
    String body = "<p style=\"margin:0 0 16px 0;\">" + bodyText + "</p>";
    String html = page(data.subject(), "Thông báo từ ban tổ chức", data.subject(), body, reason);
    return new EmailContent(data.subject(), text, html);
  }
}
