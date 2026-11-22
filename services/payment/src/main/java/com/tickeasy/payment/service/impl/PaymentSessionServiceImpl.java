package com.tickeasy.payment.service.impl;

import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.payment.config.PaymentFeeProperties;
import com.tickeasy.payment.exception.PaymentException;
import com.tickeasy.payment.model.dto.session.CreatePaymentSessionCommand;
import com.tickeasy.payment.model.dto.session.OrderPaymentStatusResult;
import com.tickeasy.payment.model.dto.session.PaymentSessionResult;
import com.tickeasy.payment.model.entity.PaymentMethod;
import com.tickeasy.payment.model.entity.PaymentTransaction;
import com.tickeasy.payment.provider.PaymentProvider;
import com.tickeasy.payment.provider.PaymentProviderRegistry;
import com.tickeasy.payment.provider.ProviderSession;
import com.tickeasy.payment.provider.ProviderSessionRequest;
import com.tickeasy.payment.repository.PaymentMethodRepository;
import com.tickeasy.payment.repository.PaymentTransactionRepository;
import com.tickeasy.payment.service.PaymentResultService;
import com.tickeasy.payment.service.PaymentSessionService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

@Slf4j
@Service
public class PaymentSessionServiceImpl implements PaymentSessionService {

  private static final BigDecimal BASIS_POINTS = BigDecimal.valueOf(10_000);

  private final PaymentTransactionRepository transactionRepository;
  private final PaymentMethodRepository methodRepository;
  private final PaymentProviderRegistry providerRegistry;
  private final PaymentResultService paymentResultService;
  private final PaymentFeeProperties feeProperties;
  private final TransactionTemplate transactionTemplate;

  public PaymentSessionServiceImpl(
      PaymentTransactionRepository transactionRepository,
      PaymentMethodRepository methodRepository,
      PaymentProviderRegistry providerRegistry,
      PaymentResultService paymentResultService,
      PaymentFeeProperties feeProperties,
      PlatformTransactionManager transactionManager) {
    this.transactionRepository = transactionRepository;
    this.methodRepository = methodRepository;
    this.providerRegistry = providerRegistry;
    this.paymentResultService = paymentResultService;
    this.feeProperties = feeProperties;
    this.transactionTemplate = new TransactionTemplate(transactionManager);
  }

  @Override
  public PaymentSessionResult createSession(CreatePaymentSessionCommand command) {
    Optional<PaymentTransaction> existing =
        transactionRepository.findByIdempotencyKey(command.idempotencyKey());
    if (existing.isPresent()) {
      return reuse(existing.get(), command);
    }

    try {
      return transactionTemplate.execute(status -> createNew(command));
    } catch (DataIntegrityViolationException ex) {
      // A concurrent request with the same key committed first; answer with its session.
      PaymentTransaction winner =
          transactionRepository
              .findByIdempotencyKey(command.idempotencyKey())
              .orElseThrow(() -> ex);
      return reuse(winner, command);
    }
  }

  @Override
  public OrderPaymentStatusResult getOrderPaymentStatus(UUID orderId) {
    paymentResultService.expireOverdue(orderId);

    List<PaymentTransaction> transactions =
        transactionRepository.findByOrderIdOrderByCreatedAtDesc(orderId);
    if (transactions.isEmpty()) {
      return OrderPaymentStatusResult.none();
    }

    // Precedence of the contract: any SUCCESS, else any PENDING, else the latest transaction.
    PaymentTransaction decisive =
        findLatestWithStatus(transactions, PaymentTransaction.Status.SUCCESS)
            .or(() -> findLatestWithStatus(transactions, PaymentTransaction.Status.PENDING))
            .orElse(transactions.get(0));

    boolean succeeded = decisive.getStatus() == PaymentTransaction.Status.SUCCESS;
    boolean pending = decisive.getStatus() == PaymentTransaction.Status.PENDING;
    String methodName =
        methodRepository
            .findById(decisive.getMethodCode())
            .map(PaymentMethod::getDisplayName)
            .orElse(null);
    return new OrderPaymentStatusResult(
        decisive.getStatus().name(),
        decisive.getId(),
        decisive.getProviderTransId(),
        decisive.getAmount(),
        succeeded ? decisive.getPaidAt() : null,
        pending ? decisive.getPayUrl() : null,
        pending ? decisive.getExpiresAt() : null,
        decisive.getMethodCode(),
        methodName);
  }

