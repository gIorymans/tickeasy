package com.tickeasy.identity.model.enums;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

public enum SystemParameterGroup {
  REVIEW(
      "review",
      List.of(
          new Definition("organizerApplicationSlaBusinessDays", 1, 10, 2),
          new Definition("supplementDeadlineDays", 1, 60, 14),
          new Definition("supplementReminderDays", 0, 30, 3),
          new Definition("invitationExpiryDays", 1, 30, 7))) {

    @Override
    public void validateCombination(Map<String, Integer> values) {
      Integer reminder = values.get("supplementReminderDays");
      Integer deadline = values.get("supplementDeadlineDays");
      if (reminder != null && deadline != null && reminder >= deadline) {
        throw new BusinessException(ErrorCode.SYSTEM_PARAMETER_VALUE_OUT_OF_RANGE);
      }
    }
  };

  private final String code;
  private final Map<String, Definition> definitions;

  SystemParameterGroup(String code, List<Definition> definitions) {
    this.code = code;
    Map<String, Definition> byKey = new LinkedHashMap<>();
    definitions.forEach(definition -> byKey.put(definition.key(), definition));
    this.definitions = Collections.unmodifiableMap(byKey);
  }

  public String getCode() {
    return code;
  }

  public List<Definition> getDefinitions() {
    return List.copyOf(definitions.values());
  }

  public Definition definition(String key) {
    return definitions.get(key);
  }

  public void validateCombination(Map<String, Integer> values) {}

  public static Optional<SystemParameterGroup> fromCode(String code) {
    for (SystemParameterGroup group : values()) {
      if (group.code.equals(code)) {
        return Optional.of(group);
      }
    }
    return Optional.empty();
  }

  public record Definition(String key, int min, int max, int defaultValue) {

    public boolean allows(Integer value) {
      return value != null && value >= min && value <= max;
    }
  }
}
