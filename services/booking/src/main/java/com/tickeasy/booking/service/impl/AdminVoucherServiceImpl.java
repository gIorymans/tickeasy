package com.tickeasy.booking.service.impl;

import com.tickeasy.booking.model.dto.voucher.CreatePlatformVoucherRequest;
import com.tickeasy.booking.model.dto.voucher.PlatformVoucherResponse;
import com.tickeasy.booking.model.dto.voucher.UpdatePlatformVoucherRequest;
import com.tickeasy.booking.model.dto.voucher.VoucherUsageResponse;
import com.tickeasy.booking.model.entity.Voucher;
import com.tickeasy.booking.model.entity.VoucherUsage;
import com.tickeasy.booking.model.mapper.VoucherMapper;
import com.tickeasy.booking.repository.VoucherRepository;
import com.tickeasy.booking.repository.VoucherSpecifications;
import com.tickeasy.booking.repository.VoucherSpendView;
import com.tickeasy.booking.repository.VoucherUsageRepository;
import com.tickeasy.booking.service.AdminVoucherService;
import com.tickeasy.booking.service.support.VoucherRules;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.dto.SortablePageRequest;
import com.tickeasy.common.enums.VoucherStatus;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.jpa.PageMapper;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
public class AdminVoucherServiceImpl implements AdminVoucherService {

  /** API sort names of the voucher list mapped to entity properties. */
  private static final Map<String, String> VOUCHER_SORTS =
      Map.of(
          "createdAt", "createdAt",
          "code", "code",
          "validFrom", "validFrom",
          "validUntil", "validUntil",
          "usedCount", "usedCount");

  /** {@code createdAt}, the default of the common page request, means the time of use here. */
  private static final Map<String, String> USAGE_SORTS =
      Map.of("createdAt", "usedAt", "usedAt", "usedAt", "discountAmount", "discountAmount");

  private static final String ID = "id";

  private final VoucherRepository voucherRepository;
  private final VoucherUsageRepository voucherUsageRepository;
  private final VoucherMapper voucherMapper;

  @Override
  @Transactional(readOnly = true)
  public PageResponse<PlatformVoucherResponse> list(
      String status, String keyword, String targetType, SortablePageRequest pageRequest) {
    Instant now = Instant.now();
    Specification<Voucher> spec = VoucherSpecifications.sponsoredBy(Voucher.SponsorType.PLATFORM);
    if (status != null && !status.isBlank()) {
      spec = spec.and(VoucherSpecifications.hasStatus(parseStatus(status), now));
    }
    if (keyword != null && !keyword.isBlank()) {
      spec = spec.and(VoucherSpecifications.codeContains(keyword));
    }
    if (targetType != null && !targetType.isBlank()) {
      spec = spec.and(VoucherSpecifications.targetType(parseTargetType(targetType)));
    }

    Page<Voucher> page =
        voucherRepository.findAll(spec, PageMapper.toPageable(pageRequest, VOUCHER_SORTS, ID));
    Map<UUID, Long> spent = budgetSpent(page.getContent().stream().map(Voucher::getId).toList());
    List<PlatformVoucherResponse> content =
        page.getContent().stream()
            .map(
                voucher ->
                    voucherMapper.toPlatformResponse(
                        voucher, spent.getOrDefault(voucher.getId(), 0L), now))
            .toList();
    return PageMapper.toPageResponse(page, content);
  }

