package com.tickeasy.booking.worker;

import com.tickeasy.booking.config.OrderProperties;
import com.zaxxer.hikari.HikariDataSource;
import com.zaxxer.hikari.HikariPoolMXBean;
import java.sql.SQLException;
import javax.sql.DataSource;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/**
 * Tells background work whether the database connection pool of this instance is under request
 * load, so the work can yield instead of competing with buyers for connections.
 */
@Slf4j
@Component
public class DatabasePoolPressure {

  private final HikariDataSource pool;
  private final OrderProperties properties;

  public DatabasePoolPressure(DataSource dataSource, OrderProperties properties) {
    this.pool = unwrap(dataSource);
    this.properties = properties;
  }

  /**
   * @return true when a request is waiting for a connection, or when at least {@code
   *     expiry-pool-busy-ratio} of the pool is in use. False when the pool cannot be read.
   */
  public boolean isBusy() {
    HikariPoolMXBean bean = pool == null ? null : pool.getHikariPoolMXBean();
    if (bean == null) {
      return false;
    }
    if (bean.getThreadsAwaitingConnection() > 0) {
      return true;
    }
    int maximum = pool.getMaximumPoolSize();
    return maximum > 0
        && bean.getActiveConnections() >= Math.ceil(maximum * properties.getExpiryPoolBusyRatio());
  }

  private static HikariDataSource unwrap(DataSource dataSource) {
    try {
      if (dataSource.isWrapperFor(HikariDataSource.class)) {
        return dataSource.unwrap(HikariDataSource.class);
      }
    } catch (SQLException ex) {
      log.warn("Could not read the connection pool; background work will not yield to it", ex);
    }
    return null;
  }
}
