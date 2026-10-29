package com.tickeasy.booking.service.impl;

import com.tickeasy.booking.model.dto.voucher.CreateVoucherRequest;
import com.tickeasy.booking.model.dto.voucher.UpdateVoucherRequest;
import com.tickeasy.booking.model.dto.voucher.VoucherResponse;
import com.tickeasy.booking.model.entity.Voucher;
import com.tickeasy.booking.repository.VoucherRepository;
import com.tickeasy.booking.service.VoucherService;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ForbiddenException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
public class VoucherServiceImpl implements VoucherService {

  private static final Pattern OBJECT_ID = Pattern.compile("^[0-9a-fA-F]{24}$");
  private static final String CURRENCY = "VND";
  private static final long MAX_PERCENT = 100;

  /** Name PostgreSQL gave the {@code UNIQUE} constraint on {@code vouchers.code} in V001. */
  private static final String CODE_UNIQUE_CONSTRAINT = "vouchers_code_key";

  private final VoucherRepository voucherRepository;

  @Override
  @Transactional(readOnly = true)
  public List<VoucherResponse> list(String organizationId, String eventId) {
    UUID orgId = requireOrganization(organizationId);
    Instant now = Instant.now();
    return voucherRepository
        .findByOrgIdAndEventIdOrderByCreatedAtDesc(orgId, requireEventId(eventId))
        .stream()
        .map(voucher -> toResponse(voucher, now))
        .toList();
  }

  @Override
  @Transactional
  public VoucherResponse create(
      String organizationId, UUID accountId, String eventId, CreateVoucherRequest request) {
    UUID orgId = requireOrganization(organizationId);
    String event = requireEventId(eventId);
    Instant now = Instant.now();

    Voucher voucher =
        Voucher.builder()
            .orgId(orgId)
            .eventId(event)
            .code(normalizeCode(request.getCode()))
            .sponsorType(Voucher.SponsorType.ORGANIZER)
            .discountType(request.discountTypeValue())
            .discountValue(request.getDiscountValue())
            .maxDiscountAmount(request.getMaxDiscountAmount())
            .validFrom(request.getValidFrom())
            .validUntil(request.getValidUntil())
            .maxUsage(request.getMaxUsage())
            .perAccountLimit(
                request.getPerAccountLimit() == null ? 1 : request.getPerAccountLimit())
            .minOrderAmount(request.getMinOrderAmount() == null ? 0 : request.getMinOrderAmount())
            .ticketTypeIds(normalizeIds(request.getTicketTypeIds()))
            .excludeAutomaticOffers(Boolean.TRUE.equals(request.getExcludeAutomaticOffers()))
            .status(Voucher.Status.DRAFT)
            .createdBy(accountId)
            .updatedBy(accountId)
            .build();
    validateDiscount(voucher);
    validatePeriod(voucher, now, true);
    if (voucherRepository.existsByCode(voucher.getCode())) {
      throw new BusinessException(ErrorCode.VOUCHER_CODE_TAKEN);
    }

    Voucher saved = save(voucher);
    log.info(
        "Account {} created voucher {} ({}) for event {}",
        accountId,
        saved.getId(),
        saved.getCode(),
        event);
    return toResponse(saved, now);
  }

  @Override
  @Transactional(readOnly = true)
  public VoucherResponse get(String organizationId, String eventId, String voucherId) {
    return toResponse(findOwned(organizationId, eventId, voucherId), Instant.now());
  }

  @Override
  @Transactional
  public VoucherResponse update(
      String organizationId,
      UUID accountId,
      String eventId,
      String voucherId,
      UpdateVoucherRequest request) {
    Voucher voucher = findOwned(organizationId, eventId, voucherId);
    Instant now = Instant.now();
    Instant previousUntil = voucher.getValidUntil();

    if (request.getCode() != null) {
      String code = normalizeCode(request.getCode());
      if (voucherRepository.existsByCodeAndIdNot(code, voucher.getId())) {
        throw new BusinessException(ErrorCode.VOUCHER_CODE_TAKEN);
      }
      voucher.setCode(code);
    }
    if (request.getDiscountType() != null) voucher.setDiscountType(request.discountTypeValue());
    if (request.getDiscountValue() != null) voucher.setDiscountValue(request.getDiscountValue());
    if (request.getMaxDiscountAmount() != null) {
      voucher.setMaxDiscountAmount(request.getMaxDiscountAmount());
    }
    if (request.getValidFrom() != null) voucher.setValidFrom(request.getValidFrom());
    if (request.getValidUntil() != null) voucher.setValidUntil(request.getValidUntil());
    if (request.getMaxUsage() != null) voucher.setMaxUsage(request.getMaxUsage().orElse(null));
    if (request.getPerAccountLimit() != null)
      voucher.setPerAccountLimit(request.getPerAccountLimit());
    if (request.getMinOrderAmount() != null) voucher.setMinOrderAmount(request.getMinOrderAmount());
    if (request.getTicketTypeIds() != null) {
      voucher.setTicketTypeIds(normalizeIds(request.getTicketTypeIds()));
    }
    if (request.getExcludeAutomaticOffers() != null) {
      voucher.setExcludeAutomaticOffers(request.getExcludeAutomaticOffers());
    }

    validateDiscount(voucher);
    // Fixing other fields of an expired voucher is allowed; only a new end date must lie ahead.
    validatePeriod(voucher, now, !voucher.getValidUntil().equals(previousUntil));
    if (voucher.getMaxUsage() != null && voucher.getMaxUsage() < voucher.getUsedCount()) {
      throw new BusinessException(
          ErrorCode.VOUCHER_LIMIT_INVALID,
          "maxUsage cannot be below the " + voucher.getUsedCount() + " uses so far");
    }
    voucher.setUpdatedBy(accountId);

    Voucher saved = save(voucher);
    log.info("Account {} updated voucher {}", accountId, saved.getId());
    return toResponse(saved, now);
  }

