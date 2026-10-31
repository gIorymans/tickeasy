package com.tickeasy.gateway.model.dto.request;

import java.util.List;
import java.util.Map;
import lombok.Data;

/**
 * SigNoz alert notification. SigNoz sends the Alertmanager webhook format, one notification per
 * alert group; the top-level {@code alert} and {@code sessionId} fields allow a single alert to be
 * sent without that envelope.
 */
@Data
public class WaitingRoomAlertRequest {

  /** {@code firing} or {@code resolved}. */
  private String status;

  /** Alert name when the notification carries a single alert without {@code alerts}. */
  private String alert;

  /** Session the single alert applies to; absent for a platform-wide alert. */
  private String sessionId;

  private List<Alert> alerts;

  /** One alert of an Alertmanager notification. */
  @Data
  public static class Alert {

    /** {@code firing} or {@code resolved}. */
    private String status;

    /** Alert labels; {@code alertname} names the rule and {@code sessionId} scopes it. */
    private Map<String, String> labels;

    /** Alertmanager id of the alert, stable across its firing and resolved notifications. */
    private String fingerprint;
  }
}
