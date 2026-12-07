package com.tickeasy.analytics.storage;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.storage.ObjectStorageException;
import com.tickeasy.common.storage.ObjectStorageService;
import java.io.IOException;
import java.io.InputStream;
import java.util.Arrays;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/**
 * Validates and stores the private bank transfer proof of a debt payment or a settlement payout.
 * Callers pass the error code to raise for an invalid file, so each API keeps its own contract.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class TransferProofStorage {
  private static final long MAX_FILE_SIZE = 10L * 1024 * 1024;
  private static final Set<String> JPEG_EXTENSIONS = Set.of(".jpg", ".jpeg");

  // Optional so Analytics still starts where MinIO is disabled; uploads then fail instead.
  private final ObjectProvider<ObjectStorageService> storage;

  /**
   * Checks the file content against its declared type and extension.
   *
   * @throws BusinessException {@code invalidCode} for a missing, oversized or unsupported file
   */
  public void validate(MultipartFile file, ErrorCode invalidCode) {
    detect(file, invalidCode);
  }

  /**
   * Uploads a validated proof under {@code folder/ownerId/} with a server-generated private name.
   *
   * @return the object key to store with the payment
   */
  public String upload(String folder, UUID ownerId, MultipartFile file, ErrorCode invalidCode) {
    ProofType type = detect(file, invalidCode);
    ObjectStorageService objects = storage.getIfAvailable();
    if (objects == null) {
      throw new BusinessException(ErrorCode.STORAGE_ERROR);
    }
    String objectKey = folder + "/" + ownerId + "/" + UUID.randomUUID() + type.extension();
    try (InputStream inputStream = file.getInputStream()) {
      objects.upload(objectKey, inputStream, file.getSize(), type.contentType());
      return objectKey;
    } catch (IOException exception) {
      throw new ObjectStorageException("Failed to read transfer proof upload", exception);
    }
  }

  /** Removes a proof stored by a submission that could not be saved. */
  public void deleteQuietly(String objectKey) {
    ObjectStorageService objects = storage.getIfAvailable();
    if (objects == null || objectKey == null) {
      return;
    }
    try {
      objects.delete(objectKey);
    } catch (RuntimeException exception) {
      log.warn("Failed to delete unused transfer proof: {}", objectKey, exception);
    }
  }

  private ProofType detect(MultipartFile file, ErrorCode invalidCode) {
    if (file == null || file.isEmpty() || file.getSize() > MAX_FILE_SIZE) {
      throw new BusinessException(invalidCode);
    }
    byte[] signature;
    try (InputStream inputStream = file.getInputStream()) {
      signature = inputStream.readNBytes(8);
    } catch (IOException exception) {
      throw new ObjectStorageException("Failed to inspect transfer proof upload", exception);
    }
    ProofType type = ProofType.of(signature);
    String extension = extensionOf(file.getOriginalFilename());
    boolean extensionMatches =
        type != null
            && (type.extension().equals(extension)
                || (type == ProofType.JPEG && JPEG_EXTENSIONS.contains(extension)));
    if (!extensionMatches || !type.contentType().equalsIgnoreCase(file.getContentType())) {
      throw new BusinessException(invalidCode);
    }
    return type;
  }

  private static String extensionOf(String filename) {
    if (filename == null || filename.lastIndexOf('.') < 0) {
      return "";
    }
    return filename.substring(filename.lastIndexOf('.')).toLowerCase(Locale.ROOT);
  }

  private enum ProofType {
    PNG("image/png", ".png", new byte[] {(byte) 0x89, 'P', 'N', 'G', 0x0d, 0x0a, 0x1a, 0x0a}),
    JPEG("image/jpeg", ".jpg", new byte[] {(byte) 0xff, (byte) 0xd8, (byte) 0xff}),
    PDF("application/pdf", ".pdf", new byte[] {'%', 'P', 'D', 'F', '-'});

    private final String contentType;
    private final String extension;
    private final byte[] magic;

    ProofType(String contentType, String extension, byte[] magic) {
      this.contentType = contentType;
      this.extension = extension;
      this.magic = magic;
    }

    String contentType() {
      return contentType;
    }

    String extension() {
      return extension;
    }

    /** Returns the type whose signature the bytes start with, or {@code null} for none. */
    static ProofType of(byte[] signature) {
      for (ProofType type : values()) {
        if (signature.length >= type.magic.length
            && Arrays.equals(signature, 0, type.magic.length, type.magic, 0, type.magic.length)) {
          return type;
        }
      }
      return null;
    }
  }
}
