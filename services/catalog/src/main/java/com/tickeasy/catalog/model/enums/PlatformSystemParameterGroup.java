package com.tickeasy.catalog.model.enums;

import com.tickeasy.catalog.model.entity.PlatformConfig;
import java.time.Instant;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.BiConsumer;
import java.util.function.Function;

public enum PlatformSystemParameterGroup {
  FINANCE(
      "finance",
      "FINANCE_DEFAULTS",
      true,
      List.of(
          new Definition(
              Keys.REFUND_CEILING,
              0,
              10_000,
              8_000,
              PlatformConfig::getBuyerCancellationMaxRefundRateBp,
              PlatformConfig::setBuyerCancellationMaxRefundRateBp))) {
    @Override
    public void applyDerivedChanges(
        PlatformConfig config, Map<String, Integer> changed, Instant occurredAt) {
      if (changed.containsKey(Keys.REFUND_CEILING)) {
        config.setRefundPolicyConfigVersion(occurredAt.toString());
      }
    }
  },
  OPERATIONS(
      "operations",
      "SYSTEM_PARAMETERS",
      false,
      List.of(
          new Definition(
              "reservationTtlSeconds",
              60,
              3_600,
              900,
              PlatformConfig::getReservationTtlSeconds,
              PlatformConfig::setReservationTtlSeconds),
          new Definition(
              Keys.HOLD_TICKET_LIMIT,
              1,
              50,
              10,
              PlatformConfig::getMaxTicketsPerOrderDefault,
              PlatformConfig::setMaxTicketsPerOrderDefault),
          new Definition(
              "waitingRoomThreshold",
              100,
              1_000_000,
              5_000,
              PlatformConfig::getWaitingRoomThreshold,
              PlatformConfig::setWaitingRoomThreshold),
          new Definition(
              "checkinWindowBeforeMinutes",
              15,
              1_440,
              120,
              PlatformConfig::getCheckinWindowBeforeMinutes,
              PlatformConfig::setCheckinWindowBeforeMinutes),
          new Definition(
              "checkinWindowAfterMinutes",
              0,
              1_440,
              60,
              PlatformConfig::getCheckinWindowAfterMinutes,
              PlatformConfig::setCheckinWindowAfterMinutes),
          new Definition(
              "eventReviewSlaBusinessDays",
              1,
              10,
              2,
              PlatformConfig::getEventReviewSlaBusinessDays,
              PlatformConfig::setEventReviewSlaBusinessDays),
          new Definition(
              Keys.ACCOUNT_TICKET_LIMIT,
              1,
              100_000,
              1_000,
              PlatformConfig::getMaxTicketsPerAccountLimit,
              PlatformConfig::setMaxTicketsPerAccountLimit)));

  private final String code;
  private final String configKey;
  private final boolean requiresExistingConfig;
  private final Map<String, Definition> definitions;

  PlatformSystemParameterGroup(
      String code, String configKey, boolean requiresExistingConfig, List<Definition> definitions) {
    this.code = code;
    this.configKey = configKey;
    this.requiresExistingConfig = requiresExistingConfig;
    Map<String, Definition> byKey = new LinkedHashMap<>();
    definitions.forEach(definition -> byKey.put(definition.key(), definition));
    this.definitions = Collections.unmodifiableMap(byKey);
  }

  public String getCode() {
    return code;
  }

  public String getConfigKey() {
    return configKey;
  }

  public boolean requiresExistingConfig() {
    return requiresExistingConfig;
  }

  public List<Definition> getDefinitions() {
    return List.copyOf(definitions.values());
  }

  /** Highest per-account ticket limit an event may set, also the limit of events that set none. */
  public static Definition accountTicketLimit() {
    return OPERATIONS.definition(Keys.ACCOUNT_TICKET_LIMIT);
  }

  /** Most tickets one booking hold may take. */
  public static Definition holdTicketLimit() {
    return OPERATIONS.definition(Keys.HOLD_TICKET_LIMIT);
  }

  public Definition definition(String key) {
    return definitions.get(key);
  }

  public void applyDerivedChanges(
      PlatformConfig config, Map<String, Integer> changed, Instant occurredAt) {}

  public static Optional<PlatformSystemParameterGroup> fromCode(String code) {
    for (PlatformSystemParameterGroup group : values()) {
      if (group.code.equals(code)) {
        return Optional.of(group);
      }
    }
    return Optional.empty();
  }

  public record Definition(
      String key,
      int min,
      int max,
      int defaultValue,
      Function<PlatformConfig, Integer> getter,
      BiConsumer<PlatformConfig, Integer> setter) {

    public boolean allows(Integer value) {
      return value != null && value >= min && value <= max;
    }

    public Integer readFrom(PlatformConfig config) {
      return config != null ? getter.apply(config) : null;
    }

    public void writeTo(PlatformConfig config, Integer value) {
      setter.accept(config, value);
    }
  }

  private static final class Keys {
    static final String REFUND_CEILING = "buyerCancellationMaxRefundRateBp";
    static final String HOLD_TICKET_LIMIT = "maxTicketsPerOrderDefault";
    static final String ACCOUNT_TICKET_LIMIT = "maxTicketsPerAccountLimit";
  }
}
