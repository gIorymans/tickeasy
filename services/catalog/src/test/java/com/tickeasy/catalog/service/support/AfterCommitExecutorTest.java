package com.tickeasy.catalog.service.support;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class AfterCommitExecutorTest {

  private final AfterCommitExecutor executor = new AfterCommitExecutor();

  @Test
  @DisplayName("executeAfterCommitRunsImmediatelyWhenNoTransactionActive")
  void executeAfterCommitRunsImmediatelyWhenNoTransactionActive() {
    AtomicBoolean executed = new AtomicBoolean(false);

    executor.executeAfterCommit(() -> executed.set(true));

    assertThat(executed.get()).isTrue();
  }

  @Test
  @DisplayName("executeAfterCommitHandlesNullTaskGracefully")
  void executeAfterCommitHandlesNullTaskGracefully() {
    executor.executeAfterCommit(null);
  }
}
