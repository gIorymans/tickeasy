package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.event.RefundPolicyResponse;
import com.tickeasy.catalog.model.dto.event.UpdateRefundPolicyRequest;
import java.util.UUID;

/** Reads and replaces the buyer cancellation refund policy of an unapproved event. */
public interface RefundPolicyService {
  /** Returns the policy, or NON_REFUNDABLE when none was saved. */
  RefundPolicyResponse get(UUID organizationId, UUID actorId, UUID eventId);

  /** Replaces the whole policy after checking it against the platform refund ceiling. */
  RefundPolicyResponse put(
      UUID organizationId, UUID actorId, UUID eventId, UpdateRefundPolicyRequest request);
}