  @Override
  @Transactional
  public VoucherResponse pause(
      String organizationId, UUID accountId, String eventId, String voucherId) {
    Voucher voucher = findOwned(organizationId, eventId, voucherId);
    Instant now = Instant.now();
    if (voucher.getStatus() == Voucher.Status.PAUSED) {
      return toResponse(voucher, now);
    }
    if (voucher.getStatus() == Voucher.Status.DRAFT) {
      throw new BusinessException(
          ErrorCode.VOUCHER_STATUS_TRANSITION_INVALID, "A draft voucher cannot be paused");
    }
    if (isExpired(voucher, now)) {
      throw new BusinessException(
          ErrorCode.VOUCHER_STATUS_TRANSITION_INVALID, "An expired voucher cannot be paused");
    }
    return changeStatus(voucher, Voucher.Status.PAUSED, accountId, now);
  }

  @Override
  @Transactional
  public VoucherResponse activate(
      String organizationId, UUID accountId, String eventId, String voucherId) {
    Voucher voucher = findOwned(organizationId, eventId, voucherId);
    Instant now = Instant.now();
    if (voucher.getStatus() == Voucher.Status.ACTIVE) {
      return toResponse(voucher, now);
    }
    if (isExpired(voucher, now)) {
      throw new BusinessException(
          ErrorCode.VOUCHER_STATUS_TRANSITION_INVALID,
          "The voucher has expired; move validUntil forward before activating it");
    }
    if (isExhausted(voucher)) {
      throw new BusinessException(
          ErrorCode.VOUCHER_STATUS_TRANSITION_INVALID,
          "The voucher has no uses left; raise maxUsage before activating it");
    }
    return changeStatus(voucher, Voucher.Status.ACTIVE, accountId, now);
  }

  private VoucherResponse changeStatus(
      Voucher voucher, Voucher.Status status, UUID accountId, Instant now) {
    Voucher.Status previous = voucher.getStatus();
    voucher.setStatus(status);
    voucher.setUpdatedBy(accountId);
    Voucher saved = save(voucher);
    log.info(
        "Account {} moved voucher {} from {} to {}", accountId, saved.getId(), previous, status);
    return toResponse(saved, now);
  }

  /**
   * Saves and flushes so a code taken by a concurrent request surfaces here as a violation of the
   * unique constraint created with the table, instead of failing at commit.
   */
  private Voucher save(Voucher voucher) {
    try {
      return voucherRepository.saveAndFlush(voucher);
    } catch (DataIntegrityViolationException e) {
      String cause = String.valueOf(e.getMostSpecificCause().getMessage());
      if (cause.contains(CODE_UNIQUE_CONSTRAINT)) {
        throw new BusinessException(ErrorCode.VOUCHER_CODE_TAKEN);
      }
      throw e;
    }
  }

  private Voucher findOwned(String organizationId, String eventId, String voucherId) {
    UUID orgId = requireOrganization(organizationId);
    String event = requireEventId(eventId);
    UUID id;
    try {
      id = UUID.fromString(voucherId);
    } catch (IllegalArgumentException e) {
      throw new BusinessException(ErrorCode.VOUCHER_NOT_FOUND);
    }
    return voucherRepository
        .findByIdAndOrgIdAndEventId(id, orgId, event)
        .orElseThrow(() -> new BusinessException(ErrorCode.VOUCHER_NOT_FOUND));
  }

