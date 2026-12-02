package com.tickeasy.booking.worker;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.tickeasy.booking.config.OrderProperties;
import com.zaxxer.hikari.HikariDataSource;
import com.zaxxer.hikari.HikariPoolMXBean;
import javax.sql.DataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** The pool counts as busy when a request waits or most connections are in use. */
class DatabasePoolPressureTest {

  private final HikariDataSource dataSource = mock(HikariDataSource.class);
  private final HikariPoolMXBean bean = mock(HikariPoolMXBean.class);
  private DatabasePoolPressure pressure;

  @BeforeEach
  void setUp() throws Exception {
    when(dataSource.isWrapperFor(HikariDataSource.class)).thenReturn(true);
    when(dataSource.unwrap(HikariDataSource.class)).thenReturn(dataSource);
    when(dataSource.getHikariPoolMXBean()).thenReturn(bean);
    when(dataSource.getMaximumPoolSize()).thenReturn(16);
    pressure = new DatabasePoolPressure(dataSource, new OrderProperties());
  }

  @Test
  @DisplayName("Busy when a request waits for a connection")
  void busyWhenRequestWaits() {
    when(bean.getThreadsAwaitingConnection()).thenReturn(1);
    when(bean.getActiveConnections()).thenReturn(2);

    assertThat(pressure.isBusy()).isTrue();
  }

  @Test
  @DisplayName("Busy from 75% of the pool in use, free below")
  void busyFromThreeQuartersOfThePool() {
    when(bean.getActiveConnections()).thenReturn(12);
    assertThat(pressure.isBusy()).isTrue();

    when(bean.getActiveConnections()).thenReturn(11);
    assertThat(pressure.isBusy()).isFalse();
  }

  @Test
  @DisplayName("Never busy when the pool has not started or is not Hikari")
  void freeWhenPoolUnreadable() throws Exception {
    when(dataSource.getHikariPoolMXBean()).thenReturn(null);
    assertThat(pressure.isBusy()).isFalse();

    DataSource other = mock(DataSource.class);
    when(other.isWrapperFor(HikariDataSource.class)).thenReturn(false);
    assertThat(new DatabasePoolPressure(other, new OrderProperties()).isBusy()).isFalse();
  }
}
