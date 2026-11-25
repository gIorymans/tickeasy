package com.tickeasy.common.event;

public final class KafkaTopics {

  private KafkaTopics() {
    // Utility class
  }

  public static final String ACCOUNT_TOPIC = "account-events";
  public static final String ORDER_TOPIC = "order-events";
  public static final String PAYMENT_TOPIC = "payment-events";
  public static final String TICKET_TOPIC = "ticket-events";
  public static final String EVENT_LIFECYCLE_TOPIC = "event-lifecycle-events";
  public static final String ORGANIZATION_TOPIC = "organization-events";
  public static final String NOTIFICATION_TOPIC = "notification-events";
  public static final String SETTLEMENT_TOPIC = "settlement-events";
  public static final String REFUND_REQUEST_TOPIC = "refund-request-events";

  public static final String ACCOUNT_DLT_TOPIC = "account-events-dlt";
  public static final String ORDER_DLT_TOPIC = "order-events-dlt";
  public static final String PAYMENT_DLT_TOPIC = "payment-events-dlt";
  public static final String TICKET_DLT_TOPIC = "ticket-events-dlt";
  public static final String SETTLEMENT_DLT_TOPIC = "settlement-events-dlt";
}
