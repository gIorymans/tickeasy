package com.tickeasy.payment.config;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * ZaloPay gateway settings. The provider bean exists only when {@code enabled} is true, so a
 * service without credentials still starts.
 *
 * @param enabled whether the ZaloPay provider is registered
 * @param appId merchant app id issued by ZaloPay
 * @param key1 key signing create, query and refund requests
 * @param key2 key verifying callbacks
 * @param endpoint OpenAPI base, sandbox {@code https://sb-openapi.zalopay.vn/v2}
 * @param callbackUrl public URL ZaloPay posts the payment callback to; blank keeps the URL
 *     registered on the merchant app
 * @param redirectUrlTemplate page the buyer returns to; {@code {orderId}} is replaced by the order
 *     id
 * @param timeout connect and read timeout of each gateway call
 */
@ConfigurationProperties(prefix = "tickeasy.payment.zalopay")
public record ZaloPayProperties(
    boolean enabled,
    long appId,
    String key1,
    String key2,
    String endpoint,
    String callbackUrl,
    String redirectUrlTemplate,
    Duration timeout) {}
