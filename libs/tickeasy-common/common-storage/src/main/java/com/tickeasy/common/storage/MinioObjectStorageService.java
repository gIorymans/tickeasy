package com.tickeasy.common.storage;

import com.tickeasy.common.storage.config.MinioStorageProperties;
import io.minio.GetObjectArgs;
import io.minio.GetPresignedObjectUrlArgs;
import io.minio.Http.Method;
import io.minio.MinioClient;
import io.minio.PutObjectArgs;
import io.minio.RemoveObjectArgs;
import io.minio.StatObjectArgs;
import io.minio.errors.ErrorResponseException;
import java.io.InputStream;
import java.time.Duration;
import java.util.Set;

public class MinioObjectStorageService implements ObjectStorageService {

  private static final Duration MAX_PRESIGNED_URL_EXPIRY = Duration.ofDays(7);
  private static final Set<String> OBJECT_NOT_FOUND_CODES =
      Set.of("NoSuchKey", "NoSuchObject", "XMinioInvalidObjectName");

  private final MinioClient minioClient;
  private final MinioStorageProperties properties;

  public MinioObjectStorageService(MinioClient minioClient, MinioStorageProperties properties) {
    this.minioClient = minioClient;
    this.properties = properties;
  }

  @Override
  public void upload(String objectKey, InputStream inputStream, long size, String contentType) {
    validateObjectKey(objectKey);
    if (inputStream == null) {
      throw new IllegalArgumentException("inputStream must not be null");
    }
    if (size < 0) {
      throw new IllegalArgumentException("size must not be negative");
    }

    try {
      PutObjectArgs.Builder builder =
          PutObjectArgs.builder().bucket(properties.getBucket()).object(objectKey).stream(
              inputStream, size, -1L);
      if (contentType != null && !contentType.isBlank()) {
        builder.contentType(contentType);
      }
      minioClient.putObject(builder.build());
    } catch (Exception exception) {
      throw operationFailure("upload", objectKey, exception);
    }
  }

  @Override
  public InputStream download(String objectKey) {
    validateObjectKey(objectKey);
    try {
      return minioClient.getObject(
          GetObjectArgs.builder().bucket(properties.getBucket()).object(objectKey).build());
    } catch (Exception exception) {
      throw operationFailure("download", objectKey, exception);
    }
  }

  @Override
  public void delete(String objectKey) {
    validateObjectKey(objectKey);
    try {
      minioClient.removeObject(
          RemoveObjectArgs.builder().bucket(properties.getBucket()).object(objectKey).build());
    } catch (Exception exception) {
      throw operationFailure("delete", objectKey, exception);
    }
  }

  @Override
  public boolean exists(String objectKey) {
    validateObjectKey(objectKey);
    try {
      minioClient.statObject(
          StatObjectArgs.builder().bucket(properties.getBucket()).object(objectKey).build());
      return true;
    } catch (ErrorResponseException exception) {
      if (OBJECT_NOT_FOUND_CODES.contains(exception.errorResponse().code())) {
        return false;
      }
      throw operationFailure("check", objectKey, exception);
    } catch (Exception exception) {
      throw operationFailure("check", objectKey, exception);
    }
  }

  @Override
  public String createPresignedDownloadUrl(String objectKey, Duration expiry) {
    return createPresignedUrl(objectKey, expiry, Method.GET);
  }

  @Override
  public String createPresignedUploadUrl(String objectKey, Duration expiry) {
    return createPresignedUrl(objectKey, expiry, Method.PUT);
  }

  private String createPresignedUrl(String objectKey, Duration expiry, Method method) {
    validateObjectKey(objectKey);
    Duration effectiveExpiry = expiry == null ? properties.getPresignedUrlExpiry() : expiry;
    if (effectiveExpiry == null
        || effectiveExpiry.isZero()
        || effectiveExpiry.isNegative()
        || effectiveExpiry.compareTo(MAX_PRESIGNED_URL_EXPIRY) > 0) {
      throw new IllegalArgumentException("expiry must be between 1 second and 7 days");
    }

    try {
      return minioClient.getPresignedObjectUrl(
          GetPresignedObjectUrlArgs.builder()
              .method(method)
              .bucket(properties.getBucket())
              .object(objectKey)
              .expiry(Math.toIntExact(effectiveExpiry.toSeconds()))
              .build());
    } catch (Exception exception) {
      throw operationFailure("create presigned URL for", objectKey, exception);
    }
  }

  private static void validateObjectKey(String objectKey) {
    if (objectKey == null || objectKey.isBlank()) {
      throw new IllegalArgumentException("objectKey must not be blank");
    }
  }

  private ObjectStorageException operationFailure(
      String operation, String objectKey, Exception cause) {
    return new ObjectStorageException(
        "Failed to " + operation + " object '" + objectKey + "'", cause);
  }
}
