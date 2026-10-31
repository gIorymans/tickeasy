package com.tickeasy.identity.security;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Encrypts sensitive Identity data with AES-256-GCM. */
@Component
public class AesGcmEncryptionService {

  private static final String TRANSFORMATION = "AES/GCM/NoPadding";
  private static final int KEY_LENGTH_BYTES = 32;
  private static final int IV_LENGTH_BYTES = 12;
  private static final int TAG_LENGTH_BITS = 128;

  private final SecretKey secretKey;
  private final SecureRandom secureRandom;

  @Autowired
  public AesGcmEncryptionService(@Value("${tickeasy.encryption.aes-key}") String encodedKey) {
    this(encodedKey, new SecureRandom());
  }

  AesGcmEncryptionService(String encodedKey, SecureRandom secureRandom) {
    byte[] keyBytes = decodeKey(encodedKey);
    this.secretKey = new SecretKeySpec(keyBytes, "AES");
    this.secureRandom = secureRandom;
  }

  /** Encrypts plaintext and returns Base64 containing the random IV followed by the ciphertext. */
  public String encrypt(String plaintext) {
    if (plaintext == null) {
      return null;
    }

    byte[] iv = new byte[IV_LENGTH_BYTES];
    secureRandom.nextBytes(iv);

    try {
      Cipher cipher = Cipher.getInstance(TRANSFORMATION);
      cipher.init(Cipher.ENCRYPT_MODE, secretKey, new GCMParameterSpec(TAG_LENGTH_BITS, iv));
      byte[] ciphertext = cipher.doFinal(plaintext.getBytes(StandardCharsets.UTF_8));
      return Base64.getEncoder()
          .encodeToString(
              ByteBuffer.allocate(iv.length + ciphertext.length).put(iv).put(ciphertext).array());
    } catch (GeneralSecurityException exception) {
      throw new IllegalStateException("Unable to encrypt sensitive data", exception);
    }
  }

  /** Decrypts a Base64 value produced by {@link #encrypt(String)}. */
  public String decrypt(String encryptedValue) {
    if (encryptedValue == null) {
      return null;
    }

    byte[] combined;
    try {
      combined = Base64.getDecoder().decode(encryptedValue);
    } catch (IllegalArgumentException exception) {
      throw new IllegalArgumentException("Encrypted value must be valid Base64", exception);
    }
    if (combined.length <= IV_LENGTH_BYTES) {
      throw new IllegalArgumentException("Encrypted value is too short");
    }

    byte[] iv = Arrays.copyOfRange(combined, 0, IV_LENGTH_BYTES);
    byte[] ciphertext = Arrays.copyOfRange(combined, IV_LENGTH_BYTES, combined.length);
    try {
      Cipher cipher = Cipher.getInstance(TRANSFORMATION);
      cipher.init(Cipher.DECRYPT_MODE, secretKey, new GCMParameterSpec(TAG_LENGTH_BITS, iv));
      return new String(cipher.doFinal(ciphertext), StandardCharsets.UTF_8);
    } catch (GeneralSecurityException exception) {
      throw new IllegalArgumentException("Encrypted value cannot be decrypted", exception);
    }
  }

  /** Masks all but the requested number of trailing Unicode code points. */
  public String mask(String plaintext, int keepLast) {
    if (plaintext == null) {
      return null;
    }
    if (keepLast < 0) {
      throw new IllegalArgumentException("keepLast must not be negative");
    }

    int[] codePoints = plaintext.codePoints().toArray();
    int visibleCount = Math.min(keepLast, codePoints.length);
    return "*".repeat(codePoints.length - visibleCount)
        + new String(codePoints, codePoints.length - visibleCount, visibleCount);
  }

  private static byte[] decodeKey(String encodedKey) {
    if (encodedKey == null || encodedKey.isBlank()) {
      throw new IllegalArgumentException("tickeasy.encryption.aes-key must be configured");
    }

    byte[] keyBytes;
    try {
      keyBytes = Base64.getDecoder().decode(encodedKey);
    } catch (IllegalArgumentException exception) {
      throw new IllegalArgumentException(
          "tickeasy.encryption.aes-key must be valid Base64", exception);
    }
    if (keyBytes.length != KEY_LENGTH_BYTES) {
      throw new IllegalArgumentException(
          "tickeasy.encryption.aes-key must decode to exactly 32 bytes");
    }
    return keyBytes;
  }
}
