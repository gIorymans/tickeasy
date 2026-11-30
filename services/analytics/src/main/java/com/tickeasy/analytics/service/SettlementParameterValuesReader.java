package com.tickeasy.analytics.service;

import com.tickeasy.analytics.model.entity.SystemParameter;
import com.tickeasy.analytics.model.enums.SystemParameterGroup;
import com.tickeasy.analytics.repository.SystemParameterRepository;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class SettlementParameterValuesReader {

  public static final String SETTLEMENT_REMINDER_BUSINESS_DAYS = "settlementReminderBusinessDays";
  public static final String PAYOUT_DEADLINE_BUSINESS_DAYS = "payoutDeadlineBusinessDays";

  private final SystemParameterRepository systemParameterRepository;

  public Map<String, Integer> read() {
    return merge(loadRows());
  }

  public int readInt(String key) {
    if (SystemParameterGroup.SETTLEMENT.definition(key) == null) {
      throw new IllegalStateException(
          "System parameter " + key + " is not defined in group settlement");
    }
    return Objects.requireNonNull(read().get(key));
  }

  private Map<String, Integer> merge(Map<String, SystemParameter> rows) {
    Map<String, Integer> merged = new LinkedHashMap<>();
    for (SystemParameterGroup.Definition definition :
        SystemParameterGroup.SETTLEMENT.getDefinitions()) {
      SystemParameter row = rows.get(definition.key());
      Integer storedValue = row == null ? null : row.getValue();
      merged.put(
          definition.key(),
          definition.allows(storedValue) ? storedValue : definition.defaultValue());
    }
    return merged;
  }

  private Map<String, SystemParameter> loadRows() {
    Map<String, SystemParameter> rows = new LinkedHashMap<>();
    systemParameterRepository
        .findByParameterGroup(SystemParameterGroup.SETTLEMENT.getCode())
        .forEach(row -> rows.put(row.getParameterKey(), row));
    return rows;
  }
}
