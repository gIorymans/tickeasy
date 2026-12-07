package com.tickeasy.analytics.model.dto.settlement;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.time.Instant;

/** Text fields of the multipart payout form; the optional proof file is a separate part. */
public record CreateSettlementPayoutRequest(
    @NotNull(message = "VALIDATION_ERROR") @Positive(message = "VALIDATION_ERROR") Long amount,
    @NotBlank(message = "VALIDATION_ERROR") @Size(max = 100, message = "VALIDATION_ERROR")
        String bankTransRef,
    @Size(max = 50, message = "VALIDATION_ERROR") String bankCode,
    @Size(max = 255, message = "VALIDATION_ERROR") String bankAccountHolder,
    @NotNull(message = "VALIDATION_ERROR") @PastOrPresent(message = "VALIDATION_ERROR")
        Instant paidAt,
    @Size(max = 2000, message = "VALIDATION_ERROR") String note) {}
