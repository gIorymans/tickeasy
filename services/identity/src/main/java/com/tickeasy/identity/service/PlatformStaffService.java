package com.tickeasy.identity.service;

import com.tickeasy.identity.model.dto.response.PlatformStaffResponse;
import com.tickeasy.identity.model.entity.Account;
import java.util.UUID;

/** Platform staff identity and the access gate shared by every admin workspace API. */
public interface PlatformStaffService {

  PlatformStaffResponse getCurrentStaff(UUID accountId);

  /**
   * Checks the database, not the access token, because a token issued before the platform role was
   * revoked stays valid until it expires.
   *
   * @return the active staff account
   * @throws com.tickeasy.common.exception.BusinessException with {@code
   *     IDENTITY_PLATFORM_STAFF_REQUIRED} when the account is not active or holds no platform role
   */
  Account requireActiveStaff(UUID accountId);

  /** Same check as {@link #requireActiveStaff(UUID)}, answered as a boolean. */
  boolean isActiveStaff(UUID accountId);
}
