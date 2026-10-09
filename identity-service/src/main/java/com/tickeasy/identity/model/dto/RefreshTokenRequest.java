package com.tickeasy.identity.model.dto;

import lombok.Data;

@Data
public class RefreshTokenRequest {
  private String refreshToken;
}
