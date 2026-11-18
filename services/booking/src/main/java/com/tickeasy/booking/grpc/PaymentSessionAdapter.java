package com.tickeasy.booking.grpc;

import com.google.protobuf.Timestamp;
import com.tickeasy.booking.model.dto.payment.OrderPaymentStatus;
import com.tickeasy.booking.model.dto.payment.PaymentSessionResult;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.BaseGrpcClient;
import com.tickeasy.common.grpc.payment.CreatePaymentSessionRequest;
import com.tickeasy.common.grpc.payment.CreatePaymentSessionResponse;
import com.tickeasy.common.grpc.payment.GetOrderPaymentStatusRequest;
import com.tickeasy.common.grpc.payment.GetOrderPaymentStatusResponse;
import com.tickeasy.common.grpc.payment.PaymentSessionGrpc;
import io.grpc.Channel;
import io.grpc.StatusRuntimeException;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Creates payment sessions and reads the payment state of orders from Payment
 * (payment_session.proto). Business failures of Payment come back as their own {@code PAYMENT_*}
 * error code through {@link BaseGrpcClient}; a Payment that cannot answer is {@code
 * BOOKING_PAYMENT_UNAVAILABLE}.
 */
@Slf4j
@Component
public class PaymentSessionAdapter extends BaseGrpcClient {

  private static final String CURRENCY_VND = "VND";

  private final PaymentSessionGrpc.PaymentSessionBlockingStub stub;
  private final long deadlineMs;

  public PaymentSessionAdapter(
      @Qualifier("paymentChannel") Channel channel,
      @Value("${tickeasy.booking.payment.grpc-deadline-ms}") long deadlineMs) {
    if (deadlineMs < 1) {
      throw new IllegalArgumentException("Payment gRPC deadline must be positive");
    }
    this.stub = PaymentSessionGrpc.newBlockingStub(channel);
    this.deadlineMs = deadlineMs;
  }

  /**
   * Creates the payment session of an order, or returns the one already created with the same
   * idempotency key.
   *
   * @param expiresAt the payment link must stop working by then
   * @throws BusinessException a {@code PAYMENT_*} code when Payment refuses the request, {@code
   *     BOOKING_PAYMENT_UNAVAILABLE} when Payment cannot answer
   */
  public PaymentSessionResult createSession(
      UUID orderId,
      UUID buyerAccountId,
      String methodCode,
      long amount,
      Instant expiresAt,
      String orderInfo,
      String idempotencyKey) {
    CreatePaymentSessionRequest.Builder request = CreatePaymentSessionRequest.newBuilder();
    request.setOrderId(orderId.toString());
    request.setBuyerAccountId(buyerAccountId.toString());
    request.setMethodCode(methodCode);
    request.setAmount(amount);
    request.setCurrency(CURRENCY_VND);
    request.setExpiresAt(toTimestamp(expiresAt));
    request.setOrderInfo(orderInfo);
    request.setIdempotencyKey(idempotencyKey);
    CreatePaymentSessionRequest built = request.build();

    CreatePaymentSessionResponse response;
    try {
      response =
          executeGrpc(
              () ->
                  stub.withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                      .createPaymentSession(built));
    } catch (StatusRuntimeException ex) {
      log.error("Payment CreatePaymentSession failed for order {}", orderId, ex);
      throw new BusinessException(ErrorCode.BOOKING_PAYMENT_UNAVAILABLE);
    }

    Instant sessionExpiresAt = null;
    if (response.hasExpiresAt()) {
      sessionExpiresAt = toInstant(response.getExpiresAt());
    }
    return new PaymentSessionResult(
        UUID.fromString(response.getPaymentTransactionId()),
        response.getProvider(),
        response.getStatus(),
        emptyToNull(response.getPayUrl()),
        emptyToNull(response.getQrCodeUrl()),
        emptyToNull(response.getDeeplink()),
        sessionExpiresAt);
  }

  /**
   * Payment state of an order; Payment first expires sessions whose time and grace have ended.
   *
   * @throws BusinessException {@code BOOKING_PAYMENT_UNAVAILABLE} when Payment cannot answer
   */
  public OrderPaymentStatus getOrderPaymentStatus(UUID orderId) {
    GetOrderPaymentStatusRequest request =
        GetOrderPaymentStatusRequest.newBuilder().setOrderId(orderId.toString()).build();
    GetOrderPaymentStatusResponse response;
    try {
      response =
          executeGrpc(
              () ->
                  stub.withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                      .getOrderPaymentStatus(request));
    } catch (StatusRuntimeException ex) {
      log.error("Payment GetOrderPaymentStatus failed for order {}", orderId, ex);
      throw new BusinessException(ErrorCode.BOOKING_PAYMENT_UNAVAILABLE);
    }
    Instant expiresAt = null;
    if (response.hasExpiresAt()) {
      expiresAt = toInstant(response.getExpiresAt());
    }
    return new OrderPaymentStatus(
        response.getStatus(),
        emptyToNull(response.getPayUrl()),
        expiresAt,
        emptyToNull(response.getMethodCode()),
        emptyToNull(response.getMethodName()),
        emptyToNull(response.getProviderTransId()));
  }

  private static Timestamp toTimestamp(Instant instant) {
    return Timestamp.newBuilder()
        .setSeconds(instant.getEpochSecond())
        .setNanos(instant.getNano())
        .build();
  }

  private static Instant toInstant(Timestamp timestamp) {
    return Instant.ofEpochSecond(timestamp.getSeconds(), timestamp.getNanos());
  }

  private static String emptyToNull(String value) {
    return value == null || value.isEmpty() ? null : value;
  }
}
