package com.tickeasy.payment.provider;

/** Payment link returned by a gateway; qrCodeUrl and deeplink are null when not offered. */
public record ProviderSession(String payUrl, String qrCodeUrl, String deeplink) {}
