package com.tickeasy.ticketing.grpc;

import com.tickeasy.ticketing.model.dto.AccountCheckinAccess;
import com.tickeasy.ticketing.model.dto.CheckinPermission;
import java.util.List;
import java.util.UUID;

/** Port for verifying live check-in access and assigned scopes from Identity. */
public interface CheckinAccessPort {

  /** Lists active organization/event check-in scopes for the given account. */
  List<AccountCheckinAccess> listAccountCheckinAccess(UUID accountId);

  /**
   * Checks whether an active account currently has check-in permission for the given event.
   *
   * @param organizationId optional owning organization ID enabling organization-wide verification
   */
  CheckinPermission checkEventCheckinPermission(UUID accountId, UUID eventId, UUID organizationId);
}
