package com.tickeasy.analytics.service.impl;

import com.tickeasy.analytics.event.producer.SettlementOutboxPublisher;
import com.tickeasy.analytics.grpc.BookingSettlementEligibilityPort;
import com.tickeasy.analytics.grpc.CatalogRefundCheckPort;
import com.tickeasy.analytics.model.dto.debt.AdminDebtSummaryResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementDetailResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementExportResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementHoldResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementNoteResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementPayoutResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementSummaryResponse;
import com.tickeasy.analytics.model.dto.settlement.CreateSettlementExportRequest;
import com.tickeasy.analytics.model.dto.settlement.CreateSettlementHoldRequest;
import com.tickeasy.analytics.model.dto.settlement.CreateSettlementNoteRequest;
import com.tickeasy.analytics.model.dto.settlement.CreateSettlementPayoutRequest;
import com.tickeasy.analytics.model.dto.settlement.SettlementExportFilters;
import com.tickeasy.analytics.model.entity.OrganizerDebt;
import com.tickeasy.analytics.model.entity.OrganizerDebtPayment;
import com.tickeasy.analytics.model.entity.Settlement;
import com.tickeasy.analytics.model.entity.SettlementApprovalRevocation;
import com.tickeasy.analytics.model.entity.SettlementExport;
import com.tickeasy.analytics.model.entity.SettlementHold;
import com.tickeasy.analytics.model.entity.SettlementNote;
import com.tickeasy.analytics.model.entity.SettlementPayout;
import com.tickeasy.analytics.repository.OrganizerDebtPaymentRepository;
import com.tickeasy.analytics.repository.OrganizerDebtRepository;
import com.tickeasy.analytics.repository.SettlementApprovalRevocationRepository;
import com.tickeasy.analytics.repository.SettlementExportRepository;
import com.tickeasy.analytics.repository.SettlementFinancialFactRepository;
import com.tickeasy.analytics.repository.SettlementHoldRepository;
import com.tickeasy.analytics.repository.SettlementLineRepository;
import com.tickeasy.analytics.repository.SettlementNoteRepository;
import com.tickeasy.analytics.repository.SettlementPayoutRepository;
import com.tickeasy.analytics.repository.SettlementRepository;
import com.tickeasy.analytics.service.AdminSettlementService;
import com.tickeasy.analytics.service.support.AdminDebtMapper;
import com.tickeasy.analytics.service.support.AdminSettlementMapper;
import com.tickeasy.analytics.service.support.SettlementCsvFormatter;
import com.tickeasy.analytics.storage.SettlementExportStorage;
import com.tickeasy.analytics.storage.TransferProofStorage;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.dto.SortablePageRequest;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.jpa.PageMapper;
import com.tickeasy.common.validation.Patterns;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.hibernate.query.criteria.HibernateCriteriaBuilder;
import org.hibernate.query.criteria.JpaExpression;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

@Service
@RequiredArgsConstructor
public class AdminSettlementServiceImpl implements AdminSettlementService {

  private static final Map<String, String> SORTS =
      Map.of(
          "createdAt", "createdAt",
          "calculatedAt", "calculatedAt",
          "payoutDueAt", "payoutDueAt",
          "lastSessionEndsAt", "lastSessionEndsAt",
          "orgNetAmount", "orgNetAmount",
          "debtAmount", "debtAmount");
  private static final String ID = "id";
  private static final int MAX_ERROR_MESSAGE_LENGTH = 500;
  private static final int MAX_ON_HOLD_REASON_LENGTH = 255;

  private static final Duration PAYOUT_DUE_SOON = Duration.ofDays(3);
  private static final String PAYOUT_PROOF_FOLDER = "settlement-payouts";

  private final SettlementRepository settlementRepository;
  private final SettlementFinancialFactRepository factRepository;
  private final SettlementLineRepository lineRepository;
  private final SettlementHoldRepository holdRepository;
  private final SettlementPayoutRepository payoutRepository;
  private final SettlementApprovalRevocationRepository revocationRepository;
  private final SettlementNoteRepository noteRepository;
  private final SettlementExportRepository exportRepository;
  private final OrganizerDebtRepository debtRepository;
  private final OrganizerDebtPaymentRepository debtPaymentRepository;
  private final BookingSettlementEligibilityPort bookingEligibilityPort;
  private final CatalogRefundCheckPort catalogRefundCheckPort;
  private final SettlementOutboxPublisher outboxPublisher;
  private final SettlementExportStorage exportStorage;
  private final TransferProofStorage proofStorage;
  private final AdminSettlementMapper settlementMapper;
  private final AdminDebtMapper debtMapper;
  private final TransactionTemplate transactionTemplate;
  private final Clock clock;

