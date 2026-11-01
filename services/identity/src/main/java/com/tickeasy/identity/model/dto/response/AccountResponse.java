package com.tickeasy.identity.model.dto.response;

import com.tickeasy.identity.model.enums.AccountStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AccountResponse {

  private UUID id;
  private String email;
  private String displayName;
  private String fullName;
  private String phone;
  private String avatarUrl;
  private boolean hasPassword;
  private boolean googleLinked;
  private AccountStatus status;
  private List<String> roles;
  private AccountMembershipResponse membership;
  private Instant createdAt;
}