  @Override
  @Transactional
  public PlatformVoucherResponse create(UUID accountId, CreatePlatformVoucherRequest request) {
    Instant now = Instant.now();
    Voucher voucher =
        Voucher.builder()
            .code(VoucherRules.normalizeCode(request.getCode()))
            .sponsorType(Voucher.SponsorType.PLATFORM)
            .discountType(request.discountTypeValue())
            .discountValue(request.getDiscountValue())
            .maxDiscountAmount(request.getMaxDiscountAmount())
            .targetType(request.targetTypeValue())
            .targetIds(VoucherRules.normalizeIds(request.getTargetIds()))
            .validFrom(request.getValidFrom())
            .validUntil(request.getValidUntil())
            .maxUsage(request.getMaxUsage())
            .perAccountLimit(
                request.getPerAccountLimit() == null ? 1 : request.getPerAccountLimit())
            .minOrderAmount(request.getMinOrderAmount() == null ? 0 : request.getMinOrderAmount())
            .status(VoucherStatus.DRAFT)
            .build();
    voucher.setCreatedBy(accountId);
    voucher.setUpdatedBy(accountId);
    VoucherRules.validateDiscount(voucher);
    validateTarget(voucher);
    VoucherRules.validatePeriod(voucher, now, true);
    VoucherRules.ensureCodeAvailable(voucherRepository, voucher.getCode(), null);

    Voucher saved = VoucherRules.save(voucherRepository, voucher);
    log.info(
        "Admin {} created platform voucher {} ({})", accountId, saved.getId(), saved.getCode());
    return voucherMapper.toPlatformResponse(saved, 0, now);
  }

  @Override
  @Transactional(readOnly = true)
  public PlatformVoucherResponse get(String voucherId) {
    return toResponse(findPlatform(voucherId), Instant.now());
  }

  @Override
  @Transactional
  public PlatformVoucherResponse update(
      UUID accountId, String voucherId, UpdatePlatformVoucherRequest request) {
    Voucher voucher = findPlatform(voucherId);
    Instant now = Instant.now();
    Instant previousUntil = voucher.getValidUntil();

    if (request.getCode() != null) {
      String code = VoucherRules.normalizeCode(request.getCode());
      if (!code.equals(voucher.getCode())) {
        // Buyers may already have the code from a campaign once it is published.
        if (voucher.getStatus() != VoucherStatus.DRAFT) {
          throw new BusinessException(ErrorCode.VOUCHER_CODE_LOCKED);
        }
        VoucherRules.ensureCodeAvailable(voucherRepository, code, voucher.getId());
        voucher.setCode(code);
      }
    }
    if (request.getDiscountType() != null) voucher.setDiscountType(request.discountTypeValue());
    if (request.getDiscountValue() != null) voucher.setDiscountValue(request.getDiscountValue());
    if (request.getMaxDiscountAmount() != null) {
      voucher.setMaxDiscountAmount(request.getMaxDiscountAmount());
    }
    if (request.getTargetType() != null) voucher.setTargetType(request.targetTypeValue());
    if (request.getTargetIds() != null) {
      voucher.setTargetIds(VoucherRules.normalizeIds(request.getTargetIds()));
    }
    if (request.getValidFrom() != null) voucher.setValidFrom(request.getValidFrom());
    if (request.getValidUntil() != null) voucher.setValidUntil(request.getValidUntil());
    if (request.getMaxUsage() != null) voucher.setMaxUsage(request.getMaxUsage());
    if (request.getPerAccountLimit() != null) {
      voucher.setPerAccountLimit(request.getPerAccountLimit());
    }
    if (request.getMinOrderAmount() != null) voucher.setMinOrderAmount(request.getMinOrderAmount());

    VoucherRules.validateDiscount(voucher);
    validateTarget(voucher);
    // Fixing other fields of an expired voucher is allowed; only a new end date must lie ahead.
    VoucherRules.validatePeriod(voucher, now, !voucher.getValidUntil().equals(previousUntil));
    VoucherRules.validateUsageLimit(voucher);
    voucher.setUpdatedBy(accountId);

    Voucher saved = VoucherRules.save(voucherRepository, voucher);
    log.info("Admin {} updated platform voucher {}", accountId, saved.getId());
    return toResponse(saved, now);
  }

  @Override
  @Transactional
  public PlatformVoucherResponse pause(UUID accountId, String voucherId) {
    Voucher voucher = findPlatform(voucherId);
    Instant now = Instant.now();
    VoucherStatus previous = voucher.getStatus();
    if (!VoucherRules.pause(voucher, now)) {
      return toResponse(voucher, now);
    }
    return saveStatus(voucher, previous, accountId, now);
  }

