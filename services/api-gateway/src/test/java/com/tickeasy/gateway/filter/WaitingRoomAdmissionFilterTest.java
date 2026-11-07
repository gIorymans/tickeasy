package com.tickeasy.gateway.filter;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.gateway.service.WaitingRoomService;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.core.io.buffer.DataBufferUtils;
import org.springframework.http.HttpStatus;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

class WaitingRoomAdmissionFilterTest {

  private static final String ACCOUNT = "account-1";
  private static final String SESSION = "session-1";
  private static final String CONTEXT_PATH =
      "/api/v1/event-sessions/" + SESSION + "/booking-context";

  private final WaitingRoomService service = mock(WaitingRoomService.class);
  private final WaitingRoomAdmissionFilter filter =
      new WaitingRoomAdmissionFilter(service, new ObjectMapper());
  private final AtomicReference<ServerWebExchange> forwarded = new AtomicReference<>();
  private final GatewayFilterChain chain =
      exchange -> {
        forwarded.set(exchange);
        return Mono.empty();
      };

  private static MockServerWebExchange authenticated(MockServerHttpRequest request) {
    MockServerWebExchange exchange = MockServerWebExchange.from(request);
    exchange.getAttributes().put(JwtAuthenticationFilter.USER_ID_ATTRIBUTE, ACCOUNT);
    return exchange;
  }

  @Test
  void forwardsBookingContextWhenAdmitted() {
    when(service.hasAdmission(ACCOUNT, SESSION, "pass-1")).thenReturn(Mono.just(true));

    filter
        .filter(
            authenticated(
                MockServerHttpRequest.get(CONTEXT_PATH)
                    .header(WaitingRoomAdmissionFilter.QUEUE_PASS_HEADER, "pass-1")
                    .build()),
            chain)
        .block();

    assertThat(forwarded.get()).isNotNull();
  }

  @Test
  void rejectsBookingContextWithoutAdmission() {
    when(service.hasAdmission(ACCOUNT, SESSION, null)).thenReturn(Mono.just(false));

    assertThatThrownBy(
            () ->
                filter
                    .filter(authenticated(MockServerHttpRequest.get(CONTEXT_PATH).build()), chain)
                    .block())
        .isInstanceOfSatisfying(
            BusinessException.class,
            e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.GATEWAY_ADMISSION_REQUIRED));
    assertThat(forwarded.get()).isNull();
  }

  @Test
  void checksReservationSessionFromBodyAndForwardsBodyIntact() {
    String body = "{\"session_id\":\"" + SESSION + "\",\"seat_ids\":[\"a\"]}";
    when(service.hasAdmission(ACCOUNT, SESSION, null)).thenReturn(Mono.just(true));

    filter
        .filter(authenticated(MockServerHttpRequest.post("/api/v1/reservations").body(body)), chain)
        .block();

    String received =
        DataBufferUtils.join(forwarded.get().getRequest().getBody())
            .map(buffer -> buffer.toString(StandardCharsets.UTF_8))
            .block();
    assertThat(received).isEqualTo(body);
  }

  @Test
  void rejectsReservationWithoutAdmission() {
    String body = "{\"session_id\":\"" + SESSION + "\"}";
    when(service.hasAdmission(ACCOUNT, SESSION, null)).thenReturn(Mono.just(false));

    assertThatThrownBy(
            () ->
                filter
                    .filter(
                        authenticated(
                            MockServerHttpRequest.post("/api/v1/reservations").body(body)),
                        chain)
                    .block())
        .isInstanceOf(BusinessException.class);
    assertThat(forwarded.get()).isNull();
  }

  @Test
  void consumesPassWhenBookingCreatesTheHold() {
    when(service.hasAdmission(ACCOUNT, SESSION, "pass-1")).thenReturn(Mono.just(true));
    when(service.consumePass(ACCOUNT, SESSION, "pass-1")).thenReturn(Mono.empty());

    filter.filter(reservationWithPass(), respondWith(HttpStatus.CREATED)).block();

    verify(service).consumePass(ACCOUNT, SESSION, "pass-1");
  }

  @Test
  void keepsPassWhenTheHoldFails() {
    when(service.hasAdmission(ACCOUNT, SESSION, "pass-1")).thenReturn(Mono.just(true));

    filter.filter(reservationWithPass(), respondWith(HttpStatus.CONFLICT)).block();

    verify(service, never()).consumePass(ACCOUNT, SESSION, "pass-1");
  }

  @Test
  void doesNotForwardWhenTheAdmissionCheckFails() {
    when(service.hasAdmission(ACCOUNT, SESSION, null))
        .thenReturn(Mono.error(new BusinessException(ErrorCode.WAITING_ROOM_UNAVAILABLE)));

    assertThatThrownBy(
            () ->
                filter
                    .filter(authenticated(MockServerHttpRequest.get(CONTEXT_PATH).build()), chain)
                    .block())
        .isInstanceOf(BusinessException.class);
    assertThat(forwarded.get()).isNull();
  }

  private static MockServerWebExchange reservationWithPass() {
    return authenticated(
        MockServerHttpRequest.post("/api/v1/reservations")
            .header(WaitingRoomAdmissionFilter.QUEUE_PASS_HEADER, "pass-1")
            .body("{\"session_id\":\"" + SESSION + "\"}"));
  }

  private static GatewayFilterChain respondWith(HttpStatus status) {
    return exchange -> {
      exchange.getResponse().setStatusCode(status);
      return Mono.empty();
    };
  }

  @Test
  void forwardsMalformedReservationBodyForBookingToReject() {
    filter
        .filter(
            authenticated(MockServerHttpRequest.post("/api/v1/reservations").body("not json")),
            chain)
        .block();

    assertThat(forwarded.get()).isNotNull();
    verifyNoInteractions(service);
  }

  @Test
  void ignoresOtherRequests() {
    filter
        .filter(
            authenticated(MockServerHttpRequest.get("/api/v1/reservations/some-id").build()), chain)
        .block();

    assertThat(forwarded.get()).isNotNull();
    verifyNoInteractions(service);
  }

  @Test
  void forwardsUnauthenticatedRequestWithoutChecking() {
    filter
        .filter(MockServerWebExchange.from(MockServerHttpRequest.get(CONTEXT_PATH).build()), chain)
        .block();

    assertThat(forwarded.get()).isNotNull();
    verifyNoInteractions(service);
  }
}