  /**
   * Inserts the PENDING transaction, then asks the provider for the link in the same database
   * transaction: a provider failure rolls the row back, so Booking can retry with the same key.
   */
  private PaymentSessionResult createNew(CreatePaymentSessionCommand command) {
    PaymentMethod method =
        methodRepository
            .findById(command.methodCode())
            .orElseThrow(() -> new PaymentException(ErrorCode.PAYMENT_METHOD_NOT_FOUND));
    if (!Boolean.TRUE.equals(method.getActive())) {
      throw new PaymentException(ErrorCode.PAYMENT_METHOD_INACTIVE);
    }
    PaymentProvider provider = providerRegistry.require(method.getProvider());

    boolean alreadyPaid =
        transactionRepository.existsByOrderIdAndStatus(
            command.orderId(), PaymentTransaction.Status.SUCCESS);
    if (alreadyPaid) {
      throw new PaymentException(ErrorCode.PAYMENT_ORDER_ALREADY_PAID);
    }

    int feeRateBp = feeProperties.gatewayPaymentFeeRateBp();
    long feeAmount = gatewayFee(command.amount(), feeRateBp);

    PaymentTransaction transaction =
        PaymentTransaction.builder()
            .orderId(command.orderId())
            .buyerAccountId(command.buyerAccountId())
            .methodCode(method.getCode())
            .provider(method.getProvider())
            .amount(command.amount())
            .gatewayFeeRateBp(feeRateBp)
            .feeConfigVersion(feeProperties.feeConfigVersion())
            .gatewayFeeAmount(feeAmount)
            .netAmount(command.amount() - feeAmount)
            .currency(command.currency())
            .status(PaymentTransaction.Status.PENDING)
            .idempotencyKey(command.idempotencyKey())
            .expiresAt(command.expiresAt())
            .build();
    // Flush first so a duplicate key fails before the provider is called.
    transaction = transactionRepository.saveAndFlush(transaction);

    ProviderSessionRequest providerRequest =
        new ProviderSessionRequest(
            transaction.getId(),
            transaction.getOrderId(),
            transaction.getMethodCode(),
            transaction.getAmount(),
            transaction.getCurrency(),
            transaction.getExpiresAt(),
            command.orderInfo(),
            transaction.getCreatedAt());
    ProviderSession session = callProvider(provider, providerRequest);

    transaction.setPayUrl(session.payUrl());
    transaction.setQrCodeUrl(session.qrCodeUrl());
    transaction.setDeeplink(session.deeplink());
    log.info(
        "Created payment transaction {} for order {} with {}",
        transaction.getId(),
        transaction.getOrderId(),
        transaction.getProvider());
    return toResult(transaction);
  }

  private ProviderSession callProvider(PaymentProvider provider, ProviderSessionRequest request) {
    try {
      return provider.createSession(request);
    } catch (PaymentException ex) {
      throw ex;
    } catch (RuntimeException ex) {
      log.error(
          "{} failed to create a session for transaction {}",
          provider.provider(),
          request.paymentTransactionId(),
          ex);
      throw new PaymentException(ErrorCode.PAYMENT_PROVIDER_UNAVAILABLE);
    }
  }

  /** Same key, same order and amount: the existing session is returned unchanged. */
  private PaymentSessionResult reuse(
      PaymentTransaction existing, CreatePaymentSessionCommand command) {
    boolean sameOrder = existing.getOrderId().equals(command.orderId());
    boolean sameAmount = existing.getAmount() == command.amount();
    if (!sameOrder || !sameAmount) {
      throw new PaymentException(ErrorCode.PAYMENT_IDEMPOTENCY_KEY_CONFLICT);
    }
    return toResult(existing);
  }

  /** Fee is rounded half-up to whole VND, the same rule as the Catalog fee preview. */
  private static long gatewayFee(long amount, int rateBp) {
    BigDecimal weightedAmount = BigDecimal.valueOf(amount).multiply(BigDecimal.valueOf(rateBp));
    BigDecimal roundedFee = weightedAmount.divide(BASIS_POINTS, 0, RoundingMode.HALF_UP);
    return roundedFee.longValueExact();
  }

  private static Optional<PaymentTransaction> findLatestWithStatus(
      List<PaymentTransaction> newestFirst, PaymentTransaction.Status status) {
    return newestFirst.stream().filter(t -> t.getStatus() == status).findFirst();
  }

  private static PaymentSessionResult toResult(PaymentTransaction transaction) {
    return new PaymentSessionResult(
        transaction.getId(),
        transaction.getProvider().name(),
        transaction.getStatus().name(),
        transaction.getPayUrl(),
        transaction.getQrCodeUrl(),
        transaction.getDeeplink(),
        transaction.getExpiresAt());
  }
}
