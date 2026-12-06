package com.tickeasy.notification.service;

import static com.tickeasy.notification.service.EmailLayout.details;
import static com.tickeasy.notification.service.EmailLayout.esc;
import static com.tickeasy.notification.service.EmailLayout.page;
import static com.tickeasy.notification.service.EmailLayout.paragraph;
import static com.tickeasy.notification.service.EmailLayout.row;

/**
 * Vietnamese email carrying a one-time code from Identity: sign-up, password reset, step-up
 * verification of a sensitive account action, and organization representative transfer.
 */
public final class OtpEmailTemplate {

  private static final String FOOTER =
      "Đây là thư tự động từ Tickeasy, vui lòng không trả lời thư này.";

  private OtpEmailTemplate() {}

  /** Wording that differs between purposes. */
  private record Copy(String subject, String kicker, String heading, String action) {}

  /**
   * Renders the email.
   *
   * @param purpose OTP purpose code from Identity, such as {@code REGISTRATION}
   * @param otp the code itself
   * @param expiryMinutes how long the code stays valid
   */
  public static EmailContent render(String purpose, String otp, int expiryMinutes) {
    Copy copy = copy(purpose);
    String validity = expiryMinutes + " phút";

    String text =
        "Xin chào,\n\n"
            + "Mã xác thực "
            + copy.action()
            + " của bạn là: "
            + otp
            + "\n"
            + "Mã có hiệu lực trong "
            + validity
            + ". Vui lòng không chia sẻ mã này với bất kỳ ai, kể cả nhân viên Tickeasy.\n\n"
            + "Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua thư này. Tài khoản của bạn vẫn an"
            + " toàn.\n\n"
            + "Trân trọng,\nĐội ngũ Tickeasy\n\n"
            + "Đây là thư tự động, vui lòng không trả lời thư này.";

    String codeBox =
        "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\""
            + " border=\"0\" style=\"margin:0 0 24px 0;\"><tr><td align=\"center\""
            + " style=\"padding:20px 16px;background-color:#fff8e1;border:1px solid #ffc629;"
            + "font-family:'Courier New',Courier,monospace;font-size:32px;line-height:40px;"
            + "font-weight:bold;letter-spacing:8px;color:#16181d;\">"
            + esc(otp)
            + "</td></tr></table>";
    String rows =
        row("Mục đích", esc(capitalize(copy.action())), true)
            + row("Hiệu lực", esc(validity) + " kể từ khi gửi", false);
    String warning =
        "<p style=\"margin:0;font-size:14px;color:#4a4f5a;\">Nếu bạn không thực hiện yêu cầu"
            + " này, hãy bỏ qua thư. Tài khoản của bạn vẫn an toàn.</p>";
    String body =
        paragraph("Xin chào,")
            + paragraph("Dùng mã dưới đây để " + esc(copy.action()) + ":")
            + codeBox
            + details(rows)
            + paragraph(
                "<strong>Không chia sẻ mã này với bất kỳ ai</strong>, kể cả nhân viên Tickeasy.")
            + warning;

    String html =
        page(
            copy.heading(),
            copy.kicker(),
            "Mã xác thực có hiệu lực trong " + validity,
            body,
            FOOTER);
    return new EmailContent(copy.subject(), text, html);
  }

  private static Copy copy(String purpose) {
    return switch (purpose == null ? "" : purpose) {
      case "REGISTRATION" ->
          new Copy(
              "[Tickeasy] Mã xác thực đăng ký tài khoản",
              "Đăng ký tài khoản",
              "Xác thực email của bạn",
              "hoàn tất đăng ký tài khoản Tickeasy");
      case "PASSWORD_RESET" ->
          new Copy(
              "[Tickeasy] Mã xác thực đặt lại mật khẩu",
              "Đặt lại mật khẩu",
              "Đặt lại mật khẩu",
              "đặt lại mật khẩu Tickeasy");
      case "STEP_UP" ->
          new Copy(
              "[Tickeasy] Mã xác thực bảo mật tài khoản",
              "Bảo mật tài khoản",
              "Xác nhận thao tác bảo mật",
              "xác nhận thao tác bảo mật trên tài khoản Tickeasy");
      case "REPRESENTATIVE_TRANSFER" ->
          new Copy(
              "[Tickeasy] Mã xác thực chuyển người đại diện tổ chức",
              "Tổ chức",
              "Xác nhận chuyển người đại diện",
              "xác nhận chuyển người đại diện tổ chức trên Tickeasy");
      default ->
          new Copy(
              "[Tickeasy] Mã xác thực OTP",
              "Mã xác thực",
              "Mã xác thực của bạn",
              "xác thực tài khoản Tickeasy");
    };
  }

  private static String capitalize(String value) {
    return value.isEmpty() ? value : Character.toUpperCase(value.charAt(0)) + value.substring(1);
  }
}
