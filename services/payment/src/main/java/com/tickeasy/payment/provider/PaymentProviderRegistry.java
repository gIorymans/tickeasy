package com.tickeasy.payment.provider;

import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.payment.exception.PaymentException;
import com.tickeasy.payment.model.entity.PaymentMethod;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Component;

/** Resolves the provider bean of a payment method; profiles decide which providers exist. */
@Component
public class PaymentProviderRegistry {

  private final Map<PaymentMethod.Provider, PaymentProvider> providers =
      new EnumMap<>(PaymentMethod.Provider.class);

  public PaymentProviderRegistry(List<PaymentProvider> providerBeans) {
    for (PaymentProvider bean : providerBeans) {
      PaymentProvider previous = providers.put(bean.provider(), bean);
      if (previous != null) {
        throw new IllegalStateException("Two payment providers registered for " + bean.provider());
      }
    }
  }

  public Optional<PaymentProvider> find(PaymentMethod.Provider provider) {
    return Optional.ofNullable(providers.get(provider));
  }

  public PaymentProvider require(PaymentMethod.Provider provider) {
    PaymentProvider bean = providers.get(provider);
    if (bean == null) {
      throw new PaymentException(ErrorCode.PAYMENT_PROVIDER_UNSUPPORTED);
    }
    return bean;
  }
}
