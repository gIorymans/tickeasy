package com.tickeasy.gateway.config;

import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "tickeasy.gateway.rate-limit")
public class RateLimitProperties {

  private boolean enabled = true;

  /** Policy applied to requests that match the paths of no other policy. */
  private String defaultPolicy = "default";

  private Map<String, Policy> policies = new LinkedHashMap<>();

  /**
   * Proxies (CIDR ranges or addresses) allowed to set {@code X-Forwarded-For}, e.g. the pod range
   * of the cluster where Traefik runs, and the CDN in front of it. Empty keys by the connection
   * address.
   */
  private List<String> trustedProxies = new ArrayList<>();

  public List<String> getTrustedProxies() {
    return trustedProxies;
  }

  public void setTrustedProxies(List<String> trustedProxies) {
    this.trustedProxies = trustedProxies;
  }

  public boolean isEnabled() {
    return enabled;
  }

  public void setEnabled(boolean enabled) {
    this.enabled = enabled;
  }

  public String getDefaultPolicy() {
    return defaultPolicy;
  }

  public void setDefaultPolicy(String defaultPolicy) {
    this.defaultPolicy = defaultPolicy;
  }

  public Map<String, Policy> getPolicies() {
    return policies;
  }

  public void setPolicies(Map<String, Policy> policies) {
    this.policies = policies;
  }

  public enum KeyType {
    /** Per authenticated account, falling back to the client IP for anonymous requests. */
    USER,
    /** Per client IP, used where the caller is not yet authenticated (login, registration). */
    IP
  }

  /**
   * Token bucket allowing {@code limit} requests per {@code period}; the bucket refills
   * continuously, so up to {@code limit} requests may arrive as a burst.
   */
  public static class Policy {

    private int limit;
    private Duration period = Duration.ofSeconds(1);
    private KeyType keyType = KeyType.USER;

    /** Path patterns this policy applies to; unused for the default policy. */
    private List<String> paths = new ArrayList<>();

    public List<String> getPaths() {
      return paths;
    }

    public void setPaths(List<String> paths) {
      this.paths = paths;
    }

    public int getLimit() {
      return limit;
    }

    public void setLimit(int limit) {
      this.limit = limit;
    }

    public Duration getPeriod() {
      return period;
    }

    public void setPeriod(Duration period) {
      this.period = period;
    }

    public KeyType getKeyType() {
      return keyType;
    }

    public void setKeyType(KeyType keyType) {
      this.keyType = keyType;
    }
  }
}
