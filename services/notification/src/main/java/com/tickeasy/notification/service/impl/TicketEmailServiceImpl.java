package com.tickeasy.notification.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.redis.service.RedisService;
import com.tickeasy.notification.event.producer.NotificationEventProducer;
import com.tickeasy.notification.grpc.BookingOrderAdapter;
import com.tickeasy.notification.grpc.BookingOrderAdapter.OrderInfo;
import com.tickeasy.notification.model.dto.TicketEmailReceiptResponse;
import com.tickeasy.notification.model.dto.event.TicketEmailRequestedPayload;
import com.tickeasy.notification.model.entity.Notification;
import com.tickeasy.notification.model.entity.NotificationTemplate;
import com.tickeasy.notification.model.entity.OrderRecipient;
import com.tickeasy.notification.repository.NotificationRepository;
import com.tickeasy.notification.repository.OrderRecipientRepository;
import com.tickeasy.notification.service.DeliveryService;
import com.tickeasy.notification.service.TicketEmailService;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
public class TicketEmailServiceImpl implements TicketEmailService {

  public static final String TEMPLATE_CODE = "TICKET_ISSUED";
  public static final String EVENT_TYPE = "TICKET_EMAIL_RESEND";

  private static final String ORDER_STATUS_PAID = "PAID";
  private static final String COOLDOWN_KEY = "notification:ticket-email:cooldown:";
  private static final String HOURLY_KEY = "notification:ticket-email:hourly:";

  private final BookingOrderAdapter bookingOrderAdapter;
  private final OrderRecipientRepository orderRecipientRepository;
  private final NotificationRepository notificationRepository;
  private final DeliveryService deliveryService;
  private final NotificationEventProducer eventProducer;
  private final RedisService redisService;
  private final ObjectMapper objectMapper;
  private final Duration cooldown;
  private final int maxPerHour;

  public TicketEmailServiceImpl(
      BookingOrderAdapter bookingOrderAdapter,
      OrderRecipientRepository orderRecipientRepository,
      NotificationRepository notificationRepository,
      DeliveryService deliveryService,
      NotificationEventProducer eventProducer,
      RedisService redisService,
      ObjectMapper objectMapper,
      @Value("${tickeasy.notification.ticket-email.cooldown}") Duration cooldown,
      @Value("${tickeasy.notification.ticket-email.max-per-hour}") int maxPerHour) {
    this.bookingOrderAdapter = bookingOrderAdapter;
    this.orderRecipientRepository = orderRecipientRepository;
    this.notificationRepository = notificationRepository;
    this.deliveryService = deliveryService;
    this.eventProducer = eventProducer;
    this.redisService = redisService;
    this.objectMapper = objectMapper;
    this.cooldown = cooldown;
    this.maxPerHour = maxPerHour;
  }

  @Override
  @Transactional
  public TicketEmailReceiptResponse requestResend(UUID accountId, UUID orderId) {
    OrderInfo order =
        bookingOrderAdapter
            .findOrder(orderId)
            .orElseThrow(() -> new BusinessException(ErrorCode.NOTIFICATION_ORDER_NOT_FOUND));
    if (!order.buyerAccountId().equals(accountId)) {
      throw new BusinessException(ErrorCode.NOTIFICATION_ORDER_ACCESS_DENIED);
    }
    if (!ORDER_STATUS_PAID.equals(order.status())) {
      throw new BusinessException(ErrorCode.NOTIFICATION_ORDER_NOT_PAID);
    }
    OrderRecipient recipient =
        orderRecipientRepository
            .findById(orderId)
            .orElseThrow(() -> new BusinessException(ErrorCode.NOTIFICATION_TICKETS_NOT_ISSUED));
    boolean hasTickets = recipient.getTickets() != null && recipient.getTickets().size() > 0;
    boolean hasEmail =
        recipient.getContactEmail() != null && !recipient.getContactEmail().isBlank();
    if (!hasTickets || !hasEmail) {
      throw new BusinessException(ErrorCode.NOTIFICATION_TICKETS_NOT_ISSUED);
    }

    enforceRateLimit(orderId);

    ObjectNode params = objectMapper.createObjectNode();
    params.put("orderId", orderId.toString());
    Notification delivery =
        deliveryService.newDelivery(
            null,
            TEMPLATE_CODE,
            accountId,
            recipient.getContactEmail(),
            NotificationTemplate.Channel.EMAIL,
            EVENT_TYPE,
            Notification.ReferenceType.ORDER,
            orderId,
            (JsonNode) params);
    Notification saved = notificationRepository.save(delivery);
    eventProducer.publishTicketEmailRequested(
        new TicketEmailRequestedPayload(saved.getId(), orderId, accountId));

    Instant now = Instant.now();
    return new TicketEmailReceiptResponse(
        saved.getId(), recipient.getContactEmail(), now, now.plus(cooldown));
  }

  /** One request per cooldown and at most maxPerHour per hour for each order. */
  private void enforceRateLimit(UUID orderId) {
    String cooldownKey = COOLDOWN_KEY + orderId;
    if (redisService.exists(cooldownKey)) {
      throw new BusinessException(ErrorCode.NOTIFICATION_TICKET_EMAIL_RATE_LIMITED);
    }
    String hourlyKey = HOURLY_KEY + orderId;
    Long count = redisService.increment(hourlyKey);
    if (count != null && count == 1L) {
      redisService.expire(hourlyKey, 1, TimeUnit.HOURS);
    }
    if (count != null && count > maxPerHour) {
      throw new BusinessException(ErrorCode.NOTIFICATION_TICKET_EMAIL_RATE_LIMITED);
    }
    redisService.setWithTTL(cooldownKey, "1", cooldown.toSeconds(), TimeUnit.SECONDS);
  }
}
