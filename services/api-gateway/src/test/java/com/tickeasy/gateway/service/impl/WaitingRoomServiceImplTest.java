package com.tickeasy.gateway.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.gateway.config.WaitingRoomProperties;
import com.tickeasy.gateway.repository.WaitingRoomRedisRepository;
import io.lettuce.core.RedisCommandTimeoutException;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.Test;
import reactor.core.publisher.Mono;

class WaitingRoomServiceImplTest {

  private static final String ACCOUNT = "account-1";
  private static final String SESSION = "session-1";

  private final WaitingRoomRedisRepository repository = mock(WaitingRoomRedisRepository.class);
  private final WaitingRoomServiceImpl service =
      new WaitingRoomServiceImpl(
          repository,
          mock(WaitingRoomSessionMonitor.class),
          new WaitingRoomProperties(),
          new WaitingRoomMetrics(new SimpleMeterRegistry()));

  @Test
  void refusesAdmissionWhenRedisTimesOut() {
    when(repository.hasAdmission(SESSION, ACCOUNT, null))
        .thenReturn(Mono.error(new RedisCommandTimeoutException("timeout")));

    assertThatThrownBy(() -> service.hasAdmission(ACCOUNT, SESSION, null).block())
        .isInstanceOfSatisfying(
            BusinessException.class,
            e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.WAITING_ROOM_UNAVAILABLE));
  }

  @Test
  void leavesMalformedSessionIdToTheOwningService() {
    assertThat(service.hasAdmission(ACCOUNT, "not a session id", null).block()).isTrue();
  }

  @Test
  void consumingAPassNeverFailsTheCompletedHold() {
    when(repository.consumePass(SESSION, ACCOUNT, "pass-1"))
        .thenReturn(Mono.error(new RedisCommandTimeoutException("timeout")));

    service.consumePass(ACCOUNT, SESSION, "pass-1").block();
  }
}
