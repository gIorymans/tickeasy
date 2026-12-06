package com.tickeasy.notification.service;

/** Interface for dispatching emails. */
public interface EmailSender {

  /**
   * Sends an email to the recipient.
   *
   * @param to recipient email address
   * @param subject email subject
   * @param body email body content
   */
  void sendEmail(String to, String subject, String body);

  /**
   * Sends an OTP email to the recipient.
   *
   * @param to recipient email address
   * @param purpose business purpose of the OTP
   * @param content rendered subject, plain text alternative and HTML body
   */
  default void sendOtpEmail(String to, String purpose, EmailContent content) {
    sendHtmlEmail(to, content.subject(), content.text(), content.html());
  }

  /**
   * Sends an email with an HTML body and a plain text alternative for clients without HTML.
   *
   * @param to recipient email address
   * @param subject email subject
   * @param textBody plain text alternative
   * @param htmlBody HTML body
   */
  default void sendHtmlEmail(String to, String subject, String textBody, String htmlBody) {
    sendEmail(to, subject, textBody);
  }
}
