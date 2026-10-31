package com.tickeasy.identity.security;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class HashUtilsTest {

  @Test
  void sha256_returnsExpectedHexHash() {
    String input = "123456";
    String hash = HashUtils.sha256(input);

    assertThat(hash).isNotNull();
    assertThat(hash).hasSize(64);
    // Known SHA-256 hash of "123456"
    assertThat(hash).isEqualTo("8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92");
  }

  @Test
  void sha256_nullInput_returnsNull() {
    assertThat(HashUtils.sha256(null)).isNull();
  }
}
