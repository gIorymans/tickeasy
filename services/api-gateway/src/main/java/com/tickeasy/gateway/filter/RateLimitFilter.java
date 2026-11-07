package com.tickeasy.gateway.filter;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.gateway.config.RateLimitProperties;
import com.tickeasy.gateway.ratelimit.RedisTokenBucketRateLimiter;
import java.net.InetSocketAddress;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.HttpHeaders;
import org.springframework.http.server.PathContainer;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.util.pattern.PathPattern;
import org.springframework.web.util.pattern.PathPatternParser;
import reactor.core.publisher.Mono;

/**
 * Applies the first rate-limit policy whose {@code paths} match the request, or the default policy.
 * Runs after {@link JwtAuthenticationFilter} so authenticated requests are counted per account
 * instead of per IP. Rejections return 429 {@code ERR_RATE_LIMIT_EXCEEDED} with a {@code
 * Retry-After} header.
 */
@Slf4j
@Component
public class RateLimitFilter implements GlobalFilter, Ordered {

  public static final String LIMIT_HEADER = "X-RateLimit-Limit";
  public static final String REMAINING_HEADER = "X-RateLimit-Remaining";

  private static final String KEY_PREFIX = "rate_limit:";

  private final RedisTokenBucketRateLimiter rateLimiter;
  private final RateLimitProperties properties;
  private final Map<String, List<PathPattern>> policyPaths;

  public RateLimitFilter(RedisTokenBucketRateLimiter rateLimiter, RateLimitProperties properties) {
    this.rateLimiter = rateLimiter;
    this.properties = properties;
    if (properties.isEnabled()) {
      validate(properties);
    }
    // Policies are checked in configuration order; the first one whose path matches wins.
    this.policyPaths = new LinkedHashMap<>();
    properties
        .getPolicies()
        .forEach(
            (name, policy) ->
                policyPaths.put(
                    name,
                    policy.getPaths().stream()
                        .map(PathPatternParser.defaultInstance::parse)
                        .toList()));
  }

  @Override
  public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
    return limit(exchange, () -> chain.filter(exchange));
  }

  /**
   * Applies the matching policy, then runs {@code next} when the request is allowed. Also used for
   * endpoints served by the gateway's own controllers, which global filters do not reach.
   *
   * @param exchange current exchange, already authenticated when the policy is keyed by user
   * @param next rest of the chain
   * @return completion of {@code next}, or {@code ERR_RATE_LIMIT_EXCEEDED}
   */
  public Mono<Void> limit(ServerWebExchange exchange, Supplier<Mono<Void>> next) {
    if (!properties.isEnabled()) {
      return next.get();
    }

    String policyName = resolvePolicyName(exchange);
    RateLimitProperties.Policy policy = properties.getPolicies().get(policyName);
    String key = KEY_PREFIX + policyName + ":" + resolveSubject(exchange, policy.getKeyType());

    return rateLimiter
        .tryConsume(key, policy)
        .flatMap(
            decision -> {
              HttpHeaders headers = exchange.getResponse().getHeaders();
              headers.set(LIMIT_HEADER, String.valueOf(policy.getLimit()));
              if (decision.remaining() >= 0) {
                headers.set(REMAINING_HEADER, String.valueOf(decision.remaining()));
              }
              if (decision.allowed()) {
                return next.get();
              }
              long retryAfterSeconds = Math.max(1, (decision.retryAfterMillis() + 999) / 1000);
              headers.set(HttpHeaders.RETRY_AFTER, String.valueOf(retryAfterSeconds));
              log.info("Rate limit exceeded for policy {} and key {}", policyName, key);
              return Mono.error(new BusinessException(ErrorCode.RATE_LIMIT_EXCEEDED));
            });
  }

  private String resolvePolicyName(ServerWebExchange exchange) {
    PathContainer path = exchange.getRequest().getPath().pathWithinApplication();
    for (Map.Entry<String, List<PathPattern>> entry : policyPaths.entrySet()) {
      if (entry.getValue().stream().anyMatch(pattern -> pattern.matches(path))) {
        return entry.getKey();
      }
    }
    return properties.getDefaultPolicy();
  }

  private static String resolveSubject(
      ServerWebExchange exchange, RateLimitProperties.KeyType keyType) {
    if (keyType == RateLimitProperties.KeyType.USER) {
      String userId = exchange.getAttribute(JwtAuthenticationFilter.USER_ID_ATTRIBUTE);
      if (userId != null) {
        return "user:" + userId;
      }
    }
    // X-Forwarded-For is not trusted: the gateway is the edge and clients could forge it to get a
    // fresh bucket per request.
    InetSocketAddress remoteAddress = exchange.getRequest().getRemoteAddress();
    String ip =
        remoteAddress != null && remoteAddress.getAddress() != null
            ? remoteAddress.getAddress().getHostAddress()
            : "unknown";
    return "ip:" + ip;
  }

  private static void validate(RateLimitProperties properties) {
    if (!properties.getPolicies().containsKey(properties.getDefaultPolicy())) {
      throw new IllegalStateException(
          "Default rate-limit policy is not configured: " + properties.getDefaultPolicy());
    }
    properties
        .getPolicies()
        .forEach(
            (name, policy) -> {
              if (policy.getLimit() < 1 || policy.getPeriod().toMillis() < 1) {
                throw new IllegalStateException(
                    "Rate-limit policy " + name + " needs a positive limit and period");
              }
            });
  }

  @Override
  public int getOrder() {
    return -90;
  }
}
