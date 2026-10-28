package com.tickeasy.gateway.config;

import java.util.ArrayList;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "tickeasy.gateway.auth")
public class GatewayAuthProperties {

  /** Endpoints reachable without a JWT. */
  private List<PublicEndpoint> publicEndpoints = new ArrayList<>();

  public List<PublicEndpoint> getPublicEndpoints() {
    return publicEndpoints;
  }

  public void setPublicEndpoints(List<PublicEndpoint> publicEndpoints) {
    this.publicEndpoints = publicEndpoints;
  }

  public static class PublicEndpoint {

    /** HTTP method; empty matches every method. */
    private String method;

    /** Spring path pattern, e.g. {@code /api/v1/events/**}. */
    private String path;

    public String getMethod() {
      return method;
    }

    public void setMethod(String method) {
      this.method = method;
    }

    public String getPath() {
      return path;
    }

    public void setPath(String path) {
      this.path = path;
    }
  }
}
