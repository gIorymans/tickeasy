package com.tickeasy.booking.worker;

import com.tickeasy.booking.service.EventReadModelService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Rebuilds the Redis stock of scheduled sessions that lost it (ADR-0005). Without stock, holds are
 * refused with {@code BOOKING_INVENTORY_UNAVAILABLE}, so the check runs at startup and keeps
 * running to cover a Redis that loses its data while Booking is up.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class InventoryRebuildWorker {

  private final EventReadModelService eventReadModelService;

  @Scheduled(
      initialDelayString = "0s",
      fixedDelayString = "${tickeasy.booking.inventory.rebuild-check-delay:30s}")
  public void run() {
    try {
      int rebuilt = eventReadModelService.rebuildMissingStock();
      if (rebuilt > 0) {
        log.warn("Rebuilt the missing Redis stock of {} sessions", rebuilt);
      }
    } catch (RuntimeException ex) {
      log.error("Could not check the Redis stock of sessions; retrying on the next run", ex);
    }
  }
}
