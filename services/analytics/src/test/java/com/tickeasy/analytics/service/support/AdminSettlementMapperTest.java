package com.tickeasy.analytics.service.support;

import static org.assertj.core.api.Assertions.assertThat;

import com.tickeasy.analytics.model.dto.settlement.AdminSettlementDetailResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementSummaryResponse;
import com.tickeasy.analytics.model.entity.Settlement;
import com.tickeasy.analytics.storage.ProofUrlResolver;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class AdminSettlementMapperTest {

  private static final UUID SETTLEMENT_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID EVENT_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final UUID ORG_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
  private static final Instant NOW = Instant.parse("2026-11-28T10:00:00Z");

  private final AdminSettlementMapper mapper =
      new AdminSettlementMapper(new ProofUrlResolver(null, null));

  @Test
  void summaryExposesDocumentIdentityFields() {
    AdminSettlementSummaryResponse summary = mapper.toSummary(settlement(), 0L, 0L);

    assertThat(summary.settlementNumber()).isEqualTo("STL-202611-0001");
    assertThat(summary.eventNameVi()).isEqualTo("Ten su kien");
    assertThat(summary.eventNameEn()).isEqualTo("Event name");
    assertThat(summary.organizerName()).isEqualTo("Organizer");
    assertThat(summary.eventId()).isEqualTo(EVENT_ID);
    assertThat(summary.orgId()).isEqualTo(ORG_ID);
  }

  @Test
  void detailExposesDocumentIdentityFields() {
    AdminSettlementDetailResponse detail =
        mapper.toDetail(
            settlement(), 0L, List.of(), List.of(), List.of(), List.of(), List.of(), null);

    assertThat(detail.settlementNumber()).isEqualTo("STL-202611-0001");
    assertThat(detail.eventNameVi()).isEqualTo("Ten su kien");
    assertThat(detail.eventNameEn()).isEqualTo("Event name");
    assertThat(detail.organizerName()).isEqualTo("Organizer");
  }

  private static Settlement settlement() {
    return Settlement.builder()
        .id(SETTLEMENT_ID)
        .eventId(EVENT_ID)
        .orgId(ORG_ID)
        .settlementNumber("STL-202611-0001")
        .eventNameVi("Ten su kien")
        .eventNameEn("Event name")
        .organizerName("Organizer")
        .status(Settlement.Status.CALCULATED)
        .currency("VND")
        .calculatedAt(NOW)
        .createdAt(NOW)
        .build();
  }
}
