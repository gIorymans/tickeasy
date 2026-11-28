package com.tickeasy.ticketing.service;

import java.util.List;
import java.util.UUID;

public interface TicketCancellationService {

  record PrepareCancellationResult(boolean accepted, String blockedReason, int lockedTicketCount) {}

  PrepareCancellationResult prepareOrderCancellation(UUID orderId, UUID cancellationId);

  int revertOrderCancellation(UUID orderId, UUID cancellationId);

  int voidOrderTickets(UUID orderId);

  int voidUnusedTicketsForCancelledSessions(UUID eventId, List<UUID> sessionIds, String reasonType);
}
