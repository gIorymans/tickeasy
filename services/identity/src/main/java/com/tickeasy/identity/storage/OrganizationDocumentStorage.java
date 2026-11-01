package com.tickeasy.identity.storage;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.storage.ObjectStorageException;
import com.tickeasy.common.storage.ObjectStorageService;
import com.tickeasy.identity.model.enums.OrganizationUploadDocumentType;
import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/** Validates and stores organization-owned profile and legal-change documents. */
@Component
@RequiredArgsConstructor
public class OrganizationDocumentStorage {

  private static final long MAX_FILE_SIZE = 10L * 1024 * 1024;
  private static final Set<String> JPEG_EXTENSIONS = Set.of(".jpg", ".jpeg");
  private static final String DOCUMENT_ROOT = "org-docs/";

  private final ObjectStorageService objectStorageService;

  /** Uploads a validated file beneath a server-generated organization namespace. */
  public String upload(
      UUID organizationId, OrganizationUploadDocumentType documentType, MultipartFile file) {
    ValidatedDocument document = validate(documentType, file);
    String objectKey =
        namespace(organizationId)
            + documentType.name().toLowerCase(Locale.ROOT).replace('_', '-')
            + "-"
            + UUID.randomUUID()
            + document.canonicalExtension();
    try (InputStream inputStream = file.getInputStream()) {
      objectStorageService.upload(
          objectKey, inputStream, file.getSize(), document.detectedContentType());
      return objectKey;
    } catch (IOException exception) {
      throw new ObjectStorageException("Failed to read organization document upload", exception);
    }
  }

  /** Rejects supporting-document keys outside the current organization's namespace. */
  public void validateSupportingDocumentKeys(UUID organizationId, List<?> objectKeys) {
    if (objectKeys == null) {
      return;
    }
    String expectedPrefix = namespace(organizationId) + "supporting-document-";
    boolean invalid =
        objectKeys.stream()
            .anyMatch(
                key ->
                    !(key instanceof String value)
                        || value.isBlank()
                        || !value.equals(value.trim())
                        || !value.startsWith(expectedPrefix));
    if (invalid) {
      throw new BusinessException(ErrorCode.VALIDATION_ERROR);
    }
  }

  private ValidatedDocument validate(
      OrganizationUploadDocumentType documentType, MultipartFile file) {
    if (documentType == null || file == null || file.isEmpty() || file.getSize() > MAX_FILE_SIZE) {
      throw new BusinessException(ErrorCode.VALIDATION_ERROR);
    }

    String extension = extensionOf(file.getOriginalFilename());
    byte[] signature;
    try (InputStream inputStream = file.getInputStream()) {
      signature = inputStream.readNBytes(12);
    } catch (IOException exception) {
      throw new ObjectStorageException("Failed to inspect organization document upload", exception);
    }

    ValidatedDocument document = detect(signature);
    if (!document.detectedContentType().equalsIgnoreCase(file.getContentType())
        || !document.acceptedExtensions().contains(extension)
        || (documentType == OrganizationUploadDocumentType.LOGO
            && "application/pdf".equals(document.detectedContentType()))) {
      throw new BusinessException(ErrorCode.VALIDATION_ERROR);
    }
    return document;
  }

  private ValidatedDocument detect(byte[] signature) {
    if (startsWith(signature, new byte[] {(byte) 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a})) {
      return new ValidatedDocument("image/png", ".png", Set.of(".png"));
    }
    if (signature.length >= 3
        && signature[0] == (byte) 0xff
        && signature[1] == (byte) 0xd8
        && signature[2] == (byte) 0xff) {
      return new ValidatedDocument("image/jpeg", ".jpg", JPEG_EXTENSIONS);
    }
    if (startsWith(signature, new byte[] {'%', 'P', 'D', 'F', '-'})) {
      return new ValidatedDocument("application/pdf", ".pdf", Set.of(".pdf"));
    }
    throw new BusinessException(ErrorCode.VALIDATION_ERROR);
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

  private String namespace(UUID organizationId) {
    return DOCUMENT_ROOT + organizationId + "/";
  }

  private record ValidatedDocument(
      String detectedContentType, String canonicalExtension, Set<String> acceptedExtensions) {}
}
