package com.tickeasy.notification.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.notification.grpc.BookingOrderAdapter;
import com.tickeasy.notification.model.dto.event.TicketEmailRequestedPayload;
import com.tickeasy.notification.model.entity.InAppNotification;
import com.tickeasy.notification.model.entity.Notification;
import com.tickeasy.notification.model.entity.OrderRecipient;
import com.tickeasy.notification.repository.NotificationRepository;
import com.tickeasy.notification.repository.OrderRecipientRepository;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Applies order, ticket and payment events: keeps the {@code order_recipients} read model, adds
 * in-app notifications and sends the transactional emails. It runs inside the consumer's inbox
 * transaction, so a failure rolls everything back and Kafka redelivers the event.
 */
@Slf4j
@Service
public class OrderNotificationHandler {

  private static final String TEMPLATE_TICKET_ISSUED = "TICKET_ISSUED";
  private static final String TEMPLATE_ORDER_CANCELLED = "ORDER_CANCELLED";
  private static final String TEMPLATE_REFUND_COMPLETED = "REFUND_COMPLETED";
  private static final String MY_TICKETS_PATH = "/my-tickets";

  private final OrderRecipientRepository orderRecipientRepository;
  private final NotificationRepository notificationRepository;
  private final InAppNotificationService inAppNotificationService;
  private final DeliveryService deliveryService;
  private final BookingOrderAdapter bookingOrderAdapter;
  private final String webBaseUrl;

  public OrderNotificationHandler(
      OrderRecipientRepository orderRecipientRepository,
      NotificationRepository notificationRepository,
      InAppNotificationService inAppNotificationService,
      DeliveryService deliveryService,
      BookingOrderAdapter bookingOrderAdapter,
      @Value("${tickeasy.notification.web-base-url}") String webBaseUrl) {
    this.orderRecipientRepository = orderRecipientRepository;
    this.notificationRepository = notificationRepository;
    this.inAppNotificationService = inAppNotificationService;
    this.deliveryService = deliveryService;
    this.bookingOrderAdapter = bookingOrderAdapter;
    this.webBaseUrl =
        webBaseUrl.endsWith("/") ? webBaseUrl.substring(0, webBaseUrl.length() - 1) : webBaseUrl;
  }

  /** ORDER_PAID: remember who bought what, and tell the buyer the payment went through. */
  public void onOrderPaid(JsonNode payload) {
    UUID orderId = uuid(payload, "orderId");
    OrderRecipient recipient = findOrNew(orderId, payload);
    recipient.setOrgId(uuid(payload, "orgId"));
    recipient.setEventName(text(payload, "eventName"));
    recipient.setSessionStartAt(instant(payload, "sessionStartAt"));
    recipient.setPaidAt(instant(payload, "paidAt"));
    applyContact(recipient, payload.path("contact"));
    if (!OrderRecipient.STATUS_CANCELLED.equals(recipient.getStatus())) {
      recipient.setStatus(OrderRecipient.STATUS_PAID);
    }
    orderRecipientRepository.save(recipient);

    String event = eventLabel(recipient.getEventName());
    inAppNotificationService.publish(
        recipient.getBuyerAccountId(),
        InAppNotification.Type.ORDER,
        "Thanh toán thành công",
        "Đơn hàng " + event + " đã được thanh toán. Vé sẽ có trong mục Vé của tôi sau ít phút.",
        "/orders/" + orderId,
        Notification.ReferenceType.ORDER,
        orderId);
  }

  /** TICKETS_ISSUED: store the tickets, email them to the contact and tell the buyer. */
  public void onTicketsIssued(JsonNode payload) {
    UUID orderId = uuid(payload, "orderId");
    OrderRecipient recipient = findOrNew(orderId, payload);
    if (text(payload, "eventName") != null) {
      recipient.setEventName(text(payload, "eventName"));
    }
    recipient.setSessionStartAt(instant(payload, "sessionStartAt"));
    applyContact(recipient, payload.path("recipient"));
    recipient.setTickets(payload.path("tickets"));
    orderRecipientRepository.save(recipient);

    String email = recipient.getContactEmail();
    if (email != null && !email.isBlank()) {
      EmailContent content = ticketEmail(recipient);
      deliveryService.sendEmailAndRecord(
          email,
          recipient.getBuyerAccountId(),
          TEMPLATE_TICKET_ISSUED,
          "TICKETS_ISSUED",
          Notification.ReferenceType.ORDER,
          orderId,
          content);
    }
    inAppNotificationService.publish(
        recipient.getBuyerAccountId(),
        InAppNotification.Type.ORDER,
        "Vé đã được phát hành",
        "Vé "
            + eventLabel(recipient.getEventName())
            + " đã sẵn sàng. Xem vé và mã QR trong Vé của tôi.",
        MY_TICKETS_PATH,
        Notification.ReferenceType.ORDER,
        orderId);
  }

