package com.tickeasy.payment.model.dto.method;

import com.tickeasy.payment.model.entity.PaymentMethod;

/**
 * A payment method the buyer can choose at checkout.
 *
 * @param code payment_methods.code, sent back as {@code methodCode} when opening a payment session
 * @param provider {@code VNPAY}, {@code MOMO} or {@code FAKE_PROVIDER}
 * @param displayName name shown to the buyer
 * @param iconUrl icon of the method, null without one
 * @param displayOrder ascending display position
 * @param isActive always true in this list: only enabled methods are returned
 */
public record PaymentMethodResponse(
    String code,
    PaymentMethod.Provider provider,
    String displayName,
    String iconUrl,
    int displayOrder,
    boolean isActive) {}
