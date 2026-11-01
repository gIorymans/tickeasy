package com.tickeasy.identity.storage;

import com.tickeasy.common.storage.ObjectStorageService;
import java.io.InputStream;
import java.time.Duration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/** In-memory-free storage fallback used when the MinIO integration is disabled. */
@Component
@ConditionalOnMissingBean(ObjectStorageService.class)
@ConditionalOnProperty(
    prefix = "tickeasy.storage.minio",
    name = "enabled",
    havingValue = "false",
    matchIfMissing = true)
public class NoOpObjectStorageService implements ObjectStorageService {

  @Override
  public void upload(String objectKey, InputStream inputStream, long size, String contentType) {}

  @Override
  public InputStream download(String objectKey) {
    return InputStream.nullInputStream();
  }

  @Override
  public void delete(String objectKey) {}

  @Override
  public boolean exists(String objectKey) {
    return false;
  }

  @Override
  public String createPresignedDownloadUrl(String objectKey, Duration expiry) {
    return "noop://download/" + objectKey;
  }

  @Override
  public String createPresignedUploadUrl(String objectKey, Duration expiry) {
    return "noop://upload/" + objectKey;
  }
}
