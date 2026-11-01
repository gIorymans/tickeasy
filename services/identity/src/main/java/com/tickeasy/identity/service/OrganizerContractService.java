package com.tickeasy.identity.service;

import com.tickeasy.identity.model.dto.response.OrganizerContractResponse;

/** Provides the organizer service contract used by the application flow. */
public interface OrganizerContractService {

  /** Returns the organizer service contract currently open for acceptance. */
  OrganizerContractResponse getCurrentContract();
}
