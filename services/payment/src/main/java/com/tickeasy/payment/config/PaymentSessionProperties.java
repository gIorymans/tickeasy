package com.tickeasy.payment.config;

import jakarta.validation.constraints.NotNull;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * Payment session lifecycle settings.
 *
 * @param expiryGrace time a PENDING transaction keeps waiting for a provider result after its
 *     expires_at before it may be marked EXPIRED; business rules allow 2 to 3 minutes for buyers
 *     who pay in the last seconds of the hold
 */
@Validated
@ConfigurationProperties(prefix = "tickeasy.payment.session")
public record PaymentSessionProperties(@NotNull Duration expiryGrace) {}
