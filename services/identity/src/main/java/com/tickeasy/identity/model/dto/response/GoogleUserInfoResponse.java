package com.tickeasy.identity.model.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class GoogleUserInfoResponse {

  private String sub;
  private String email;
  private String name;
  private String picture;

  @JsonProperty("email_verified")
  private boolean emailVerified;
}
