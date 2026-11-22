package com.tickeasy.notification.service.impl;

import com.tickeasy.notification.service.SmsSender;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/**
 * Development SMS sender: no SMS provider is integrated yet, so it only logs delivery metadata and
 * never the message text or the full number.
 */
@Slf4j
@Component
public class LoggingSmsSender implements SmsSender {

  @Override
  public void sendSms(String to, String content) {
    String tail = to.length() > 3 ? to.substring(to.length() - 3) : to;
    log.info(
        "[DEV SMS SENDER] Delivered SMS to number ending {}, {} characters",
        tail,
        content.length());
  }
}
