package com.tickeasy.notification.service;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.web.util.HtmlUtils;

/**
 * Formal Vietnamese invitation email to join an organization. Every value comes from the event
 * payload and is HTML-escaped before it reaches the HTML body; the plain text part is the fallback
 * for clients that do not render HTML.
 */
public final class InvitationEmailTemplate {

  /** Organizers and invitees are in Vietnam; the payload carries the expiry in UTC. */
  private static final ZoneId DISPLAY_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

  private static final DateTimeFormatter EXPIRY_FORMAT =
      DateTimeFormatter.ofPattern("HH:mm 'ngày' dd/MM/yyyy").withZone(DISPLAY_ZONE);

  private InvitationEmailTemplate() {}

  /** Values shown in the email. */
  public record Data(
      String email,
      String organizationName,
      String inviterName,
      String roleCode,
      String invitationUrl,
      String expiresAt) {}

  /** Rendered email. */
  public record Rendered(String subject, String text, String html) {}

  public static Rendered render(Data data) {
    String organization = data.organizationName();
    String inviter = data.inviterName();
    String role = roleName(data.roleCode());
    String duty = roleDuty(data.roleCode());
    String expiry = formatExpiry(data.expiresAt());

    String subject = "Thư mời tham gia " + organization + " trên Tickeasy";

    String text =
        "Kính gửi Quý anh/chị,\n\n"
            + "Trân trọng kính mời Quý anh/chị tham gia đội ngũ "
            + organization
            + " trên nền tảng Tickeasy với vai trò "
            + role
            + ".\n\n"
            + "THÔNG TIN LỜI MỜI\n"
            + "- Tổ chức: "
            + organization
            + "\n- Vai trò: "
            + role
            + " ("
            + duty
            + ")\n- Người mời: "
            + inviter
            + "\n- Email được mời: "
            + data.email()
            + "\n- Hiệu lực đến: "
            + expiry
            + "\n\n"
            + "Để xem và phản hồi lời mời, Quý anh/chị vui lòng truy cập:\n"
            + data.invitationUrl()
            + "\n\n"
            + "Quý anh/chị vui lòng đăng nhập, hoặc đăng ký tài khoản Tickeasy, bằng chính địa chỉ "
            + data.email()
            + " để chấp nhận lời mời. Sau thời hạn trên, liên kết sẽ không còn hiệu lực; khi đó"
            + " Quý anh/chị có thể đề nghị người mời gửi lại.\n\n"
            + "Nếu Quý anh/chị không mong đợi thư này, xin vui lòng bỏ qua. Tài khoản của Quý"
            + " anh/chị sẽ không có bất kỳ thay đổi nào.\n\n"
            + "Trân trọng,\n"
            + "Đội ngũ Tickeasy\n\n"
            + "Đây là thư tự động, vui lòng không trả lời thư này.";

    Map<String, String> values = new LinkedHashMap<>();
    values.put("organization", escape(organization));
    values.put("inviter", escape(inviter));
    values.put("role", escape(role));
    values.put("duty", escape(duty));
    values.put("email", escape(data.email()));
    values.put("expiry", escape(expiry));
    values.put("url", escape(data.invitationUrl()));
    String html = HTML;
    for (Map.Entry<String, String> entry : values.entrySet()) {
      html = html.replace("{{" + entry.getKey() + "}}", entry.getValue());
    }
    return new Rendered(subject, text, html);
  }

  static String roleName(String roleCode) {
    return switch (roleCode == null ? "" : roleCode) {
      case "ORG_MANAGER" -> "Quản lý tổ chức";
      case "EVENT_MANAGER" -> "Nhân viên quản lý sự kiện";
      case "CHECKIN_STAFF" -> "Nhân viên soát vé";
      default -> "Thành viên";
    };
  }

  private static String roleDuty(String roleCode) {
    return switch (roleCode == null ? "" : roleCode) {
      case "ORG_MANAGER" -> "điều hành toàn bộ sự kiện và nhân sự của tổ chức";
      case "EVENT_MANAGER" -> "quản lý các sự kiện được phân công";
      case "CHECKIN_STAFF" -> "soát vé tại các sự kiện được phân công";
      default -> "tham gia hoạt động của tổ chức";
    };
  }

  private static String formatExpiry(String expiresAt) {
    if (expiresAt == null || expiresAt.isBlank()) {
      return "7 ngày kể từ khi gửi";
    }
    try {
      return EXPIRY_FORMAT.format(Instant.parse(expiresAt)) + " (giờ Việt Nam)";
    } catch (DateTimeParseException ex) {
      return expiresAt;
    }
  }

  private static String escape(String value) {
    return HtmlUtils.htmlEscape(value == null ? "" : value, "UTF-8");
  }

