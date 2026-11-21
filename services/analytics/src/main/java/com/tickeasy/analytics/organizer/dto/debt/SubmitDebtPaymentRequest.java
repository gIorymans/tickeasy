package com.tickeasy.analytics.organizer.dto.debt;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import lombok.Data;

/** Text fields of the multipart debt payment form; the proof file is a separate part. */
@Data
public class SubmitDebtPaymentRequest {
  /** Transferred amount in the smallest currency unit; must equal the remaining debt. */
  @NotNull(message = "ANALYTICS_DEBT_PAYMENT_AMOUNT_INVALID")
  @Positive(message = "ANALYTICS_DEBT_PAYMENT_AMOUNT_INVALID")
  private Long amount;

  @NotBlank(message = "ANALYTICS_DEBT_PAYMENT_BANK_TRANS_REF_INVALID")
  @Size(max = 100, message = "ANALYTICS_DEBT_PAYMENT_BANK_TRANS_REF_INVALID")
  private String bankTransRef;

  /** ISO 8601 instant of the bank transfer, for example {@code 2026-11-17T03:00:00Z}. */
  @NotNull(message = "ANALYTICS_DEBT_PAYMENT_PAID_AT_INVALID")
  @PastOrPresent(message = "ANALYTICS_DEBT_PAYMENT_PAID_AT_INVALID")
  private Instant paidAt;

  @Size(max = 2000, message = "ANALYTICS_DEBT_PAYMENT_NOTE_INVALID")
  private String note;
}
