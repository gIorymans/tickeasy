package com.tickeasy.payment.service.impl;

import com.tickeasy.payment.model.dto.method.PaymentMethodResponse;
import com.tickeasy.payment.model.entity.PaymentMethod;
import com.tickeasy.payment.repository.PaymentMethodRepository;
import com.tickeasy.payment.service.PaymentMethodService;
import java.util.ArrayList;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class PaymentMethodServiceImpl implements PaymentMethodService {

  private final PaymentMethodRepository methodRepository;

  @Override
  @Transactional(readOnly = true)
  public List<PaymentMethodResponse> listActive() {
    List<PaymentMethod> methods = methodRepository.findByActiveTrueOrderByDisplayOrderAsc();
    List<PaymentMethodResponse> responses = new ArrayList<>();
    for (PaymentMethod method : methods) {
      int displayOrder = method.getDisplayOrder() == null ? 0 : method.getDisplayOrder();
      responses.add(
          new PaymentMethodResponse(
              method.getCode(),
              method.getProvider(),
              method.getDisplayName(),
              method.getIconUrl(),
              displayOrder,
              true));
    }
    return responses;
  }
}
