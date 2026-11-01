package com.tickeasy.identity.model.dto;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Transient state of a representative transfer stored in Redis. */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RepresentativeTransferState {

  private String transferId;
  private UUID orgId;
  private UUID fromAccountId;
  private UUID toAccountId;
  private String otpHash;
  @Builder.Default private int attempts = 0;
  private Map<String, Object> legalChangePayload;
  private Instant createdAt;
}
