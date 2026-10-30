package com.tickeasy.catalog.service.support;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.common.exception.ErrorCode;
import java.io.IOException;
import java.util.Iterator;
import java.util.Locale;
import java.util.Set;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/**
 * Decides whether an uploaded file is a banner worth storing. The declared content type is not
 * trusted: the bytes must decode as the PNG or JPEG image they claim to be.
 */
@Component
public class BannerImageValidator {
  private static final long MAX_BYTES = 5L * 1024 * 1024;
  private static final long MAX_PIXELS = 40_000_000L;
  private static final Set<String> CONTENT_TYPES = Set.of("image/png", "image/jpeg");

  /**
   * Validates the upload.
   *
   * @return the detected image format, {@code png} or {@code jpeg}
   * @throws EventException with a banner-specific code for each way the file can be unacceptable
   */
  public String validate(MultipartFile file) {
    if (file == null || file.isEmpty()) {
      throw new EventException(ErrorCode.CATALOG_BANNER_REQUIRED);
    }
    if (file.getSize() > MAX_BYTES) {
      throw new EventException(ErrorCode.CATALOG_BANNER_TOO_LARGE);
    }
    String contentType = file.getContentType();
    if (contentType == null || !CONTENT_TYPES.contains(contentType)) {
      throw new EventException(ErrorCode.CATALOG_BANNER_TYPE_INVALID);
    }
    try (ImageInputStream input = ImageIO.createImageInputStream(file.getInputStream())) {
      return inspect(input, contentType);
    } catch (IOException exception) {
      throw new EventException(ErrorCode.CATALOG_BANNER_CORRUPT);
    }
  }

  private String inspect(ImageInputStream input, String contentType) throws IOException {
    Iterator<ImageReader> readers = input == null ? null : ImageIO.getImageReaders(input);
    if (readers == null || !readers.hasNext()) {
      throw new EventException(ErrorCode.CATALOG_BANNER_CORRUPT);
    }
    ImageReader reader = readers.next();
    try {
      reader.setInput(input);
      String format = reader.getFormatName().toLowerCase(Locale.ROOT);
      if (!contentType.equals("image/" + format)) {
        throw new EventException(ErrorCode.CATALOG_BANNER_TYPE_INVALID);
      }
      long pixels = (long) reader.getWidth(0) * reader.getHeight(0);
      if (pixels < 1 || pixels > MAX_PIXELS) {
        throw new EventException(ErrorCode.CATALOG_BANNER_DIMENSIONS_INVALID);
      }
      // Decoding the whole image is what detects truncated or damaged files.
      if (reader.read(0) == null) {
        throw new EventException(ErrorCode.CATALOG_BANNER_CORRUPT);
      }
      return format;
    } finally {
      reader.dispose();
    }
  }
}
