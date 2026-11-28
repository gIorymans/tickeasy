package com.tickeasy.analytics.storage;

import com.tickeasy.common.storage.ObjectStorageService;
import java.time.Duration;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Slf4j
@Component
public class DebtProofUrlResolver {

  private final ObjectProvider<ObjectStorageService> storageProvider;
  private final Duration presignedUrlExpiry;

  public DebtProofUrlResolver(
      ObjectProvider<ObjectStorageService> storageProvider,
      @Value("${tickeasy.storage.minio.presigned-url-expiry:15m}") Duration presignedUrlExpiry) {
    this.storageProvider = storageProvider;
    this.presignedUrlExpiry = presignedUrlExpiry;
  }

  public String createDownloadUrl(String proofFileKey) {
    if (proofFileKey == null || proofFileKey.isBlank()) {
      return null;
    }
    ObjectStorageService storage = storageProvider.getIfAvailable();
    if (storage == null) {
      return null;
    }
    try {
      return storage.createPresignedDownloadUrl(proofFileKey, presignedUrlExpiry);
    } catch (RuntimeException ex) {
      log.warn("Failed to create presigned URL for debt payment proof {}", proofFileKey, ex);
      return null;
    }
  }
}
