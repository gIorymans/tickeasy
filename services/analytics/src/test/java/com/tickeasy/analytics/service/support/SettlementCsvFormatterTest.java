package com.tickeasy.analytics.service.support;

import static org.assertj.core.api.Assertions.assertThat;

import com.tickeasy.analytics.model.entity.Settlement;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class SettlementCsvFormatterTest {

  private static final UUID SETTLEMENT_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID EVENT_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final UUID ORG_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
  private static final Instant NOW = Instant.parse("2026-11-28T10:00:00Z");

  @Test
  void writesNameColumnsBetweenIdAndEventId() {
    Settlement settlement = settlement("STL-202611-0001", "Ten su kien", "Event name", "Organizer");

    String csv =
        new String(
            SettlementCsvFormatter.format(List.of(settlement), Map.of()), StandardCharsets.UTF_8);

    assertThat(csv)
        .contains(
            "settlementId,settlementNumber,eventNameVi,eventNameEn,organizerName,eventId,orgId");
    assertThat(csv).contains("STL-202611-0001,Ten su kien,Event name,Organizer");
  }

  @Test
  void leavesEmptyCellsForMissingSnapshotNames() {
    Settlement settlement = settlement("STL-202611-0002", null, null, null);

    String csv =
        new String(
            SettlementCsvFormatter.format(List.of(settlement), Map.of()), StandardCharsets.UTF_8);

    assertThat(csv).contains("STL-202611-0002,,,,");
  }

  private static Settlement settlement(
      String number, String eventNameVi, String eventNameEn, String organizerName) {
    return Settlement.builder()
        .id(SETTLEMENT_ID)
        .eventId(EVENT_ID)
        .orgId(ORG_ID)
        .settlementNumber(number)
        .eventNameVi(eventNameVi)
        .eventNameEn(eventNameEn)
        .organizerName(organizerName)
        .status(Settlement.Status.CALCULATED)
        .currency("VND")
        .calculatedAt(NOW)
        .createdAt(NOW)
        .build();
  }
}
