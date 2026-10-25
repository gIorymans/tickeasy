package com.tickeasy.common.storage.config;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "tickeasy.storage.minio")
public class MinioStorageProperties {

  private boolean enabled;
  private String endpoint = "http://localhost:9000";
  private String accessKey;
  private String secretKey;
  private String bucket;
  private Duration presignedUrlExpiry = Duration.ofMinutes(15);

  public boolean isEnabled() {
    return enabled;
  }

  public void setEnabled(boolean enabled) {
    this.enabled = enabled;
  }

  public String getEndpoint() {
    return endpoint;
  }

  public void setEndpoint(String endpoint) {
    this.endpoint = endpoint;
  }

  public String getAccessKey() {
    return accessKey;
  }

  public void setAccessKey(String accessKey) {
    this.accessKey = accessKey;
  }

  public String getSecretKey() {
    return secretKey;
  }

  public void setSecretKey(String secretKey) {
    this.secretKey = secretKey;
  }

  public String getBucket() {
    return bucket;
  }

  public void setBucket(String bucket) {
    this.bucket = bucket;
  }

  public Duration getPresignedUrlExpiry() {
    return presignedUrlExpiry;
  }

  public void setPresignedUrlExpiry(Duration presignedUrlExpiry) {
    this.presignedUrlExpiry = presignedUrlExpiry;
  }
}
