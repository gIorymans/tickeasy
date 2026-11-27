package com.tickeasy.ticketing.config;

import java.util.Map;
import java.util.concurrent.Executor;
import org.slf4j.MDC;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.task.TaskDecorator;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

@Configuration
@EnableAsync
public class AsyncConfig {

  @Bean(name = "attendeeExportExecutor")
  public Executor attendeeExportExecutor() {
    ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
    executor.setCorePoolSize(2);
    executor.setMaxPoolSize(4);
    executor.setQueueCapacity(50);
    executor.setThreadNamePrefix("attendee-export-");
    executor.setWaitForTasksToCompleteOnShutdown(true);
    executor.setAwaitTerminationSeconds(30);
    executor.setTaskDecorator(new MdcTaskDecorator());
    executor.initialize();
    return executor;
  }

  private static final class MdcTaskDecorator implements TaskDecorator {
    @Override
    public Runnable decorate(Runnable runnable) {
      Map<String, String> callerContext = MDC.getCopyOfContextMap();
      return () -> {
        Map<String, String> previousContext = MDC.getCopyOfContextMap();
        if (callerContext != null) {
          MDC.setContextMap(callerContext);
        } else {
          MDC.clear();
        }
        try {
          runnable.run();
        } finally {
          if (previousContext != null) {
            MDC.setContextMap(previousContext);
          } else {
            MDC.clear();
          }
        }
      };
    }
  }
}
