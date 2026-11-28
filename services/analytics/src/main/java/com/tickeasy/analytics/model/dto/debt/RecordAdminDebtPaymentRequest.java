package com.tickeasy.analytics.model.dto.debt;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import lombok.Data;

@Data
public class RecordAdminDebtPaymentRequest {

  @NotNull(message = "ANALYTICS_DEBT_PAYMENT_AMOUNT_INVALID")
  @Positive(message = "ANALYTICS_DEBT_PAYMENT_AMOUNT_INVALID")
  private Long amount;

  @NotBlank(message = "ANALYTICS_DEBT_PAYMENT_BANK_TRANS_REF_INVALID")
  @Size(max = 100, message = "ANALYTICS_DEBT_PAYMENT_BANK_TRANS_REF_INVALID")
  private String bankTransRef;

  @NotNull(message = "ANALYTICS_DEBT_PAYMENT_PAID_AT_INVALID")
  @PastOrPresent(message = "ANALYTICS_DEBT_PAYMENT_PAID_AT_INVALID")
  private Instant paidAt;

  @Size(max = 2000, message = "ANALYTICS_DEBT_PAYMENT_NOTE_INVALID")
  private String note;
}
