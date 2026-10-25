package com.tickeasy.payment.repository;

import com.tickeasy.payment.model.entity.PaymentMethod;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PaymentMethodRepository extends JpaRepository<PaymentMethod, String> {
  List<PaymentMethod> findByActiveTrueOrderByDisplayOrderAsc();
}
