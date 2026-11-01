package com.tickeasy.identity.service;

import com.tickeasy.identity.model.dto.response.DeleteAccountResponse;
import com.tickeasy.identity.model.dto.response.DeletionEligibilityResponse;
import java.util.UUID;

/** Checks account deletion constraints and permanently disables eligible accounts. */
public interface AccountDeletionService {

  /** Returns every active constraint that currently prevents account deletion. */
  DeletionEligibilityResponse checkEligibility(UUID accountId);

  /** Anonymizes an eligible account, writes its outbox event, and revokes its sessions. */
  DeleteAccountResponse deleteAccount(UUID accountId, String accessToken);
}