  @Override
  @Transactional(readOnly = true)
  public PageResponse<AdminSettlementSummaryResponse> list(
      String status,
      UUID orgId,
      UUID eventId,
      String keyword,
      boolean nearPayoutDue,
      SortablePageRequest pageRequest) {
    Settlement.Status statusFilter = parseStatus(status);
    Specification<Settlement> spec = buildSpec(statusFilter, orgId, eventId, keyword);
    if (nearPayoutDue) {
      spec = spec.and(dueForPayoutBy(Instant.now(clock).plus(PAYOUT_DUE_SOON)));
    }
    Page<Settlement> page =
        settlementRepository.findAll(spec, PageMapper.toPageable(pageRequest, SORTS, ID));

    Map<UUID, Long> paidBySettlement = loadPaidAmounts(page.getContent());
    Map<UUID, Long> activeHoldCountBySettlement = loadActiveHoldCounts(page.getContent());

    return PageMapper.toPageResponse(
        page,
        settlement ->
            settlementMapper.toSummary(
                settlement,
                paidBySettlement.getOrDefault(settlement.getId(), 0L),
                activeHoldCountBySettlement.getOrDefault(settlement.getId(), 0L)));
  }

  @Override
  @Transactional(readOnly = true)
  public AdminSettlementDetailResponse get(UUID settlementId) {
    Settlement settlement =
        settlementRepository
            .findById(settlementId)
            .orElseThrow(() -> new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_NOT_FOUND));
    return buildDetail(settlement);
  }

  @Override
  public AdminSettlementDetailResponse approve(UUID settlementId, UUID actorId) {
    Settlement current =
        settlementRepository
            .findById(settlementId)
            .orElseThrow(() -> new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_NOT_FOUND));
    if (current.getStatus() != Settlement.Status.CALCULATED) {
      throw new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_NOT_APPROVABLE);
    }

    BookingSettlementEligibilityPort.EligibilityResult bookingEligibility =
        bookingEligibilityPort.checkEventSettlementEligibility(current.getEventId());
    CatalogRefundCheckPort.PendingRefundStatus catalogRefundStatus =
        catalogRefundCheckPort.checkPendingRefundRequests(current.getEventId());
    if (!bookingEligibility.eligible()
        || bookingEligibility.hasPendingCancellations()
        || bookingEligibility.hasPendingRefundBatches()
        || catalogRefundStatus.hasPendingRefundRequests()) {
      throw new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_HAS_PENDING_REFUNDS);
    }

    return transactionTemplate.execute(
        status -> {
          Settlement locked =
              settlementRepository
                  .findByIdForUpdate(settlementId)
                  .orElseThrow(
                      () -> new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_NOT_FOUND));
          boolean hasActiveHold =
              holdRepository.existsBySettlementIdAndStatus(
                  settlementId, SettlementHold.Status.ACTIVE);
          boolean hasStaleFacts =
              locked.getCalculatedAt() != null
                  && factRepository.existsByEventIdAndCreatedAtAfter(
                      locked.getEventId(), locked.getCalculatedAt());
          if (locked.getStatus() != Settlement.Status.CALCULATED
              || hasActiveHold
              || hasStaleFacts) {
            throw new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_NOT_APPROVABLE);
          }

          Instant now = Instant.now(clock);
          locked.setStatus(Settlement.Status.APPROVED);
          locked.setApprovedBy(actorId);
          locked.setFinalizedAt(now);
          locked.setOnHoldReason(null);
          Settlement saved = settlementRepository.save(locked);
          outboxPublisher.publishSettlementApproved(saved);
          return buildDetail(saved);
        });
  }

  @Override
  public AdminSettlementHoldResponse addHold(
      UUID settlementId, UUID actorId, CreateSettlementHoldRequest request) {
    UUID referenceId =
        request.referenceId() == null || request.referenceId().isBlank()
            ? UUID.randomUUID()
            : UUID.fromString(request.referenceId().trim());
    String note = blankToNull(request.note());

    return transactionTemplate.execute(
        status -> {
          Settlement settlement =
              settlementRepository
                  .findByIdForUpdate(settlementId)
                  .orElseThrow(
                      () -> new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_NOT_FOUND));

          if (payoutRepository.sumAmountBySettlementId(settlementId) > 0L
              || settlement.getStatus() == Settlement.Status.PARTIALLY_PAID
              || settlement.getStatus() == Settlement.Status.PAID) {
            throw new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_ALREADY_PAID_OUT);
          }
          if (settlement.getStatus() != Settlement.Status.CALCULATED
              && settlement.getStatus() != Settlement.Status.ON_HOLD
              && settlement.getStatus() != Settlement.Status.APPROVED) {
            throw new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_NOT_HOLDABLE);
          }

          Optional<SettlementHold> existingOpt =
              holdRepository.findByReasonTypeAndReferenceId(request.reasonType(), referenceId);
          if (existingOpt.isPresent()) {
            SettlementHold existing = existingOpt.get();
            if (!existing.getSettlementId().equals(settlementId)) {
              throw new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_NOT_HOLDABLE);
            }
            if (existing.getStatus() == SettlementHold.Status.RELEASED) {
              throw new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_HOLD_RELEASED);
            }
            return settlementMapper.toHold(existing);
          }

          Instant now = Instant.now(clock);
          if (settlement.getStatus() == Settlement.Status.APPROVED) {
            revocationRepository.save(
                SettlementApprovalRevocation.builder()
                    .settlementId(settlementId)
                    .approvedBy(settlement.getApprovedBy())
                    .approvedAt(settlement.getFinalizedAt())
                    .revokedAt(now)
                    .revokeReason("ADMIN_HOLD_" + request.reasonType().name())
                    .refundRequestId(
                        request.reasonType() == SettlementHold.ReasonType.REFUND_REQUEST
                            ? referenceId
                            : null)
                    .build());
            settlement.setApprovedBy(null);
            settlement.setFinalizedAt(null);
            settlement.setStatus(Settlement.Status.CALCULATED);
          }

          SettlementHold savedHold =
              holdRepository.save(
                  SettlementHold.builder()
                      .settlementId(settlementId)
                      .reasonType(request.reasonType())
                      .referenceId(referenceId)
                      .status(SettlementHold.Status.ACTIVE)
                      .note(note)
                      .createdBy(actorId)
                      .createdAt(now)
                      .build());

          settlement.setStatus(Settlement.Status.ON_HOLD);
          settlement.setOnHoldReason(
              note != null
                  ? truncate(note, MAX_ON_HOLD_REASON_LENGTH)
                  : request.reasonType().name());
          settlementRepository.save(settlement);
          return settlementMapper.toHold(savedHold);
        });
  }

  @Override
  public AdminSettlementHoldResponse releaseHold(UUID settlementId, UUID holdId) {
    return transactionTemplate.execute(
        status -> {
          Settlement settlement =
              settlementRepository
                  .findByIdForUpdate(settlementId)
                  .orElseThrow(
                      () -> new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_NOT_FOUND));
          SettlementHold hold =
              holdRepository
                  .findByIdAndSettlementId(holdId, settlementId)
                  .orElseThrow(
                      () -> new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_HOLD_NOT_FOUND));

          if (hold.getStatus() == SettlementHold.Status.RELEASED) {
            throw new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_HOLD_ALREADY_RELEASED);
          }

          hold.setStatus(SettlementHold.Status.RELEASED);
          hold.setReleasedAt(Instant.now(clock));
          SettlementHold savedHold = holdRepository.saveAndFlush(hold);

          if (settlement.getStatus() == Settlement.Status.ON_HOLD
              && !holdRepository.existsBySettlementIdAndStatus(
                  settlementId, SettlementHold.Status.ACTIVE)) {
            settlement.setStatus(Settlement.Status.CALCULATED);
            settlement.setOnHoldReason(null);
            settlementRepository.save(settlement);
          }
          return settlementMapper.toHold(savedHold);
        });
  }

  @Override
  public AdminSettlementPayoutResponse recordPayout(
      UUID settlementId, UUID actorId, CreateSettlementPayoutRequest request, MultipartFile proof) {
    String bankTransRef = request.bankTransRef().trim();
    // Upload before the lock so the settlement is not held during the transfer to storage.
    String proofKey =
        proof == null || proof.isEmpty()
            ? null
            : proofStorage.upload(
                PAYOUT_PROOF_FOLDER,
                settlementId,
                proof,
                ErrorCode.ANALYTICS_SETTLEMENT_PAYOUT_PROOF_INVALID);
    try {
      return transactionTemplate.execute(
          status -> {
            Settlement settlement =
                settlementRepository
                    .findByIdForUpdate(settlementId)
                    .orElseThrow(
                        () -> new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_NOT_FOUND));

            boolean payoutAllowedStatus =
                settlement.getStatus() == Settlement.Status.APPROVED
                    || settlement.getStatus() == Settlement.Status.PARTIALLY_PAID;
            boolean hasActiveHold =
                holdRepository.existsBySettlementIdAndStatus(
                    settlementId, SettlementHold.Status.ACTIVE);
            if (!payoutAllowedStatus || settlement.getOrgNetAmount() <= 0L || hasActiveHold) {
              throw new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_PAYOUT_NOT_ALLOWED);
            }
            if (payoutRepository.findByBankTransRef(bankTransRef).isPresent()) {
              throw new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_PAYOUT_REF_TAKEN);
            }

            long paidBefore = payoutRepository.sumAmountBySettlementId(settlementId);
            long newPaid = paidBefore + request.amount();
            if (newPaid > settlement.getOrgNetAmount()) {
              throw new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_PAYOUT_EXCEEDS_DUE);
            }

            SettlementPayout savedPayout =
                payoutRepository.saveAndFlush(
                    SettlementPayout.builder()
                        .settlementId(settlementId)
                        .amount(request.amount())
                        .currency(settlement.getCurrency())
                        .bankCode(blankToNull(request.bankCode()))
                        .bankAccountHolder(blankToNull(request.bankAccountHolder()))
                        .bankTransRef(bankTransRef)
                        .proofFileKey(proofKey)
                        .paidAt(request.paidAt())
                        .recordedBy(actorId)
                        .recordedAt(Instant.now(clock))
                        .note(blankToNull(request.note()))
                        .build());

            long remaining = settlement.getOrgNetAmount() - newPaid;
            if (remaining == 0L) {
              settlement.setStatus(Settlement.Status.PAID);
              settlementRepository.save(settlement);
              outboxPublisher.publishSettlementPaid(settlement, savedPayout, newPaid);
            } else {
              settlement.setStatus(Settlement.Status.PARTIALLY_PAID);
              settlementRepository.save(settlement);
              outboxPublisher.publishSettlementPartiallyPaid(
                  settlement, savedPayout, newPaid, remaining);
            }
            return settlementMapper.toPayout(savedPayout);
          });
    } catch (DataIntegrityViolationException ex) {
      proofStorage.deleteQuietly(proofKey);
      throw new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_PAYOUT_REF_TAKEN);
    } catch (RuntimeException ex) {
      proofStorage.deleteQuietly(proofKey);
      throw ex;
    }
  }

  @Override
  @Transactional
  public AdminSettlementNoteResponse addNote(
      UUID settlementId, UUID actorId, CreateSettlementNoteRequest request) {
    if (!settlementRepository.existsById(settlementId)) {
      throw new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_NOT_FOUND);
    }
    SettlementNote saved =
        noteRepository.save(
            SettlementNote.builder()
                .settlementId(settlementId)
                .authorId(actorId)
                .content(request.content().trim())
                .createdAt(Instant.now(clock))
                .build());
    return settlementMapper.toNote(saved);
  }

  @Override
  public AdminSettlementExportResponse createExport(
      UUID actorId, CreateSettlementExportRequest request) {
    String rawStatus = request == null ? null : blankToNull(request.status());
    Settlement.Status statusFilter = parseStatus(rawStatus);
    UUID orgId = request == null ? null : parseNullableUuid(request.orgId());
    UUID eventId = request == null ? null : parseNullableUuid(request.eventId());
    String keyword = request == null ? null : blankToNull(request.keyword());

    SettlementExportFilters filters =
        new SettlementExportFilters(
            statusFilter == null ? null : statusFilter.name(), orgId, eventId, keyword);
    ExportSnapshot snapshot = loadExportSnapshot(statusFilter, orgId, eventId, keyword);
    byte[] csvBytes = SettlementCsvFormatter.format(snapshot.settlements(), snapshot.paidById());

    UUID exportId = UUID.randomUUID();
    Instant createdAt = Instant.now(clock);
    String fileName = "settlements-" + exportId + ".csv";

    try {
      SettlementExportStorage.UploadResult uploaded = exportStorage.uploadCsv(exportId, csvBytes);
      Instant completedAt = Instant.now(clock);
      SettlementExport saved =
          transactionTemplate.execute(
              status ->
                  exportRepository.save(
                      SettlementExport.builder()
                          .id(exportId)
                          .requestedBy(actorId)
                          .status(SettlementExport.Status.COMPLETED)
                          .filtersJson(filters)
                          .fileKey(uploaded.fileKey())
                          .fileName(fileName)
                          .rowCount(snapshot.settlements().size())
                          .createdAt(createdAt)
                          .completedAt(completedAt)
                          .build()));
      return new AdminSettlementExportResponse(
          saved.getId(),
          saved.getStatus().name(),
          saved.getFileName(),
          saved.getRowCount() == null ? 0 : saved.getRowCount(),
          uploaded.downloadUrl(),
          saved.getCreatedAt(),
          saved.getCompletedAt());
    } catch (RuntimeException ex) {
      Instant completedAt = Instant.now(clock);
      String errorMessage = truncate(ex.getMessage(), MAX_ERROR_MESSAGE_LENGTH);
      transactionTemplate.executeWithoutResult(
          status ->
              exportRepository.save(
                  SettlementExport.builder()
                      .id(exportId)
                      .requestedBy(actorId)
                      .status(SettlementExport.Status.FAILED)
                      .filtersJson(filters)
                      .fileName(fileName)
                      .errorMessage(errorMessage)
                      .createdAt(createdAt)
                      .completedAt(completedAt)
                      .build()));
      if (ex instanceof BusinessException businessException) {
        throw businessException;
      }
      throw new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_EXPORT_UNAVAILABLE);
    }
  }

  private ExportSnapshot loadExportSnapshot(
      Settlement.Status statusFilter, UUID orgId, UUID eventId, String keyword) {
    Specification<Settlement> spec = buildSpec(statusFilter, orgId, eventId, keyword);
    List<Settlement> matched =
        settlementRepository.findAll(
            spec, Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, ID)));
    Map<UUID, Long> paidById = loadPaidAmounts(matched);
    return new ExportSnapshot(matched, paidById);
  }

  private AdminSettlementDetailResponse buildDetail(Settlement settlement) {
    UUID settlementId = settlement.getId();
    long paidAmount = payoutRepository.sumAmountBySettlementId(settlementId);
    AdminDebtSummaryResponse debtSummary =
        debtRepository
            .findBySettlementId(settlementId)
            .map(
                (OrganizerDebt debt) ->
                    debtMapper.toSummary(
                        debt,
                        debtPaymentRepository.sumAmountByDebtIdAndStatus(
                            debt.getId(), OrganizerDebtPayment.Status.VERIFIED),
                        settlement))
            .orElse(null);

    return settlementMapper.toDetail(
        settlement,
        paidAmount,
        lineRepository.findBySettlementId(settlementId),
        holdRepository.findBySettlementIdOrderByCreatedAtAsc(settlementId),
        payoutRepository.findBySettlementIdOrderByPaidAtAsc(settlementId),
        revocationRepository.findBySettlementIdOrderByRevokedAtDesc(settlementId),
        noteRepository.findBySettlementIdOrderByCreatedAtDesc(settlementId),
        debtSummary);
  }

  private Map<UUID, Long> loadPaidAmounts(List<Settlement> settlements) {
    Map<UUID, Long> paid = new HashMap<>();
    if (settlements.isEmpty()) {
      return paid;
    }
    List<UUID> ids = settlements.stream().map(Settlement::getId).toList();
    for (Object[] row : payoutRepository.sumAmountBySettlementIds(ids)) {
      paid.put((UUID) row[0], ((Number) row[1]).longValue());
    }
    return paid;
  }

  private Map<UUID, Long> loadActiveHoldCounts(List<Settlement> settlements) {
    Map<UUID, Long> counts = new HashMap<>();
    if (settlements.isEmpty()) {
      return counts;
    }
    List<UUID> ids = settlements.stream().map(Settlement::getId).toList();
    for (Object[] row :
        holdRepository.countBySettlementIdsAndStatus(ids, SettlementHold.Status.ACTIVE)) {
      counts.put((UUID) row[0], ((Number) row[1]).longValue());
    }
    return counts;
  }

  private static Specification<Settlement> dueForPayoutBy(Instant limit) {
    return (root, query, cb) ->
        cb.and(
            cb.lessThanOrEqualTo(root.<Instant>get("payoutDueAt"), limit),
            root.get("status")
                .in(
                    Settlement.Status.CALCULATED,
                    Settlement.Status.ON_HOLD,
                    Settlement.Status.APPROVED,
                    Settlement.Status.PARTIALLY_PAID));
  }

  Specification<Settlement> buildSpec(
      Settlement.Status statusFilter, UUID orgId, UUID eventId, String keyword) {
    List<Specification<Settlement>> specs = new ArrayList<>();
    if (statusFilter != null) {
      specs.add((root, query, cb) -> cb.equal(root.get("status"), statusFilter));
    }
    if (orgId != null) {
      specs.add((root, query, cb) -> cb.equal(root.get("orgId"), orgId));
    }
    if (eventId != null) {
      specs.add((root, query, cb) -> cb.equal(root.get("eventId"), eventId));
    }
    String trimmedKeyword = blankToNull(keyword);
    if (trimmedKeyword != null) {
      String pattern = "%" + escapeLike(trimmedKeyword.toLowerCase(Locale.ROOT)) + "%";
      if (trimmedKeyword.matches(Patterns.UUID)) {
        UUID keywordUuid = UUID.fromString(trimmedKeyword);
        specs.add(
            (root, query, cb) ->
                cb.or(
                    cb.equal(root.get("id"), keywordUuid),
                    cb.equal(root.get("eventId"), keywordUuid),
                    cb.equal(root.get("orgId"), keywordUuid),
                    cb.like(cb.lower(cb.coalesce(root.get("onHoldReason"), "")), pattern, '\\'),
                    cb.like(cb.lower(cb.coalesce(root.get("note"), "")), pattern, '\\')));
      } else {
        specs.add(
            (root, query, cb) ->
                cb.or(
                    cb.like(cb.lower(uuidAsString(cb, root.get("id"))), pattern, '\\'),
                    cb.like(cb.lower(uuidAsString(cb, root.get("eventId"))), pattern, '\\'),
                    cb.like(cb.lower(uuidAsString(cb, root.get("orgId"))), pattern, '\\'),
                    cb.like(cb.lower(cb.coalesce(root.get("settlementNumber"), "")), pattern, '\\'),
                    cb.like(cb.lower(cb.coalesce(root.get("eventNameVi"), "")), pattern, '\\'),
                    cb.like(cb.lower(cb.coalesce(root.get("eventNameEn"), "")), pattern, '\\'),
                    cb.like(cb.lower(cb.coalesce(root.get("organizerName"), "")), pattern, '\\'),
                    cb.like(cb.lower(cb.coalesce(root.get("onHoldReason"), "")), pattern, '\\'),
                    cb.like(cb.lower(cb.coalesce(root.get("note"), "")), pattern, '\\')));
      }
    }
    return Specification.allOf(specs);
  }

  private static Expression<String> uuidAsString(CriteriaBuilder cb, Path<UUID> path) {
    if (cb instanceof HibernateCriteriaBuilder hcb && path instanceof JpaExpression<?> jpaExpr) {
      return hcb.cast(jpaExpr, String.class);
    }
    return cb.function("text", String.class, path);
  }

  private static String escapeLike(String value) {
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
  }

  private static Settlement.Status parseStatus(String status) {
    if (status == null || status.isBlank()) {
      return null;
    }
    try {
      return Settlement.Status.valueOf(status.trim().toUpperCase(Locale.ROOT));
    } catch (IllegalArgumentException ex) {
      throw new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_STATUS_INVALID);
    }
  }

  private static UUID parseNullableUuid(String raw) {
    return raw == null || raw.isBlank() ? null : UUID.fromString(raw.trim());
  }

  private static String blankToNull(String value) {
    return value == null || value.isBlank() ? null : value.trim();
  }

  private static String truncate(String value, int maxLength) {
    if (value == null) {
      return null;
    }
    return value.length() <= maxLength ? value : value.substring(0, maxLength);
  }

  private record ExportSnapshot(List<Settlement> settlements, Map<UUID, Long> paidById) {}
}
