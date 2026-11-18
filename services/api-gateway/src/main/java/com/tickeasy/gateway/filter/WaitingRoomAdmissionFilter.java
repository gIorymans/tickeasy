package com.tickeasy.gateway.filter;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.gateway.service.WaitingRoomService;
import java.nio.charset.StandardCharsets;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.cloud.gateway.support.ServerWebExchangeUtils;
import org.springframework.core.Ordered;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.server.PathContainer;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.util.pattern.PathPattern;
import org.springframework.web.util.pattern.PathPatternParser;
import reactor.core.publisher.Mono;

/**
 * Sends buyers to the waiting room while it is on for a session. Opening booking step 1 or holding
 * tickets then needs a queue pass, whatever the event's own waiting room setting, so SigNoz alerts
 * also protect events that normally skip the queue. While the room is off requests pass untouched.
 * Rejections return 403 {@code GATEWAY_ADMISSION_REQUIRED}, which the Web App answers by opening
 * the waiting room. When Redis fails the request is refused with 503 rather than let through, and a
 * hold that Booking creates (201) uses up the pass it was made with.
 */
@Component
public class WaitingRoomAdmissionFilter implements GlobalFilter, Ordered {

  public static final String QUEUE_PASS_HEADER = "X-Queue-Pass";

  private static final PathPattern BOOKING_CONTEXT =
      PathPatternParser.defaultInstance.parse("/api/v1/event-sessions/{sessionId}/booking-context");
  private static final PathPattern RESERVATIONS =
      PathPatternParser.defaultInstance.parse("/api/v1/reservations");

  private final WaitingRoomService waitingRoomService;
  private final ObjectMapper objectMapper;

  public WaitingRoomAdmissionFilter(
      WaitingRoomService waitingRoomService, ObjectMapper objectMapper) {
    this.waitingRoomService = waitingRoomService;
    this.objectMapper = objectMapper;
  }

  @Override
  public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
    ServerHttpRequest request = exchange.getRequest();
    PathContainer path = request.getPath().pathWithinApplication();
    if (HttpMethod.GET.equals(request.getMethod()) && BOOKING_CONTEXT.matches(path)) {
      String sessionId = BOOKING_CONTEXT.matchAndExtract(path).getUriVariables().get("sessionId");
      return checkAdmission(exchange, chain, sessionId, false);
    }
    if (HttpMethod.POST.equals(request.getMethod()) && RESERVATIONS.matches(path)) {
      return ServerWebExchangeUtils.cacheRequestBody(
          exchange,
          cached ->
              checkAdmission(
                  exchange.mutate().request(cached).build(),
                  chain,
                  readSessionId(
                      exchange.getAttribute(ServerWebExchangeUtils.CACHED_REQUEST_BODY_ATTR)),
                  true));
    }
    return chain.filter(exchange);
  }

  private Mono<Void> checkAdmission(
      ServerWebExchange exchange,
      GatewayFilterChain chain,
      String sessionId,
      boolean consumesPass) {
    String accountId = exchange.getAttribute(JwtAuthenticationFilter.USER_ID_ATTRIBUTE);
    // Without a session or account there is nothing to check; Booking rejects such requests.
    if (sessionId == null || accountId == null) {
      return chain.filter(exchange);
    }
    String passId = exchange.getRequest().getHeaders().getFirst(QUEUE_PASS_HEADER);
    return waitingRoomService
        .hasAdmission(accountId, sessionId, passId)
        .flatMap(
            admitted ->
                admitted
                    ? forward(exchange, chain, consumesPass, accountId, sessionId, passId)
                    : Mono.error(new BusinessException(ErrorCode.GATEWAY_ADMISSION_REQUIRED)));
  }

  private Mono<Void> forward(
      ServerWebExchange exchange,
      GatewayFilterChain chain,
      boolean consumesPass,
      String accountId,
      String sessionId,
      String passId) {
    if (!consumesPass || passId == null) {
      return chain.filter(exchange);
    }
    return chain
        .filter(exchange)
        .then(
            Mono.defer(
                () -> {
                  HttpStatusCode status = exchange.getResponse().getStatusCode();
                  return status != null && status.value() == HttpStatus.CREATED.value()
                      ? waitingRoomService.consumePass(accountId, sessionId, passId)
                      : Mono.empty();
                }));
  }

  private String readSessionId(DataBuffer body) {
    if (body == null) {
      return null;
    }
    try {
      JsonNode root = objectMapper.readTree(body.toString(StandardCharsets.UTF_8));
      // Booking takes camelCase JSON; session_id is still read for clients built on the old mock.
      JsonNode sessionId = root.path("sessionId");
      if (!sessionId.isTextual()) {
        sessionId = root.path("session_id");
      }
      return sessionId.isTextual() ? sessionId.asText() : null;
    } catch (JsonProcessingException e) {
      return null;
    }
  }

  @Override
  public int getOrder() {
    return -80;
  }
}
