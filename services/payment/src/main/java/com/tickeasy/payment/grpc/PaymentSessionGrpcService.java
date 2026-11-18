package com.tickeasy.payment.grpc;

import com.google.protobuf.Timestamp;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.ErrorMappingInterceptor;
import com.tickeasy.common.grpc.payment.CreatePaymentSessionRequest;
import com.tickeasy.common.grpc.payment.CreatePaymentSessionResponse;
import com.tickeasy.common.grpc.payment.GetOrderPaymentStatusRequest;
import com.tickeasy.common.grpc.payment.GetOrderPaymentStatusResponse;
import com.tickeasy.common.grpc.payment.PaymentSessionGrpc;
import com.tickeasy.payment.exception.PaymentException;
import com.tickeasy.payment.model.dto.session.CreatePaymentSessionCommand;
import com.tickeasy.payment.model.dto.session.OrderPaymentStatusResult;
import com.tickeasy.payment.model.dto.session.PaymentSessionResult;
import com.tickeasy.payment.service.PaymentSessionService;
import io.grpc.Metadata;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import io.grpc.stub.StreamObserver;
import java.time.Instant;
import java.util.UUID;
import java.util.function.Supplier;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

/**
 * Internal gRPC boundary called by Booking (payment_session.proto). Business failures carry their
 * ErrorCode name in the {@code error-code} trailer, so the Booking adapter can rebuild them with
 * GrpcExceptionUtils.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class PaymentSessionGrpcService extends PaymentSessionGrpc.PaymentSessionImplBase {

  private static final String CURRENCY_VND = "VND";
  private static final int MAX_IDEMPOTENCY_KEY_LENGTH = 255;

  private final PaymentSessionService paymentSessionService;

  @Override
  public void createPaymentSession(
      CreatePaymentSessionRequest request, StreamObserver<CreatePaymentSessionResponse> observer) {
    respond(
        observer,
        () -> {
          CreatePaymentSessionCommand command = toCommand(request);
          PaymentSessionResult session = paymentSessionService.createSession(command);
          CreatePaymentSessionResponse.Builder response =
              CreatePaymentSessionResponse.newBuilder()
                  .setPaymentTransactionId(session.paymentTransactionId().toString())
                  .setProvider(session.provider())
                  .setStatus(session.status())
                  .setPayUrl(nullToEmpty(session.payUrl()))
                  .setQrCodeUrl(nullToEmpty(session.qrCodeUrl()))
                  .setDeeplink(nullToEmpty(session.deeplink()));
          if (session.expiresAt() != null) {
            response.setExpiresAt(toTimestamp(session.expiresAt()));
          }
          return response.build();
        });
  }

  /** Never fails for an unknown order: it answers NONE. */
  @Override
  public void getOrderPaymentStatus(
      GetOrderPaymentStatusRequest request,
      StreamObserver<GetOrderPaymentStatusResponse> observer) {
    respond(
        observer,
        () -> {
          UUID orderId = parseUuid(request.getOrderId(), ErrorCode.PAYMENT_ORDER_ID_INVALID);
          OrderPaymentStatusResult status = paymentSessionService.getOrderPaymentStatus(orderId);

          GetOrderPaymentStatusResponse.Builder response =
              GetOrderPaymentStatusResponse.newBuilder()
                  .setStatus(status.status())
                  .setAmount(status.amount())
                  .setProviderTransId(nullToEmpty(status.providerTransId()))
                  .setPayUrl(nullToEmpty(status.payUrl()))
                  .setMethodCode(nullToEmpty(status.methodCode()))
                  .setMethodName(nullToEmpty(status.methodName()));
          if (status.expiresAt() != null) {
            response.setExpiresAt(toTimestamp(status.expiresAt()));
          }
          if (status.paymentTransactionId() != null) {
            response.setPaymentTransactionId(status.paymentTransactionId().toString());
          }
          if (status.paidAt() != null) {
            response.setPaidAt(toTimestamp(status.paidAt()));
          }
          return response.build();
        });
  }

  private CreatePaymentSessionCommand toCommand(CreatePaymentSessionRequest request) {
    UUID orderId = parseUuid(request.getOrderId(), ErrorCode.PAYMENT_ORDER_ID_INVALID);
    UUID buyerAccountId =
        parseUuid(request.getBuyerAccountId(), ErrorCode.PAYMENT_BUYER_ACCOUNT_ID_INVALID);

    String methodCode = request.getMethodCode().trim();
    if (methodCode.isEmpty()) {
      throw new PaymentException(ErrorCode.PAYMENT_METHOD_CODE_REQUIRED);
    }
    if (request.getAmount() <= 0) {
      throw new PaymentException(ErrorCode.PAYMENT_AMOUNT_INVALID);
    }
    if (!CURRENCY_VND.equals(request.getCurrency())) {
      throw new PaymentException(ErrorCode.PAYMENT_CURRENCY_UNSUPPORTED);
    }
    if (!request.hasExpiresAt()) {
      throw new PaymentException(ErrorCode.PAYMENT_EXPIRES_AT_INVALID);
    }
    Instant expiresAt = toInstant(request.getExpiresAt());
    if (!expiresAt.isAfter(Instant.now())) {
      throw new PaymentException(ErrorCode.PAYMENT_EXPIRES_AT_INVALID);
    }
    String idempotencyKey = request.getIdempotencyKey();
    if (idempotencyKey.isBlank() || idempotencyKey.length() > MAX_IDEMPOTENCY_KEY_LENGTH) {
      throw new PaymentException(ErrorCode.PAYMENT_IDEMPOTENCY_KEY_INVALID);
    }

    return new CreatePaymentSessionCommand(
        orderId,
        buyerAccountId,
        methodCode,
        request.getAmount(),
        CURRENCY_VND,
        expiresAt,
        request.getOrderInfo(),
        idempotencyKey);
  }

  private static UUID parseUuid(String value, ErrorCode errorCode) {
    try {
      UUID uuid = UUID.fromString(value);
      if (!uuid.toString().equalsIgnoreCase(value)) {
        throw new PaymentException(errorCode);
      }
      return uuid;
    } catch (IllegalArgumentException ex) {
      throw new PaymentException(errorCode);
    }
  }

  private <T> void respond(StreamObserver<T> observer, Supplier<T> operation) {
    T response;
    try {
      response = operation.get();
    } catch (PaymentException ex) {
      observer.onError(toStatusException(ex));
      return;
    } catch (StatusRuntimeException ex) {
      observer.onError(ex);
      return;
    } catch (RuntimeException ex) {
      log.error("Payment session gRPC call failed", ex);
      observer.onError(
          Status.INTERNAL.withDescription("Internal payment error").asRuntimeException());
      return;
    }
    observer.onNext(response);
    observer.onCompleted();
  }

  private static StatusRuntimeException toStatusException(PaymentException ex) {
    ErrorCode errorCode = ex.getErrorCode();
    Status status =
        switch (errorCode) {
          case PAYMENT_IDEMPOTENCY_KEY_CONFLICT -> Status.ALREADY_EXISTS;
          case PAYMENT_METHOD_NOT_FOUND,
                  PAYMENT_METHOD_INACTIVE,
                  PAYMENT_PROVIDER_UNSUPPORTED,
                  PAYMENT_ORDER_ALREADY_PAID ->
              Status.FAILED_PRECONDITION;
          case PAYMENT_PROVIDER_UNAVAILABLE -> Status.UNAVAILABLE;
          case PAYMENT_ORDER_ID_INVALID,
                  PAYMENT_BUYER_ACCOUNT_ID_INVALID,
                  PAYMENT_METHOD_CODE_REQUIRED,
                  PAYMENT_AMOUNT_INVALID,
                  PAYMENT_CURRENCY_UNSUPPORTED,
                  PAYMENT_EXPIRES_AT_INVALID,
                  PAYMENT_IDEMPOTENCY_KEY_INVALID ->
              Status.INVALID_ARGUMENT;
          default -> Status.INTERNAL;
        };
    Metadata trailers = new Metadata();
    trailers.put(ErrorMappingInterceptor.ERROR_CODE_KEY, errorCode.name());
    return status.withDescription(ex.getMessage()).asRuntimeException(trailers);
  }

  private static Instant toInstant(Timestamp timestamp) {
    return Instant.ofEpochSecond(timestamp.getSeconds(), timestamp.getNanos());
  }

  private static Timestamp toTimestamp(Instant instant) {
    return Timestamp.newBuilder()
        .setSeconds(instant.getEpochSecond())
        .setNanos(instant.getNano())
        .build();
  }

  private static String nullToEmpty(String value) {
    return value == null ? "" : value;
  }
}
