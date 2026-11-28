package com.tickeasy.booking.worker;

import com.tickeasy.booking.config.RefundProperties;
import com.tickeasy.booking.model.entity.RefundBatch;
import com.tickeasy.booking.model.entity.RefundBatchItem;
import com.tickeasy.booking.repository.RefundBatchItemRepository;
import com.tickeasy.booking.service.RefundBatchService;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class RefundBatchWorker {

  private final RefundBatchItemRepository refundBatchItemRepository;
  private final RefundBatchService refundBatchService;
  private final RefundProperties refundProperties;

  @Scheduled(
      initialDelayString = "${tickeasy.booking.refund.worker-delay:5s}",
      fixedDelayString = "${tickeasy.booking.refund.worker-delay:5s}")
  public void processPendingItems() {
    int batchSize = Math.max(1, refundProperties.getWorkerBatchSize());
    List<UUID> itemIds;
    try {
      itemIds =
          refundBatchItemRepository.findItemIdsByBatchStatusAndItemStatus(
              RefundBatch.Status.PROCESSING,
              RefundBatchItem.Status.PENDING,
              PageRequest.of(0, batchSize));
    } catch (RuntimeException ex) {
      log.error("Could not poll pending refund batch items; retrying on next run", ex);
      return;
    }

    for (UUID itemId : itemIds) {
      try {
        refundBatchService.processPendingItem(itemId);
      } catch (RuntimeException ex) {
        log.error("Failed to process refund batch item {}; will retry", itemId, ex);
      }
    }
  }
}
