package com.tickeasy.common.storage;

import java.io.InputStream;
import java.time.Duration;

public interface ObjectStorageService {

  /** Uploads an object to the bucket configured for the current service. */
  void upload(String objectKey, InputStream inputStream, long size, String contentType);

  /** Opens an object stream. The caller must close the returned stream. */
  InputStream download(String objectKey);

  /** Removes an object from the bucket configured for the current service. */
  void delete(String objectKey);

  /** Returns whether an object exists in the bucket configured for the current service. */
  boolean exists(String objectKey);

  /** Creates a time-limited URL for downloading an object. */
  String createPresignedDownloadUrl(String objectKey, Duration expiry);

  /** Creates a time-limited URL for uploading an object with an HTTP PUT request. */
  String createPresignedUploadUrl(String objectKey, Duration expiry);
}
