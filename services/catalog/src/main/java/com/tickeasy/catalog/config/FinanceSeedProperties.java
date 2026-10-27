package com.tickeasy.catalog.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Component
@ConfigurationProperties("tickeasy.catalog.finance-seed")
@Getter
@Setter
public class FinanceSeedProperties {
  private int defaultFeeRateBp = 500;
  private Integer gatewayPaymentFeeRateBp;
  private Integer gatewayRefundFeeRateBp;
  private String updatedBy;
}
