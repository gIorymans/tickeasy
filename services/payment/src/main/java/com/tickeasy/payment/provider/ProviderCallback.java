package com.tickeasy.payment.provider;

/**
 * Verified callback/IPN.
 *
 * @param signatureValid whether the signature matches the gateway secret
 * @param providerEventId id of the callback for the payment_webhooks log, null if unreadable
 * @param result parsed result; null when the body is too malformed to read
 */
public record ProviderCallback(
    boolean signatureValid, String providerEventId, ProviderPaymentResult result) {}
