package com.tickeasy.identity.storage;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.storage.ObjectStorageException;
import com.tickeasy.common.storage.ObjectStorageService;
import java.io.IOException;
import java.io.InputStream;
import java.time.Duration;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/** Validates and stores private account avatar objects. */
@Slf4j
@Component
public class AvatarStorage {

  private static final long MAX_FILE_SIZE = 5L * 1024 * 1024;
  private static final Set<String> JPEG_EXTENSIONS = Set.of(".jpg", ".jpeg");

  private final ObjectStorageService objectStorageService;
  private final Duration presignedUrlExpiry;

  public AvatarStorage(
      ObjectStorageService objectStorageService,
      @Value("${tickeasy.storage.minio.presigned-url-expiry:15m}") Duration presignedUrlExpiry) {
    this.objectStorageService = objectStorageService;
    this.presignedUrlExpiry = presignedUrlExpiry;
  }

  /** Validates the supplied image and uploads it under a server-generated key. */
  public String upload(UUID accountId, MultipartFile file) {
    ValidatedAvatar avatar = validate(file);
    String objectKey =
        "avatars/" + accountId + "/" + UUID.randomUUID() + avatar.canonicalExtension();
    try (InputStream inputStream = file.getInputStream()) {
      objectStorageService.upload(
          objectKey, inputStream, file.getSize(), avatar.detectedContentType());
      return objectKey;
    } catch (IOException exception) {
      throw new ObjectStorageException("Failed to read avatar upload", exception);
    }
  }

  /** Deletes an avatar and propagates storage failures to the caller. */
  public void delete(String objectKey) {
    objectStorageService.delete(objectKey);
  }

  /** Deletes a superseded avatar without failing the successful replacement request. */
  public void deleteQuietly(String objectKey) {
    try {
      objectStorageService.delete(objectKey);
    } catch (RuntimeException exception) {
      log.warn("Failed to delete superseded avatar object: {}", objectKey, exception);
    }
  }

  /** Creates a short-lived download URL for an avatar key, or null when no avatar exists. */
  public String createDownloadUrl(String objectKey) {
    if (objectKey == null) {
      return null;
    }
    return objectStorageService.createPresignedDownloadUrl(objectKey, presignedUrlExpiry);
  }

  private ValidatedAvatar validate(MultipartFile file) {
    if (file == null || file.isEmpty() || file.getSize() > MAX_FILE_SIZE) {
      throw new BusinessException(ErrorCode.VALIDATION_ERROR);
    }

    String extension = extensionOf(file.getOriginalFilename());
    byte[] signature;
    try (InputStream inputStream = file.getInputStream()) {
      signature = inputStream.readNBytes(12);
    } catch (IOException exception) {
      throw new ObjectStorageException("Failed to inspect avatar upload", exception);
    }

    ValidatedAvatar avatar = detect(signature);
    String declaredContentType = file.getContentType();
    if (!avatar.detectedContentType().equalsIgnoreCase(declaredContentType)
        || !avatar.acceptedExtensions().contains(extension)) {
      throw new BusinessException(ErrorCode.VALIDATION_ERROR);
    }
    return avatar;
  }

  private ValidatedAvatar detect(byte[] signature) {
    if (isPng(signature)) {
      return new ValidatedAvatar("image/png", ".png", Set.of(".png"));
    }
    if (isJpeg(signature)) {
      return new ValidatedAvatar("image/jpeg", ".jpg", JPEG_EXTENSIONS);
    }
    if (isWebp(signature)) {
      return new ValidatedAvatar("image/webp", ".webp", Set.of(".webp"));
    }
    throw new BusinessException(ErrorCode.VALIDATION_ERROR);
  }

  private boolean isPng(byte[] bytes) {
    byte[] png = {(byte) 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a};
    return startsWith(bytes, png);
  }

  private boolean isJpeg(byte[] bytes) {
    return bytes.length >= 3
        && bytes[0] == (byte) 0xff
        && bytes[1] == (byte) 0xd8
        && bytes[2] == (byte) 0xff;
  }

  private boolean isWebp(byte[] bytes) {
    return bytes.length >= 12
        && bytes[0] == 'R'
        && bytes[1] == 'I'
        && bytes[2] == 'F'
        && bytes[3] == 'F'
        && bytes[8] == 'W'
        && bytes[9] == 'E'
        && bytes[10] == 'B'
        && bytes[11] == 'P';
  }

  private boolean startsWith(byte[] actual, byte[] expected) {
    if (actual.length < expected.length) {
      return false;
    }
    for (int index = 0; index < expected.length; index++) {
      if (actual[index] != expected[index]) {
        return false;
      }
    }
    return true;
  }

  private String extensionOf(String filename) {
    if (filename == null) {
      throw new BusinessException(ErrorCode.VALIDATION_ERROR);
    }
    int separator = filename.lastIndexOf('.');
    if (separator < 0) {
      throw new BusinessException(ErrorCode.VALIDATION_ERROR);
    }
    return filename.substring(separator).toLowerCase(Locale.ROOT);
  }

  private record ValidatedAvatar(
      String detectedContentType, String canonicalExtension, Set<String> acceptedExtensions) {}
}
