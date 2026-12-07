package com.tickeasy.analytics.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.tickeasy.analytics.model.dto.debt.AdminDebtDetailResponse;
import com.tickeasy.analytics.model.dto.debt.AdminDebtPaymentResponse;
import com.tickeasy.analytics.model.dto.debt.RecordAdminDebtPaymentRequest;
import com.tickeasy.analytics.model.dto.debt.RejectDebtPaymentRequest;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementDetailResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementExportResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementHoldResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementNoteResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementPayoutResponse;
import com.tickeasy.analytics.model.dto.settlement.CreateSettlementHoldRequest;
import com.tickeasy.analytics.model.dto.settlement.CreateSettlementNoteRequest;
import com.tickeasy.analytics.model.dto.settlement.CreateSettlementPayoutRequest;
import com.tickeasy.analytics.model.entity.SettlementHold;
import com.tickeasy.analytics.service.AdminDebtService;
import com.tickeasy.analytics.service.AdminSettlementService;
import com.tickeasy.common.aspect.RequireRoleAspect;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.dto.SortablePageRequest;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.exception.ForbiddenException;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.aop.aspectj.annotation.AspectJProxyFactory;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;

class AdminSettlementAndDebtAuthorizationTest {

  private static final UUID USER_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID ORG_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final UUID TARGET_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
  private static final Instant FIXED_NOW = Instant.parse("2026-11-28T10:00:00Z");

  private AdminSettlementService settlementService;
  private AdminDebtService debtService;
  private AdminSettlementController settlementController;
  private AdminDebtController debtController;

  @BeforeEach
  void setUp() {
    RequireRoleAspect aspect = new RequireRoleAspect();
    settlementService = mock(AdminSettlementService.class);
    debtService = mock(AdminDebtService.class);

    AspectJProxyFactory settlementFactory =
        new AspectJProxyFactory(new AdminSettlementController(settlementService));
    settlementFactory.setProxyTargetClass(true);
    settlementFactory.addAspect(aspect);
    settlementController = settlementFactory.getProxy();

    AspectJProxyFactory debtFactory = new AspectJProxyFactory(new AdminDebtController(debtService));
    debtFactory.setProxyTargetClass(true);
    debtFactory.addAspect(aspect);
    debtController = debtFactory.getProxy();
  }

  @AfterEach
  void tearDown() {
    UserContextHolder.clear();
  }

  @Test
  void rejectsAllNonPlatformAdminRolesAcrossAllThirteenAdminEndpoints() {
    CreateSettlementHoldRequest holdReq =
        new CreateSettlementHoldRequest(SettlementHold.ReasonType.MANUAL_REVIEW, null, "check");
    CreateSettlementPayoutRequest payoutReq =
        new CreateSettlementPayoutRequest(100_000L, "FT1", null, null, FIXED_NOW, null);
    CreateSettlementNoteRequest noteReq = new CreateSettlementNoteRequest("note");
    RecordAdminDebtPaymentRequest paymentReq = new RecordAdminDebtPaymentRequest();
    MockMultipartFile proof = new MockMultipartFile("proof", "p.png", "image/png", new byte[] {1});

    for (UserRole role :
        List.of(
            UserRole.ROLE_USER,
            UserRole.ORG_MANAGER,
            UserRole.EVENT_MANAGER,
            UserRole.CHECKIN_STAFF)) {
      UserContextHolder.set(new UserContext(USER_ID, List.of(role.name()), ORG_ID));

      assertThatThrownBy(
              () ->
                  settlementController.list(
                      null, null, null, null, false, new SortablePageRequest()))
          .isInstanceOf(ForbiddenException.class);
      assertThatThrownBy(() -> settlementController.get(TARGET_ID.toString()))
          .isInstanceOf(ForbiddenException.class);
      assertThatThrownBy(() -> settlementController.approve(TARGET_ID.toString()))
          .isInstanceOf(ForbiddenException.class);
      assertThatThrownBy(() -> settlementController.addHold(TARGET_ID.toString(), holdReq))
          .isInstanceOf(ForbiddenException.class);
      assertThatThrownBy(
              () -> settlementController.releaseHold(TARGET_ID.toString(), TARGET_ID.toString()))
          .isInstanceOf(ForbiddenException.class);
      assertThatThrownBy(
              () -> settlementController.recordPayout(TARGET_ID.toString(), payoutReq, null))
          .isInstanceOf(ForbiddenException.class);
      assertThatThrownBy(() -> settlementController.addNote(TARGET_ID.toString(), noteReq))
          .isInstanceOf(ForbiddenException.class);
      assertThatThrownBy(() -> settlementController.createExport(null))
          .isInstanceOf(ForbiddenException.class);

      assertThatThrownBy(
              () -> debtController.list(null, null, null, null, null, new SortablePageRequest()))
          .isInstanceOf(ForbiddenException.class);
      assertThatThrownBy(() -> debtController.get(TARGET_ID.toString()))
          .isInstanceOf(ForbiddenException.class);
      assertThatThrownBy(
              () -> debtController.recordPayment(TARGET_ID.toString(), paymentReq, proof))
          .isInstanceOf(ForbiddenException.class);
      assertThatThrownBy(() -> debtController.verifyPayment(TARGET_ID.toString()))
          .isInstanceOf(ForbiddenException.class);
      assertThatThrownBy(
              () ->
                  debtController.rejectPayment(
                      TARGET_ID.toString(), new RejectDebtPaymentRequest("bad")))
          .isInstanceOf(ForbiddenException.class);
    }

    verifyNoInteractions(settlementService, debtService);
  }

