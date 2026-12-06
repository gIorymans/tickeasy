package com.tickeasy.catalog.config;

import java.util.concurrent.Executor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

@Configuration
@EnableScheduling
@EnableAsync
@Slf4j
public class CatalogSchedulingConfig {

  @Bean("catalogSearchSyncExecutor")
  public Executor catalogSearchSyncExecutor() {
    ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
    executor.setCorePoolSize(2);
    executor.setMaxPoolSize(4);
    executor.setQueueCapacity(500);
    executor.setThreadNamePrefix("catalog-es-sync-");
    executor.setRejectedExecutionHandler(
        (runnable, pool) ->
            log.warn(
                "Catalog ES sync queue full; dropping immediate sync task for reconciliation"));
    executor.initialize();
    return executor;
  }
}
