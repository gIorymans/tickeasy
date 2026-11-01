package com.tickeasy.identity.model.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class GoogleOAuthExchangeResponse {

  private AuthSessionResponse session;
  private String returnUrl;
}
