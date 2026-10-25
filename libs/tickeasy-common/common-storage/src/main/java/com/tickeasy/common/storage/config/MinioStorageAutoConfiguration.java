package com.tickeasy.common.storage.config;

import com.tickeasy.common.storage.MinioObjectStorageService;
import com.tickeasy.common.storage.ObjectStorageService;
import com.tickeasy.common.storage.health.MinioHealthIndicator;
import io.minio.MinioClient;
import org.springframework.boot.actuate.health.HealthIndicator;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnClass;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;

@AutoConfiguration
@ConditionalOnClass(MinioClient.class)
@ConditionalOnProperty(prefix = "tickeasy.storage.minio", name = "enabled", havingValue = "true")
@EnableConfigurationProperties(MinioStorageProperties.class)
public class MinioStorageAutoConfiguration {

  @Bean
  @ConditionalOnMissingBean
  public MinioClient minioClient(MinioStorageProperties properties) {
    requireText(properties.getEndpoint(), "tickeasy.storage.minio.endpoint");
    requireText(properties.getAccessKey(), "tickeasy.storage.minio.access-key");
    requireText(properties.getSecretKey(), "tickeasy.storage.minio.secret-key");
    requireText(properties.getBucket(), "tickeasy.storage.minio.bucket");

    return MinioClient.builder()
        .endpoint(properties.getEndpoint())
        .credentials(properties.getAccessKey(), properties.getSecretKey())
        .build();
  }

  @Bean
  @ConditionalOnMissingBean(ObjectStorageService.class)
  public ObjectStorageService objectStorageService(
      MinioClient minioClient, MinioStorageProperties properties) {
    return new MinioObjectStorageService(minioClient, properties);
  }

  @Bean(name = "minioHealthIndicator")
  @ConditionalOnClass(HealthIndicator.class)
  @ConditionalOnMissingBean(name = "minioHealthIndicator")
  @ConditionalOnProperty(
      prefix = "management.health.minio",
      name = "enabled",
      matchIfMissing = true)
  public HealthIndicator minioHealthIndicator(
      MinioClient minioClient, MinioStorageProperties properties) {
    return new MinioHealthIndicator(minioClient, properties);
  }

  private static void requireText(String value, String propertyName) {
    if (value == null || value.isBlank()) {
      throw new IllegalStateException(propertyName + " must be configured when MinIO is enabled");
    }
  }
}
