package com.tickeasy.identity.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Base64;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class AesGcmEncryptionServiceTest {

  private static final String VALID_KEY_BASE64 =
      Base64.getEncoder().encodeToString(new byte[32]); // 32 zero bytes for testing

  private AesGcmEncryptionService encryptionService;

  @BeforeEach
  void setUp() {
    encryptionService = new AesGcmEncryptionService(VALID_KEY_BASE64);
  }

  @Test
  void encryptAndDecryptRoundTrip() {
    String plaintext = "012345678901";
    String ciphertext = encryptionService.encrypt(plaintext);

    assertThat(ciphertext).isNotNull().isNotEqualTo(plaintext);
    assertThat(encryptionService.decrypt(ciphertext)).isEqualTo(plaintext);
  }

  @Test
  void nullHandling() {
    assertThat(encryptionService.encrypt(null)).isNull();
    assertThat(encryptionService.decrypt(null)).isNull();
    assertThat(encryptionService.mask(null, 4)).isNull();
  }

  @Test
  void maskPlaintext() {
    assertThat(encryptionService.mask("012345678901", 4)).isEqualTo("********8901");
    assertThat(encryptionService.mask("123", 4)).isEqualTo("123");
    assertThat(encryptionService.mask("1234", 4)).isEqualTo("1234");
  }

  @Test
  void invalidKeyThrowsException() {
    assertThatThrownBy(() -> new AesGcmEncryptionService("invalid-base64"))
        .isInstanceOf(IllegalArgumentException.class);

    String shortKey = Base64.getEncoder().encodeToString(new byte[16]);
    assertThatThrownBy(() -> new AesGcmEncryptionService(shortKey))
        .isInstanceOf(IllegalArgumentException.class);
  }
}
