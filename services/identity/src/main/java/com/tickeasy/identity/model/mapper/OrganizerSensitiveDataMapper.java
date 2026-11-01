package com.tickeasy.identity.model.mapper;

import com.tickeasy.identity.security.AesGcmEncryptionService;
import lombok.RequiredArgsConstructor;
import org.mapstruct.Named;
import org.springframework.stereotype.Component;

/** MapStruct conversions for encrypted organizer identity and payout fields. */
@Component
@RequiredArgsConstructor
public class OrganizerSensitiveDataMapper {

  private static final int MASKED_SUFFIX_LENGTH = 4;

  private final AesGcmEncryptionService encryptionService;

  @Named("encryptSensitiveValue")
  public String encrypt(String value) {
    return value == null ? null : encryptionService.encrypt(value);
  }

  @Named("decryptAndMaskSensitiveValue")
  public String decryptAndMask(String value) {
    return value == null
        ? null
        : encryptionService.mask(encryptionService.decrypt(value), MASKED_SUFFIX_LENGTH);
  }
}