  @Test
  void allowsPlatformAdminAcrossAdminSettlementAndDebtEndpoints() {
    UserContextHolder.set(new UserContext(USER_ID, List.of(UserRole.PLATFORM_ADMIN.name())));

    AdminSettlementDetailResponse detail =
        new AdminSettlementDetailResponse(
            TARGET_ID,
            "STL-202611-0001",
            TARGET_ID,
            "Ten su kien",
            "Event name",
            ORG_ID,
            "Organizer",
            "CALCULATED",
            "VND",
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            0,
            null,
            null,
            FIXED_NOW,
            null,
            null,
            null,
            FIXED_NOW,
            List.of(),
            List.of(),
            List.of(),
            List.of(),
            List.of(),
            null);
    when(settlementService.list(any(), any(), any(), any(), anyBoolean(), any()))
        .thenReturn(new PageResponse<>(List.of(), 0, 20, 0, 0));
    when(settlementService.get(TARGET_ID)).thenReturn(detail);
    when(settlementService.approve(TARGET_ID, USER_ID)).thenReturn(detail);
    when(settlementService.addHold(any(), any(), any()))
        .thenReturn(
            new AdminSettlementHoldResponse(
                TARGET_ID,
                TARGET_ID,
                "MANUAL_REVIEW",
                TARGET_ID,
                "ACTIVE",
                null,
                USER_ID,
                FIXED_NOW,
                null));
    when(settlementService.releaseHold(TARGET_ID, TARGET_ID))
        .thenReturn(
            new AdminSettlementHoldResponse(
                TARGET_ID,
                TARGET_ID,
                "MANUAL_REVIEW",
                TARGET_ID,
                "RELEASED",
                null,
                USER_ID,
                FIXED_NOW,
                FIXED_NOW));
    when(settlementService.recordPayout(any(), any(), any(), any()))
        .thenReturn(
            new AdminSettlementPayoutResponse(
                TARGET_ID, TARGET_ID, 100_000L, "VND", "VCB", "ORG", "FT1", null, null, FIXED_NOW,
                USER_ID, FIXED_NOW, null));
    when(settlementService.addNote(any(), any(), any()))
        .thenReturn(
            new AdminSettlementNoteResponse(TARGET_ID, TARGET_ID, USER_ID, "note", FIXED_NOW));
    when(settlementService.createExport(any(), any()))
        .thenReturn(
            new AdminSettlementExportResponse(
                TARGET_ID, "COMPLETED", "s.csv", 0, "https://minio/s.csv", FIXED_NOW, FIXED_NOW));

    AdminDebtPaymentResponse debtPayment =
        new AdminDebtPaymentResponse(
            TARGET_ID,
            TARGET_ID,
            100_000L,
            "VND",
            "FT1",
            "k.png",
            "https://minio/k.png",
            FIXED_NOW,
            "VERIFIED",
            USER_ID,
            USER_ID,
            FIXED_NOW,
            null,
            FIXED_NOW,
            null);
    when(debtService.list(any(), any(), any(), any(), any(), any()))
        .thenReturn(new PageResponse<>(List.of(), 0, 20, 0, 0));
    when(debtService.get(TARGET_ID))
        .thenReturn(
            new AdminDebtDetailResponse(
                TARGET_ID,
                TARGET_ID,
                "STL-202611-0001",
                ORG_ID,
                "Organizer",
                TARGET_ID,
                "Ten su kien",
                "Event name",
                100_000L,
                "VND",
                "EVENT_CANCELLED_GATEWAY_FEE_COMPENSATION",
                "UNPAID",
                0,
                100_000L,
                FIXED_NOW,
                null,
                null,
                List.of()));
    when(debtService.recordPayment(any(), any(), any(), any())).thenReturn(debtPayment);
    when(debtService.verifyPayment(USER_ID, TARGET_ID)).thenReturn(debtPayment);
    when(debtService.rejectPayment(any(), any(), any())).thenReturn(debtPayment);

    assertThat(
            settlementController
                .list(null, null, null, null, false, new SortablePageRequest())
                .getStatusCode())
        .isEqualTo(HttpStatus.OK);
    assertThat(settlementController.get(TARGET_ID.toString()).getStatusCode())
        .isEqualTo(HttpStatus.OK);
    assertThat(settlementController.approve(TARGET_ID.toString()).getStatusCode())
        .isEqualTo(HttpStatus.OK);
    assertThat(
            settlementController
                .addHold(
                    TARGET_ID.toString(),
                    new CreateSettlementHoldRequest(
                        SettlementHold.ReasonType.MANUAL_REVIEW, null, "ok"))
                .getStatusCode())
        .isEqualTo(HttpStatus.CREATED);
    assertThat(
            settlementController
                .releaseHold(TARGET_ID.toString(), TARGET_ID.toString())
                .getStatusCode())
        .isEqualTo(HttpStatus.OK);
    assertThat(
            settlementController
                .recordPayout(
                    TARGET_ID.toString(),
                    new CreateSettlementPayoutRequest(100_000L, "FT1", null, null, FIXED_NOW, null),
                    null)
                .getStatusCode())
        .isEqualTo(HttpStatus.CREATED);
    assertThat(
            settlementController
                .addNote(TARGET_ID.toString(), new CreateSettlementNoteRequest("ok"))
                .getStatusCode())
        .isEqualTo(HttpStatus.CREATED);
    assertThat(settlementController.createExport(null).getStatusCode())
        .isEqualTo(HttpStatus.CREATED);

    assertThat(
            debtController
                .list(null, null, null, null, null, new SortablePageRequest())
                .getStatusCode())
        .isEqualTo(HttpStatus.OK);
    assertThat(debtController.get(TARGET_ID.toString()).getStatusCode()).isEqualTo(HttpStatus.OK);
    assertThat(
            debtController
                .recordPayment(
                    TARGET_ID.toString(),
                    new RecordAdminDebtPaymentRequest(),
                    new MockMultipartFile("proof", "p.png", "image/png", new byte[] {1}))
                .getStatusCode())
        .isEqualTo(HttpStatus.CREATED);
    assertThat(debtController.verifyPayment(TARGET_ID.toString()).getStatusCode())
        .isEqualTo(HttpStatus.OK);
    assertThat(
            debtController
                .rejectPayment(TARGET_ID.toString(), new RejectDebtPaymentRequest("bad"))
                .getStatusCode())
        .isEqualTo(HttpStatus.OK);
  }
}
