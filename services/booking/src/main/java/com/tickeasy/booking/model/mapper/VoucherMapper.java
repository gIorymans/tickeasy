package com.tickeasy.booking.model.mapper;

import com.tickeasy.booking.model.dto.voucher.PlatformVoucherResponse;
import com.tickeasy.booking.model.dto.voucher.VoucherResponse;
import com.tickeasy.booking.model.dto.voucher.VoucherUsageResponse;
import com.tickeasy.booking.model.entity.Voucher;
import com.tickeasy.booking.model.entity.VoucherUsage;
import com.tickeasy.booking.service.support.VoucherRules;
import java.time.Instant;
import java.util.List;
import org.springframework.stereotype.Component;

/** Maps voucher entities to the organizer and admin API representations. */
@Component
public class VoucherMapper {

  public VoucherResponse toOrganizerResponse(Voucher voucher, Instant now) {
    return VoucherResponse.builder()
        .id(voucher.getId())
        .eventId(voucher.getEventId())
        .code(voucher.getCode())
        .sponsorType(voucher.getSponsorType())
        .discountType(voucher.getDiscountType())
        .discountValue(voucher.getDiscountValue())
        .maxDiscountAmount(voucher.getMaxDiscountAmount())
        .currency(VoucherRules.CURRENCY)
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
        .status(VoucherRules.displayStatus(voucher, now))
        .createdAt(voucher.getCreatedAt())
        .updatedAt(voucher.getUpdatedAt())
        .build();
  }

  /**
   * @param budgetSpent discount Tickeasy has paid through the voucher so far, VND
   */
  public PlatformVoucherResponse toPlatformResponse(
      Voucher voucher, long budgetSpent, Instant now) {
    return PlatformVoucherResponse.builder()
        .id(voucher.getId())
        .code(voucher.getCode())
        .sponsorType(voucher.getSponsorType())
        .discountType(voucher.getDiscountType())
        .discountValue(voucher.getDiscountValue())
        .maxDiscountAmount(voucher.getMaxDiscountAmount())
        .currency(VoucherRules.CURRENCY)
        .targetType(voucher.getTargetType())
        .targetIds(List.copyOf(voucher.getTargetIds()))
        .validFrom(voucher.getValidFrom())
        .validUntil(voucher.getValidUntil())
        .maxUsage(voucher.getMaxUsage())
        .usedCount(voucher.getUsedCount())
        .perAccountLimit(voucher.getPerAccountLimit())
        .minOrderAmount(voucher.getMinOrderAmount())
        .status(VoucherRules.displayStatus(voucher, now))
        .budgetSpent(budgetSpent)
        .createdBy(voucher.getCreatedBy())
        .updatedBy(voucher.getUpdatedBy())
        .createdAt(voucher.getCreatedAt())
        .updatedAt(voucher.getUpdatedAt())
        .build();
  }

  public VoucherUsageResponse toUsageResponse(VoucherUsage usage) {
    return VoucherUsageResponse.builder()
        .id(usage.getId())
        .orderId(usage.getOrderId())
        .accountId(usage.getAccountId())
        .discountAmount(usage.getDiscountAmount())
        .currency(VoucherRules.CURRENCY)
        .sponsorType(usage.getSponsorType())
        .usedAt(usage.getUsedAt())
        .build();
  }
}
