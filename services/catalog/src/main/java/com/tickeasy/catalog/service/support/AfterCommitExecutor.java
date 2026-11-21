package com.tickeasy.catalog.service.support;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Component
@Slf4j
public class AfterCommitExecutor {

  public void executeAfterCommit(Runnable task) {
    if (task == null) {
      return;
    }
    if (TransactionSynchronizationManager.isSynchronizationActive()) {
      TransactionSynchronizationManager.registerSynchronization(
          new TransactionSynchronization() {
            @Override
            public void afterCommit() {
              try {
                task.run();
              } catch (Exception exception) {
                log.error("Error executing task after transaction commit", exception);
              }
            }
          });
    } else {
      task.run();
    }
  }
}
