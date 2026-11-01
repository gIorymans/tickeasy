package com.tickeasy.identity.model.dto.response;

import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class DeleteAccountResponse {

  private boolean deleted;
}
