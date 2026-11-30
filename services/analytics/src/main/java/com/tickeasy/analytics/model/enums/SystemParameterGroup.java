package com.tickeasy.analytics.model.enums;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

public enum SystemParameterGroup {
  SETTLEMENT(
      "settlement",
      List.of(
          new Definition("settlementReminderBusinessDays", 0, 30, 3),
          new Definition("payoutDeadlineBusinessDays", 1, 60, 15)));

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
