package com.tickeasy.identity.service;

import com.tickeasy.identity.model.entity.SystemParameter;
import com.tickeasy.identity.model.enums.SystemParameterGroup;
import com.tickeasy.identity.repository.SystemParameterRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

@Component
public class SystemParameterValuesReader {

  private static final long CACHE_TTL_SECONDS = 60;

  private final SystemParameterRepository systemParameterRepository;
  private final Clock clock;
  private final Map<SystemParameterGroup, CachedValues> cache = new ConcurrentHashMap<>();

  @Autowired
  public SystemParameterValuesReader(SystemParameterRepository systemParameterRepository) {
    this(systemParameterRepository, Clock.systemUTC());
  }

  SystemParameterValuesReader(SystemParameterRepository systemParameterRepository, Clock clock) {
    this.systemParameterRepository = systemParameterRepository;
    this.clock = clock;
  }

  public Map<String, Integer> read(SystemParameterGroup group) {
    Instant now = clock.instant();
    CachedValues cached = cache.get(group);
    if (cached != null && cached.expiresAt().isAfter(now)) {
      return cached.values();
    }
    Map<String, Integer> values = Collections.unmodifiableMap(merge(group, loadRows(group)));
    cache.put(group, new CachedValues(values, now.plusSeconds(CACHE_TTL_SECONDS)));
    return values;
  }

  public int readInt(SystemParameterGroup group, String key) {
    if (group.definition(key) == null) {
      throw new IllegalStateException(
          "System parameter " + key + " is not defined in group " + group.getCode());
    }
    Integer value = read(group).get(key);
    return Objects.requireNonNull(value);
  }

  public void invalidate(SystemParameterGroup group) {
    cache.remove(group);
  }

  public static Map<String, Integer> merge(
      SystemParameterGroup group, Map<String, SystemParameter> rows) {
    Map<String, Integer> merged = new LinkedHashMap<>();
    for (SystemParameterGroup.Definition definition : group.getDefinitions()) {
      SystemParameter row = rows.get(definition.key());
      merged.put(definition.key(), row != null ? row.getValue() : definition.defaultValue());
    }
    return merged;
  }

  private Map<String, SystemParameter> loadRows(SystemParameterGroup group) {
    Map<String, SystemParameter> rows = new LinkedHashMap<>();
    systemParameterRepository
        .findByParameterGroup(group.getCode())
        .forEach(row -> rows.put(row.getParameterKey(), row));
    return rows;
  }

  private record CachedValues(Map<String, Integer> values, Instant expiresAt) {}
}
