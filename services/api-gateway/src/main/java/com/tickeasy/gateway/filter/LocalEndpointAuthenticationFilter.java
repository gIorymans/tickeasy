package com.tickeasy.gateway.filter;

import java.util.List;
import org.springframework.core.Ordered;
import org.springframework.http.server.PathContainer;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.WebFilter;
import org.springframework.web.server.WebFilterChain;
import org.springframework.web.util.pattern.PathPattern;
import org.springframework.web.util.pattern.PathPatternParser;
import reactor.core.publisher.Mono;

/**
 * Applies {@link JwtAuthenticationFilter} and {@link RateLimitFilter} to endpoints served by the
 * gateway's own controllers. Global filters only run for proxied routes, so without this filter
 * local endpoints would skip authentication, accept forged identity headers and have no rate limit.
 */
@Component
public class LocalEndpointAuthenticationFilter implements WebFilter, Ordered {

  private static final List<PathPattern> LOCAL_PATHS =
      List.of(
              "/api/v1/waiting-room-entries/**",
              "/api/v1/admin/waiting-room/**",
              "/api/v1/internal/waiting-room/**")
          .stream()
          .map(PathPatternParser.defaultInstance::parse)
          .toList();

  private final JwtAuthenticationFilter jwtAuthenticationFilter;
  private final RateLimitFilter rateLimitFilter;

  public LocalEndpointAuthenticationFilter(
      JwtAuthenticationFilter jwtAuthenticationFilter, RateLimitFilter rateLimitFilter) {
    this.jwtAuthenticationFilter = jwtAuthenticationFilter;
    this.rateLimitFilter = rateLimitFilter;
  }

  @Override
  public Mono<Void> filter(ServerWebExchange exchange, WebFilterChain chain) {
    PathContainer path = exchange.getRequest().getPath().pathWithinApplication();
    if (LOCAL_PATHS.stream().noneMatch(pattern -> pattern.matches(path))) {
      return chain.filter(exchange);
    }
    return jwtAuthenticationFilter
        .authenticate(exchange)
        .flatMap(
            authenticated ->
                rateLimitFilter.limit(authenticated, () -> chain.filter(authenticated)));
  }

  @Override
  public int getOrder() {
    return -100;
  }
}
