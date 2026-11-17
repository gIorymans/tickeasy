package com.tickeasy.analytics.organizer.storage;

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

/** Validates and stores the private transfer proof an organizer uploads for a debt payment. */
@Slf4j
@Component
@RequiredArgsConstructor
public class DebtPaymentProofStorage {
  private static final long MAX_FILE_SIZE = 10L * 1024 * 1024;
  private static final Set<String> JPEG_EXTENSIONS = Set.of(".jpg", ".jpeg");

  // Optional so Analytics still starts where MinIO is disabled; uploads then fail instead.
  private final ObjectProvider<ObjectStorageService> storage;

  /**
   * Checks the file content against its declared type and extension.
   *
   * @throws BusinessException {@code ANALYTICS_DEBT_PAYMENT_PROOF_INVALID} for a missing, oversized
   *     or unsupported file
   */
  public void validate(MultipartFile file) {
    detect(file);
  }

  /** Uploads a validated proof under a server-generated private object key and returns the key. */
  public String upload(UUID debtId, MultipartFile file) {
    ProofType type = detect(file);
    ObjectStorageService objects = storage.getIfAvailable();
    if (objects == null) {
      throw new BusinessException(ErrorCode.STORAGE_ERROR);
    }
    String objectKey = "debt-payments/" + debtId + "/" + UUID.randomUUID() + type.extension();
    try (InputStream inputStream = file.getInputStream()) {
      objects.upload(objectKey, inputStream, file.getSize(), type.contentType());
      return objectKey;
    } catch (IOException exception) {
      throw new ObjectStorageException("Failed to read debt payment proof upload", exception);
    }
  }

  /** Removes a proof stored by a submission that could not be saved. */
  public void deleteQuietly(String objectKey) {
    ObjectStorageService objects = storage.getIfAvailable();
    if (objects == null) {
      return;
    }
    try {
      objects.delete(objectKey);
    } catch (RuntimeException exception) {
      log.warn("Failed to delete unused debt payment proof: {}", objectKey, exception);
    }
  }

  private ProofType detect(MultipartFile file) {
    if (file == null || file.isEmpty() || file.getSize() > MAX_FILE_SIZE) {
      throw invalid();
    }
    byte[] signature;
    try (InputStream inputStream = file.getInputStream()) {
      signature = inputStream.readNBytes(8);
    } catch (IOException exception) {
      throw new ObjectStorageException("Failed to inspect debt payment proof upload", exception);
    }
    ProofType type = ProofType.of(signature);
    String extension = extensionOf(file.getOriginalFilename());
    boolean extensionMatches =
        type.extension().equals(extension)
            || (type == ProofType.JPEG && JPEG_EXTENSIONS.contains(extension));
    if (!type.contentType().equalsIgnoreCase(file.getContentType()) || !extensionMatches) {
      throw invalid();
    }
    return type;
  }

  private String extensionOf(String filename) {
    if (filename == null || filename.lastIndexOf('.') < 0) {
      throw invalid();
    }
    return filename.substring(filename.lastIndexOf('.')).toLowerCase(Locale.ROOT);
  }

  private static BusinessException invalid() {
    return new BusinessException(ErrorCode.ANALYTICS_DEBT_PAYMENT_PROOF_INVALID);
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

    static ProofType of(byte[] signature) {
      for (ProofType type : values()) {
        if (signature.length >= type.magic.length
            && Arrays.equals(signature, 0, type.magic.length, type.magic, 0, type.magic.length)) {
          return type;
        }
      }
      throw invalid();
    }
  }
}
