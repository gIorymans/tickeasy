package com.tickeasy.identity.service;

import com.tickeasy.identity.model.dto.response.BankResponse;
import java.util.List;

/** Provides the banks offered for organizer payout accounts. */
public interface BankService {

  /** Returns the supported banks in display order. */
  List<BankResponse> getBanks();
}
