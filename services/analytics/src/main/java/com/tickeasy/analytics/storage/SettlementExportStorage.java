package com.tickeasy.analytics.storage;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.storage.ObjectStorageService;
import java.io.ByteArrayInputStream;
import java.time.Duration;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Slf4j
@Component
public class SettlementExportStorage {

  private static final String CSV_CONTENT_TYPE = "text/csv; charset=utf-8";

  private final ObjectProvider<ObjectStorageService> storageProvider;
  private final Duration presignedUrlExpiry;

  public SettlementExportStorage(
      ObjectProvider<ObjectStorageService> storageProvider,
      @Value("${tickeasy.storage.minio.presigned-url-expiry:15m}") Duration presignedUrlExpiry) {
    this.storageProvider = storageProvider;
    this.presignedUrlExpiry = presignedUrlExpiry;
  }

  public UploadResult uploadCsv(UUID exportId, byte[] csvBytes) {
    ObjectStorageService storage = storageProvider.getIfAvailable();
    if (storage == null) {
      log.error("MinIO ObjectStorageService unavailable for settlement export {}", exportId);
      throw new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_EXPORT_UNAVAILABLE);
    }
    String fileKey = "settlement-exports/" + exportId + ".csv";
    try (ByteArrayInputStream inputStream = new ByteArrayInputStream(csvBytes)) {
      storage.upload(fileKey, inputStream, csvBytes.length, CSV_CONTENT_TYPE);
      String downloadUrl = storage.createPresignedDownloadUrl(fileKey, presignedUrlExpiry);
      return new UploadResult(fileKey, downloadUrl);
    } catch (RuntimeException ex) {
      log.error("Failed to upload settlement export {} to storage", exportId, ex);
      throw new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_EXPORT_UNAVAILABLE);
    } catch (Exception ex) {
      log.error("Failed to stream settlement export {} to storage", exportId, ex);
      throw new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_EXPORT_UNAVAILABLE);
    }
  }

  public record UploadResult(String fileKey, String downloadUrl) {}
}