  @Override
  @Transactional
  public PlatformVoucherResponse activate(UUID accountId, String voucherId) {
    Voucher voucher = findPlatform(voucherId);
    Instant now = Instant.now();
    VoucherStatus previous = voucher.getStatus();
    if (!VoucherRules.activate(voucher, now)) {
      return toResponse(voucher, now);
    }
    return saveStatus(voucher, previous, accountId, now);
  }

  @Override
  @Transactional(readOnly = true)
  public PageResponse<VoucherUsageResponse> listUsages(
      String voucherId, SortablePageRequest pageRequest) {
    Voucher voucher = findPlatform(voucherId);
    Page<VoucherUsage> page =
        voucherUsageRepository.findByVoucherId(
            voucher.getId(), PageMapper.toPageable(pageRequest, USAGE_SORTS, ID));
    return PageMapper.toPageResponse(page, voucherMapper::toUsageResponse);
  }

  private PlatformVoucherResponse saveStatus(
      Voucher voucher, VoucherStatus previous, UUID accountId, Instant now) {
    voucher.setUpdatedBy(accountId);
    Voucher saved = VoucherRules.save(voucherRepository, voucher);
    log.info(
        "Admin {} moved platform voucher {} from {} to {}",
        accountId,
        saved.getId(),
        previous,
        saved.getStatus());
    return toResponse(saved, now);
  }

  private PlatformVoucherResponse toResponse(Voucher voucher, Instant now) {
    long spent = budgetSpent(List.of(voucher.getId())).getOrDefault(voucher.getId(), 0L);
    return voucherMapper.toPlatformResponse(voucher, spent, now);
  }

  /** One grouped query for the whole page instead of one sum per voucher. */
  private Map<UUID, Long> budgetSpent(List<UUID> voucherIds) {
    if (voucherIds.isEmpty()) {
      return Map.of();
    }
    return voucherUsageRepository.sumDiscountByVoucherIds(voucherIds).stream()
        .collect(Collectors.toMap(VoucherSpendView::getVoucherId, VoucherSpendView::getTotal));
  }

  private Voucher findPlatform(String voucherId) {
    return voucherRepository
        .findByIdAndSponsorType(
            VoucherRules.parseVoucherId(voucherId), Voucher.SponsorType.PLATFORM)
        .orElseThrow(() -> new BusinessException(ErrorCode.VOUCHER_NOT_FOUND));
  }

  /**
   * {@code ALL} takes no ids; {@code CATEGORY} needs at least one category ObjectId and {@code
   * EVENT} at least one event UUID.
   */
  private static void validateTarget(Voucher voucher) {
    boolean all = voucher.getTargetType() == Voucher.TargetType.ALL;
    if (all && !voucher.getTargetIds().isEmpty()) {
      throw new BusinessException(
          ErrorCode.VOUCHER_TARGET_INVALID, "targetIds must be empty when targetType is ALL");
    }
    if (!all && voucher.getTargetIds().isEmpty()) {
      throw new BusinessException(
          ErrorCode.VOUCHER_TARGET_INVALID,
          "targetIds must list at least one id when targetType is " + voucher.getTargetType());
    }
    VoucherRules.requireTargetIdFormat(voucher.getTargetType(), voucher.getTargetIds());
  }

  private static VoucherStatus parseStatus(String status) {
    try {
      return VoucherStatus.valueOf(status.trim().toUpperCase(Locale.ROOT));
    } catch (IllegalArgumentException e) {
      throw new BusinessException(ErrorCode.VOUCHER_STATUS_INVALID);
    }
  }

  private static Voucher.TargetType parseTargetType(String targetType) {
    try {
      return Voucher.TargetType.valueOf(targetType.trim().toUpperCase(Locale.ROOT));
    } catch (IllegalArgumentException e) {
      throw new BusinessException(ErrorCode.VOUCHER_TARGET_INVALID);
    }
  }
}
