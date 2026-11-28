package com.tickeasy.booking.config;

import java.time.Duration;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Component
@ConfigurationProperties("tickeasy.booking.refund")
@Getter
@Setter
public class RefundProperties {
  private Duration workerDelay = Duration.ofSeconds(5);
  private int workerBatchSize = 20;
  private int preparePageSize = 100;
  private String defaultFeeConfigVersion = "finance-v1";
}