  /** ORDER_CANCELLED: close the order in the read model, email a paid refund, tell the buyer. */
  public void onOrderCancelled(JsonNode payload) {
    UUID orderId = uuid(payload, "orderId");
    UUID buyerId = uuid(payload, "buyerAccountId");
    boolean wasPaid = payload.path("wasPaid").asBoolean(false);
    String reasonType = text(payload, "cancellationReasonType");
    Optional<OrderRecipient> found = orderRecipientRepository.findById(orderId);
    found.ifPresent(r -> r.setStatus(OrderRecipient.STATUS_CANCELLED));
    found.ifPresent(orderRecipientRepository::save);

    String title = "Đơn hàng đã được hủy";
    String body = "Đơn hàng của bạn đã được hủy.";
    if ("PAYMENT_EXPIRED".equals(reasonType)) {
      title = "Đơn hàng đã hết hạn thanh toán";
      body = "Đơn hàng đã hết hạn thanh toán nên chỗ giữ đã được trả lại.";
    } else if ("PAYMENT_FAILED".equals(reasonType)) {
      title = "Thanh toán không thành công";
      body = "Thanh toán không thành công nên đơn hàng đã được hủy.";
    } else if (wasPaid) {
      long refunded = payload.path("refundedAmount").asLong(0);
      body =
          refunded > 0
              ? "Đơn hàng đã được hủy. Số tiền hoàn: " + EmailLayout.money(refunded) + "."
              : "Đơn hàng đã được hủy. Đơn hàng này không có khoản nào được hoàn.";
    }
    inAppNotificationService.publish(
        buyerId,
        InAppNotification.Type.ORDER,
        title,
        body,
        "/orders/" + orderId,
        Notification.ReferenceType.ORDER,
        orderId);

    boolean canEmail = wasPaid && found.isPresent() && hasEmail(found.get());
    if (!canEmail) {
      log.info("No cancellation email for order {}: unpaid or no contact known", orderId);
      return;
    }
    OrderRecipient recipient = found.get();
    OrderCancelledEmailTemplate.Data data =
        new OrderCancelledEmailTemplate.Data(
            recipient.getContactName(),
            orderId.toString(),
            recipient.getEventName(),
            reasonType,
            payload.path("payableAmount").asLong(0),
            payload.path("refundedAmount").asLong(0),
            payload.path("retainedAmount").asLong(0),
            instant(payload, "cancelledAt"),
            webBaseUrl + "/orders/" + orderId);
    deliveryService.sendEmailAndRecord(
        recipient.getContactEmail(),
        buyerId,
        TEMPLATE_ORDER_CANCELLED,
        "ORDER_CANCELLED",
        Notification.ReferenceType.ORDER,
        orderId,
        OrderCancelledEmailTemplate.render(data));
  }

  /** PAYMENT_REFUNDED: tell the buyer the late payment was returned in full. */
  public void onPaymentRefunded(JsonNode payload) {
    UUID orderId = uuid(payload, "orderId");
    UUID buyerId = uuid(payload, "buyerAccountId");
    long amount = payload.path("refundAmount").asLong(0);
    inAppNotificationService.publish(
        buyerId,
        InAppNotification.Type.ORDER,
        "Đã hoàn tiền",
        "Tickeasy đã hoàn " + EmailLayout.money(amount) + " về phương thức thanh toán ban đầu.",
        "/orders/" + orderId,
        Notification.ReferenceType.ORDER,
        orderId);

    OrderRecipient recipient =
        orderRecipientRepository.findById(orderId).orElseGet(() -> unpaidRecipient(orderId));
    if (!hasEmail(recipient)) {
      log.info("No refund email for order {}: no contact known", orderId);
      return;
    }
    RefundEmailTemplate.Data data =
        new RefundEmailTemplate.Data(
            recipient.getContactName(),
            orderId.toString(),
            recipient.getEventName(),
            text(payload, "provider"),
            amount,
            instant(payload, "completedAt"),
            webBaseUrl + "/orders/" + orderId);
    deliveryService.sendEmailAndRecord(
        recipient.getContactEmail(),
        buyerId,
        TEMPLATE_REFUND_COMPLETED,
        "PAYMENT_REFUNDED",
        Notification.ReferenceType.ORDER,
        orderId,
        RefundEmailTemplate.render(data));
  }

