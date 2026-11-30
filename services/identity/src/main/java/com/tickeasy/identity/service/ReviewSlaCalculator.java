package com.tickeasy.identity.service;

import com.tickeasy.common.util.BusinessDays;
import com.tickeasy.identity.model.enums.SystemParameterGroup;
import java.time.Instant;
import org.springframework.stereotype.Component;

@Component
public class ReviewSlaCalculator {

  private static final String SLA_BUSINESS_DAYS = "organizerApplicationSlaBusinessDays";

  private final SystemParameterValuesReader valuesReader;

  public ReviewSlaCalculator(SystemParameterValuesReader valuesReader) {
    this.valuesReader = valuesReader;
  }

  public int slaBusinessDays() {
    return valuesReader.readInt(SystemParameterGroup.REVIEW, SLA_BUSINESS_DAYS);
  }

  public Instant dueAt(Instant submittedAt) {
    return BusinessDays.plus(submittedAt, slaBusinessDays());
  }

  public Instant overdueBefore(Instant now) {
    return overdueBefore(now, slaBusinessDays());
  }

  public Instant overdueBefore(Instant now, int businessDays) {
    return BusinessDays.minus(now, businessDays);
  }
}
