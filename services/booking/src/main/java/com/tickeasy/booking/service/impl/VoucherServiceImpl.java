package com.tickeasy.booking.service.impl;

import com.tickeasy.booking.model.dto.voucher.CreateVoucherRequest;
import com.tickeasy.booking.model.dto.voucher.UpdateVoucherRequest;
import com.tickeasy.booking.model.dto.voucher.VoucherResponse;
import com.tickeasy.booking.model.entity.Voucher;
import com.tickeasy.booking.model.mapper.VoucherMapper;
import com.tickeasy.booking.repository.VoucherRepository;
import com.tickeasy.booking.service.VoucherService;
import com.tickeasy.booking.service.support.VoucherRules;
import com.tickeasy.common.enums.VoucherStatus;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ForbiddenException;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
public class VoucherServiceImpl implements VoucherService {

  private final VoucherRepository voucherRepository;
  private final VoucherMapper voucherMapper;

  @Override
  @Transactional(readOnly = true)
  public List<VoucherResponse> list(String organizationId, String eventId) {
    UUID orgId = requireOrganization(organizationId);
    Instant now = Instant.now();
    return voucherRepository
        .findByOrgIdAndEventIdOrderByCreatedAtDesc(orgId, VoucherRules.requireEventId(eventId))
        .stream()
        .map(voucher -> voucherMapper.toOrganizerResponse(voucher, now))
        .toList();
  }

  @Override
  @Transactional
  public VoucherResponse create(
      String organizationId, UUID accountId, String eventId, CreateVoucherRequest request) {
    UUID orgId = requireOrganization(organizationId);
    UUID event = VoucherRules.requireEventId(eventId);
    Instant now = Instant.now();

    Voucher voucher =
        Voucher.builder()
            .orgId(orgId)
            .eventId(event)
            .code(VoucherRules.normalizeCode(request.getCode()))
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
            .ticketTypeIds(VoucherRules.normalizeTicketTypeIds(request.getTicketTypeIds()))
            .excludeAutomaticOffers(Boolean.TRUE.equals(request.getExcludeAutomaticOffers()))
            .status(VoucherStatus.DRAFT)
            .build();
    voucher.setCreatedBy(accountId);
    voucher.setUpdatedBy(accountId);
    VoucherRules.validateDiscount(voucher);
    VoucherRules.validatePeriod(voucher, now, true);
    VoucherRules.ensureCodeAvailable(voucherRepository, voucher.getCode(), null);

    Voucher saved = VoucherRules.save(voucherRepository, voucher);
    log.info(
        "Account {} created voucher {} ({}) for event {}",
        accountId,
        saved.getId(),
        saved.getCode(),
        event);
    return voucherMapper.toOrganizerResponse(saved, now);
  }

  @Override
  @Transactional(readOnly = true)
  public VoucherResponse get(String organizationId, String eventId, String voucherId) {
    return voucherMapper.toOrganizerResponse(
        findOwned(organizationId, eventId, voucherId), Instant.now());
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
      String code = VoucherRules.normalizeCode(request.getCode());
      VoucherRules.ensureCodeAvailable(voucherRepository, code, voucher.getId());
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
      voucher.setTicketTypeIds(VoucherRules.normalizeTicketTypeIds(request.getTicketTypeIds()));
    }
    if (request.getExcludeAutomaticOffers() != null) {
      voucher.setExcludeAutomaticOffers(request.getExcludeAutomaticOffers());
    }

    VoucherRules.validateDiscount(voucher);
    VoucherRules.validatePeriod(voucher, now, !voucher.getValidUntil().equals(previousUntil));
    VoucherRules.validateUsageLimit(voucher);
    voucher.setUpdatedBy(accountId);

    Voucher saved = VoucherRules.save(voucherRepository, voucher);
    log.info("Account {} updated voucher {}", accountId, saved.getId());
    return voucherMapper.toOrganizerResponse(saved, now);
  }

  @Override
  @Transactional
  public VoucherResponse pause(
      String organizationId, UUID accountId, String eventId, String voucherId) {
    Voucher voucher = findOwned(organizationId, eventId, voucherId);
    Instant now = Instant.now();
    VoucherStatus previous = voucher.getStatus();
    if (!VoucherRules.pause(voucher, now)) {
      return voucherMapper.toOrganizerResponse(voucher, now);
    }
    return saveStatus(voucher, previous, accountId, now);
  }

  @Override
  @Transactional
  public VoucherResponse activate(
      String organizationId, UUID accountId, String eventId, String voucherId) {
    Voucher voucher = findOwned(organizationId, eventId, voucherId);
    Instant now = Instant.now();
    VoucherStatus previous = voucher.getStatus();
    if (!VoucherRules.activate(voucher, now)) {
      return voucherMapper.toOrganizerResponse(voucher, now);
    }
    return saveStatus(voucher, previous, accountId, now);
  }

  private VoucherResponse saveStatus(
      Voucher voucher, VoucherStatus previous, UUID accountId, Instant now) {
    voucher.setUpdatedBy(accountId);
    Voucher saved = VoucherRules.save(voucherRepository, voucher);
    log.info(
        "Account {} moved voucher {} from {} to {}",
        accountId,
        saved.getId(),
        previous,
        saved.getStatus());
    return voucherMapper.toOrganizerResponse(saved, now);
  }

  private Voucher findOwned(String organizationId, String eventId, String voucherId) {
    UUID orgId = requireOrganization(organizationId);
    UUID event = VoucherRules.requireEventId(eventId);
    UUID id = VoucherRules.parseVoucherId(voucherId);
    return voucherRepository
        .findByIdAndOrgIdAndEventId(id, orgId, event)
        .orElseThrow(() -> new BusinessException(ErrorCode.VOUCHER_NOT_FOUND));
  }

  /** The gateway sets the header from the JWT; absence means no active organization. */
  private static UUID requireOrganization(String organizationId) {
    try {
      return UUID.fromString(organizationId);
    } catch (IllegalArgumentException | NullPointerException e) {
      throw new ForbiddenException("No active organization for the current account");
    }
  }
}