  /** TICKET_EMAIL_REQUESTED: send the resent ticket email of one PENDING delivery. */
  public void onTicketEmailRequested(TicketEmailRequestedPayload payload) {
    Optional<Notification> found = notificationRepository.findById(payload.notificationId());
    if (found.isEmpty() || found.get().getStatus() != Notification.Status.PENDING) {
      log.info("Skipping ticket email {}: missing or already handled", payload.notificationId());
      return;
    }
    Notification delivery = found.get();
    Optional<OrderRecipient> recipient = orderRecipientRepository.findById(payload.orderId());
    boolean ready =
        recipient.isPresent()
            && recipient.get().getTickets() != null
            && recipient.get().getTickets().size() > 0;
    if (!ready) {
      delivery.setStatus(Notification.Status.FAILED);
      delivery.setLastError("Tickets of the order are not stored");
      notificationRepository.save(delivery);
      return;
    }
    deliveryService.deliverEmail(delivery, ticketEmail(recipient.get()));
  }

  private EmailContent ticketEmail(OrderRecipient recipient) {
    List<TicketEmailTemplate.Ticket> tickets = new ArrayList<>();
    for (JsonNode ticket : recipient.getTickets()) {
      tickets.add(
          new TicketEmailTemplate.Ticket(
              text(ticket, "ticketTypeName"), text(ticket, "seatLabel")));
    }
    TicketEmailTemplate.Data data =
        new TicketEmailTemplate.Data(
            recipient.getContactName(),
            recipient.getOrderId().toString(),
            recipient.getEventName(),
            recipient.getSessionStartAt(),
            tickets,
            webBaseUrl + MY_TICKETS_PATH);
    return TicketEmailTemplate.render(data);
  }

  private OrderRecipient findOrNew(UUID orderId, JsonNode payload) {
    Optional<OrderRecipient> found = orderRecipientRepository.findById(orderId);
    if (found.isPresent()) {
      return found.get();
    }
    return OrderRecipient.builder()
        .orderId(orderId)
        .eventId(uuid(payload, "catalogEventId"))
        .sessionId(uuid(payload, "sessionId"))
        .buyerAccountId(uuid(payload, "buyerAccountId"))
        .status(OrderRecipient.STATUS_PAID)
        .build();
  }

  /**
   * Contact of an order that never reached PAID, so no event brought it here. Not saved: {@code
   * order_recipients} is the audience of broadcasts to ticket holders. When Booking cannot answer,
   * the buyer still has the in-app notification.
   */
  private OrderRecipient unpaidRecipient(UUID orderId) {
    OrderRecipient recipient = OrderRecipient.builder().orderId(orderId).build();
    try {
      bookingOrderAdapter
          .findOrder(orderId)
          .ifPresent(
              order -> {
                recipient.setContactName(order.contactName());
                recipient.setContactEmail(order.contactEmail());
              });
    } catch (BusinessException ex) {
      log.warn("Could not read the contact of order {} from Booking", orderId, ex);
    }
    return recipient;
  }

  private void applyContact(OrderRecipient recipient, JsonNode contact) {
    recipient.setContactName(text(contact, "name"));
    recipient.setContactEmail(text(contact, "email"));
    recipient.setContactPhone(text(contact, "phone"));
  }

  private boolean hasEmail(OrderRecipient recipient) {
    return recipient.getContactEmail() != null && !recipient.getContactEmail().isBlank();
  }

  private String eventLabel(String eventName) {
    return eventName == null || eventName.isBlank() ? "của bạn" : eventName;
  }

  private UUID uuid(JsonNode node, String field) {
    String value = text(node, field);
    return value == null ? null : UUID.fromString(value);
  }

  private String text(JsonNode node, String field) {
    JsonNode value = node.path(field);
    if (value.isMissingNode() || value.isNull()) {
      return null;
    }
    return value.asText();
  }

  private Instant instant(JsonNode node, String field) {
    String value = text(node, field);
    if (value == null || value.isBlank()) {
      return null;
    }
    try {
      return Instant.parse(value);
    } catch (DateTimeParseException ex) {
      throw new IllegalArgumentException("Field " + field + " is not an ISO instant", ex);
    }
  }
}