  private static void validateDiscount(Voucher voucher) {
    if (voucher.getDiscountType() == Voucher.DiscountType.PERCENTAGE) {
      if (voucher.getDiscountValue() > MAX_PERCENT) {
        throw new BusinessException(
            ErrorCode.VOUCHER_DISCOUNT_INVALID, "A percentage discount must be between 1 and 100");
      }
      // Business rule 1.2: a percentage voucher always has a cap to bound the budget.
      if (voucher.getMaxDiscountAmount() == null) {
        throw new BusinessException(
            ErrorCode.VOUCHER_DISCOUNT_INVALID,
            "maxDiscountAmount is required for a percentage discount");
      }
    } else {
      voucher.setMaxDiscountAmount(null);
    }
  }

  private static void validatePeriod(Voucher voucher, Instant now, boolean requireFutureEnd) {
    if (voucher.getValidFrom() == null || voucher.getValidUntil() == null) {
      throw new BusinessException(ErrorCode.VOUCHER_PERIOD_INVALID);
    }
    if (!voucher.getValidFrom().isBefore(voucher.getValidUntil())) {
      throw new BusinessException(
          ErrorCode.VOUCHER_PERIOD_INVALID, "validFrom must be before validUntil");
    }
    if (requireFutureEnd && !voucher.getValidUntil().isAfter(now)) {
      throw new BusinessException(
          ErrorCode.VOUCHER_PERIOD_INVALID, "validUntil must be in the future");
    }
  }

  private static VoucherResponse toResponse(Voucher voucher, Instant now) {
    return VoucherResponse.builder()
        .id(voucher.getId())
        .eventId(voucher.getEventId())
        .code(voucher.getCode())
        .sponsorType(voucher.getSponsorType())
        .discountType(voucher.getDiscountType())
        .discountValue(voucher.getDiscountValue())
        .maxDiscountAmount(voucher.getMaxDiscountAmount())
        .currency(CURRENCY)
        .validFrom(voucher.getValidFrom())
        .validUntil(voucher.getValidUntil())
        .maxUsage(voucher.getMaxUsage())
        .usedCount(voucher.getUsedCount())
        .perAccountLimit(voucher.getPerAccountLimit())
        .minOrderAmount(voucher.getMinOrderAmount())
        .scope(
            voucher.getTicketTypeIds().isEmpty()
                ? VoucherResponse.Scope.EVENT
                : VoucherResponse.Scope.TICKET_TYPES)
        .ticketTypeIds(List.copyOf(voucher.getTicketTypeIds()))
        .excludeAutomaticOffers(voucher.isExcludeAutomaticOffers())
        .status(displayStatus(voucher, now))
        .createdAt(voucher.getCreatedAt())
        .updatedAt(voucher.getUpdatedAt())
        .build();
  }

  /**
   * Draft stays draft; otherwise expiry wins over exhaustion, which wins over the stored status.
   */
  private static VoucherResponse.Status displayStatus(Voucher voucher, Instant now) {
    if (voucher.getStatus() == Voucher.Status.DRAFT) return VoucherResponse.Status.DRAFT;
    if (isExpired(voucher, now)) return VoucherResponse.Status.EXPIRED;
    if (isExhausted(voucher)) return VoucherResponse.Status.EXHAUSTED;
    return voucher.getStatus() == Voucher.Status.ACTIVE
        ? VoucherResponse.Status.ACTIVE
        : VoucherResponse.Status.PAUSED;
  }

  private static boolean isExpired(Voucher voucher, Instant now) {
    return voucher.getValidUntil() != null && !voucher.getValidUntil().isAfter(now);
  }

  private static boolean isExhausted(Voucher voucher) {
    return voucher.getMaxUsage() != null && voucher.getUsedCount() >= voucher.getMaxUsage();
  }

  /** The gateway sets the header from the JWT; absence means no active organization. */
  private static UUID requireOrganization(String organizationId) {
    try {
      return UUID.fromString(organizationId);
    } catch (IllegalArgumentException | NullPointerException e) {
      throw new ForbiddenException("No active organization for the current account");
    }
  }

  private static String requireEventId(String eventId) {
    if (eventId == null || !OBJECT_ID.matcher(eventId).matches()) {
      throw new BusinessException(ErrorCode.VOUCHER_EVENT_ID_INVALID);
    }
    return eventId.toLowerCase(Locale.ROOT);
  }

  private static String normalizeCode(String code) {
    return code.trim().toUpperCase(Locale.ROOT);
  }

  /** Lower-cases and removes duplicates while keeping the order the organizer chose. */
  private static List<String> normalizeIds(List<String> ids) {
    if (ids == null) return new ArrayList<>();
    LinkedHashSet<String> unique = new LinkedHashSet<>();
    ids.forEach(id -> unique.add(id.toLowerCase(Locale.ROOT)));
    return new ArrayList<>(unique);
  }
}
