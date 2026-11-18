package com.tickeasy.payment.service;

import com.tickeasy.payment.model.dto.method.PaymentMethodResponse;
import java.util.List;

/** Payment methods offered to buyers. */
public interface PaymentMethodService {

  /** Enabled methods ordered by display order. */
  List<PaymentMethodResponse> listActive();
}
