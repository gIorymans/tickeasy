package com.tickeasy.catalog.service.support;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.storage.ObjectStorageException;
import com.tickeasy.common.storage.ObjectStorageService;
import java.io.IOException;
import java.io.InputStream;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/** Stores banner images in object storage and builds the stable public URL of each upload. */
@Component
@Slf4j
@RequiredArgsConstructor
public class EventBannerStorage {
  private final ObjectProvider<ObjectStorageService> storage;

  @Value("${tickeasy.catalog.asset-base-url}")
  private String assetBaseUrl;

  /**
   * Uploads the banner under a new key, so earlier banners stay readable until lifecycle cleanup.
   *
   * @param format {@code png} or {@code jpeg}, as detected by {@link BannerImageValidator}
   * @return the public URL of the stored object
   * @throws EventException {@code CATALOG_STORAGE_UNAVAILABLE} if storage is not configured
   * @throws ObjectStorageException if the upload fails
   */
  public String store(UUID eventId, MultipartFile file, String format) {
    ObjectStorageService assets = storage.getIfAvailable();
    if (assets == null) {
      throw new EventException(ErrorCode.CATALOG_STORAGE_UNAVAILABLE);
    }
    String key = "events/" + eventId + "/banners/" + UUID.randomUUID() + "." + format;
    try (InputStream input = file.getInputStream()) {
      assets.upload(key, input, file.getSize(), file.getContentType());
    } catch (IOException exception) {
      log.error("Cannot read the uploaded banner of event {}", eventId, exception);
      throw new ObjectStorageException("Cannot read the uploaded banner", exception);
    }
    return assetBaseUrl.replaceAll("/+$", "") + "/" + key;
  }
}
