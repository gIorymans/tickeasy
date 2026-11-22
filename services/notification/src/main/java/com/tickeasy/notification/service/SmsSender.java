package com.tickeasy.notification.service;

/** Interface for dispatching SMS messages. */
public interface SmsSender {

  /**
   * Sends a text message.
   *
   * @param to recipient phone number
   * @param content message text
   */
  void sendSms(String to, String content);
}