  // Table layout and inline styles: many mail clients drop <style> blocks and flexbox.
  // Colors follow the web theme (ink #16181d, primary #ffc629, border #e2e4e9).
  private static final String HTML =
      """
      <!DOCTYPE html>
      <html lang="vi">
      <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>Thư mời tham gia {{organization}}</title>
      </head>
      <body style="margin:0;padding:0;background-color:#f4f5f7;">
      <div style="display:none;max-height:0;overflow:hidden;">Trân trọng kính mời Quý anh/chị tham gia {{organization}} với vai trò {{role}}.</div>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f4f5f7;">
        <tr>
          <td align="center" style="padding:32px 16px;">
            <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #e2e4e9;">
              <tr>
                <td style="background-color:#16181d;padding:20px 32px;font-family:Arial,Helvetica,sans-serif;font-size:20px;font-weight:bold;letter-spacing:0.5px;color:#ffffff;">
                  Tickeasy
                </td>
              </tr>
              <tr>
                <td style="height:4px;line-height:4px;font-size:0;background-color:#ffc629;">&nbsp;</td>
              </tr>
              <tr>
                <td style="padding:36px 32px 8px 32px;font-family:Arial,Helvetica,sans-serif;color:#16181d;">
                  <p style="margin:0 0 6px 0;font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:#676d7a;">Thư mời tham gia tổ chức</p>
                  <h1 style="margin:0 0 24px 0;font-size:24px;line-height:32px;font-weight:bold;color:#16181d;">{{organization}}</h1>
                  <p style="margin:0 0 16px 0;font-size:15px;line-height:24px;">Kính gửi Quý anh/chị,</p>
                  <p style="margin:0 0 24px 0;font-size:15px;line-height:24px;">Trân trọng kính mời Quý anh/chị tham gia đội ngũ <strong>{{organization}}</strong> trên nền tảng Tickeasy với vai trò <strong>{{role}}</strong>.</p>
                </td>
              </tr>
              <tr>
                <td style="padding:0 32px;">
                  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-top:1px solid #e2e4e9;border-bottom:1px solid #e2e4e9;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;">
                    <tr>
                      <td style="padding:12px 0;width:38%;color:#676d7a;vertical-align:top;">Tổ chức</td>
                      <td style="padding:12px 0;color:#16181d;vertical-align:top;">{{organization}}</td>
                    </tr>
                    <tr>
                      <td style="padding:12px 0;border-top:1px solid #e2e4e9;color:#676d7a;vertical-align:top;">Vai trò</td>
                      <td style="padding:12px 0;border-top:1px solid #e2e4e9;color:#16181d;vertical-align:top;">{{role}}<br><span style="color:#676d7a;">Phụ trách {{duty}}</span></td>
                    </tr>
                    <tr>
                      <td style="padding:12px 0;border-top:1px solid #e2e4e9;color:#676d7a;vertical-align:top;">Người mời</td>
                      <td style="padding:12px 0;border-top:1px solid #e2e4e9;color:#16181d;vertical-align:top;">{{inviter}}</td>
                    </tr>
                    <tr>
                      <td style="padding:12px 0;border-top:1px solid #e2e4e9;color:#676d7a;vertical-align:top;">Email được mời</td>
                      <td style="padding:12px 0;border-top:1px solid #e2e4e9;color:#16181d;vertical-align:top;">{{email}}</td>
                    </tr>
                    <tr>
                      <td style="padding:12px 0;border-top:1px solid #e2e4e9;color:#676d7a;vertical-align:top;">Hiệu lực đến</td>
                      <td style="padding:12px 0;border-top:1px solid #e2e4e9;color:#16181d;vertical-align:top;">{{expiry}}</td>
                    </tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td align="left" style="padding:28px 32px 8px 32px;">
                  <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                    <tr>
                      <td style="background-color:#ffc629;">
                        <a href="{{url}}" target="_blank" style="display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;color:#16181d;text-decoration:none;">Xem và phản hồi lời mời</a>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td style="padding:16px 32px 8px 32px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#4a4f5a;">
                  <p style="margin:0 0 12px 0;">Quý anh/chị vui lòng đăng nhập, hoặc đăng ký tài khoản Tickeasy, bằng chính địa chỉ <strong style="color:#16181d;">{{email}}</strong> để chấp nhận lời mời. Sau thời hạn trên, liên kết sẽ không còn hiệu lực; khi đó Quý anh/chị có thể đề nghị người mời gửi lại.</p>
                  <p style="margin:0 0 12px 0;">Nếu nút trên không hoạt động, xin vui lòng sao chép đường dẫn sau vào trình duyệt:<br><a href="{{url}}" target="_blank" style="color:#1e4fc2;word-break:break-all;">{{url}}</a></p>
                  <p style="margin:0 0 24px 0;">Nếu Quý anh/chị không mong đợi thư này, xin vui lòng bỏ qua. Tài khoản của Quý anh/chị sẽ không có bất kỳ thay đổi nào.</p>
                  <p style="margin:0 0 4px 0;color:#16181d;">Trân trọng,</p>
                  <p style="margin:0 0 32px 0;color:#16181d;font-weight:bold;">Đội ngũ Tickeasy</p>
                </td>
              </tr>
              <tr>
                <td style="padding:20px 32px;background-color:#f4f5f7;border-top:1px solid #e2e4e9;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#676d7a;">
                  Đây là thư tự động từ Tickeasy, vui lòng không trả lời thư này.<br>
                  Thư được gửi tới {{email}} theo lời mời của {{organization}}.
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
      </body>
      </html>
      """;
}
