package com.tickeasy.common.storage.health;

import com.tickeasy.common.storage.config.MinioStorageProperties;
import io.minio.BucketExistsArgs;
import io.minio.MinioClient;
import org.springframework.boot.actuate.health.Health;
import org.springframework.boot.actuate.health.HealthIndicator;

public class MinioHealthIndicator implements HealthIndicator {

  private final MinioClient minioClient;
  private final MinioStorageProperties properties;

  public MinioHealthIndicator(MinioClient minioClient, MinioStorageProperties properties) {
    this.minioClient = minioClient;
    this.properties = properties;
  }

  @Override
  public Health health() {
    try {
      boolean bucketExists =
          minioClient.bucketExists(
              BucketExistsArgs.builder().bucket(properties.getBucket()).build());
      if (!bucketExists) {
        return Health.down()
            .withDetail("endpoint", properties.getEndpoint())
            .withDetail("bucket", properties.getBucket())
            .withDetail("reason", "Configured bucket does not exist")
            .build();
      }
      return Health.up()
          .withDetail("endpoint", properties.getEndpoint())
          .withDetail("bucket", properties.getBucket())
          .build();
    } catch (Exception exception) {
      return Health.down(exception)
          .withDetail("endpoint", properties.getEndpoint())
          .withDetail("bucket", properties.getBucket())
          .build();
    }
  }
}
