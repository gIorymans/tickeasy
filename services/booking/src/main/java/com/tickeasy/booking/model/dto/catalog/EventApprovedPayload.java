package com.tickeasy.booking.model.dto.catalog;

import com.tickeasy.common.enums.DiscountType;
import com.tickeasy.common.enums.EventSessionStatus;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.enums.FeeSource;
import com.tickeasy.common.enums.PriceTierType;
import com.tickeasy.common.enums.RefundPolicyType;
import com.tickeasy.common.enums.SeatType;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

/**
 * Payload of {@code EVENT_APPROVED} v1, see
 * libs/tickeasy-contracts/event-contracts/schemas/event-lifecycle/event-approved.v1.schema.json. It
 * is a full snapshot of what Booking sells, so reservations never call Catalog.
 */
public record EventApprovedPayload(
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String catalogEventId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String orgId,
    @Pattern(regexp = Patterns.OBJECT_ID, message = "VALIDATION_ERROR") String categoryId,
    @NotBlank(message = "VALIDATION_ERROR") @Size(max = 255, message = "VALIDATION_ERROR")
        String slug,
    @NotNull(message = "VALIDATION_ERROR") @Valid LocalizedText name,
    @NotNull(message = "VALIDATION_ERROR") EventStatus status,
    @NotNull(message = "VALIDATION_ERROR") Instant saleStartAt,
    @NotNull(message = "VALIDATION_ERROR") Instant saleEndAt,
    @NotNull(message = "VALIDATION_ERROR") Instant approvedAt,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long revision,
    @NotNull(message = "VALIDATION_ERROR")
        @Min(value = 0, message = "VALIDATION_ERROR")
        @Max(value = 10000, message = "VALIDATION_ERROR")
        Integer feeRateBp,
    FeeSource feeSource,
    @NotBlank(message = "VALIDATION_ERROR") @Pattern(regexp = "^VND$", message = "VALIDATION_ERROR")
        String currency,
    @NotNull(message = "VALIDATION_ERROR") Boolean salesPaused,
    @Valid LocalizedText venueName,
    @Valid LocalizedText venueAddress,
    @Valid VenueLocation venueLocation,
    @Valid LocalizedText cityName,
    @NotNull(message = "VALIDATION_ERROR") @Valid SalesPolicy salesPolicy,
    @NotNull(message = "VALIDATION_ERROR") @Valid RefundPolicy refundPolicy,
    @NotEmpty(message = "VALIDATION_ERROR")
        List<@NotNull(message = "VALIDATION_ERROR") @Valid TicketType> ticketTypes,
    @NotEmpty(message = "VALIDATION_ERROR")
        List<@NotNull(message = "VALIDATION_ERROR") @Valid Session> sessions) {

  public record LocalizedText(
      @NotBlank(message = "VALIDATION_ERROR") @Size(max = 500, message = "VALIDATION_ERROR")
          String vi,
      @Size(max = 500, message = "VALIDATION_ERROR") String en) {}

  public record VenueLocation(
      @NotNull(message = "VALIDATION_ERROR")
          @DecimalMin(value = "-90", message = "VALIDATION_ERROR")
          @DecimalMax(value = "90", message = "VALIDATION_ERROR")
          Double lat,
      @NotNull(message = "VALIDATION_ERROR")
          @DecimalMin(value = "-180", message = "VALIDATION_ERROR")
          @DecimalMax(value = "180", message = "VALIDATION_ERROR")
          Double lng) {}

  public record SalesPolicy(
      @Min(value = 1, message = "VALIDATION_ERROR") Integer maxTicketsPerAccount,
      @NotNull(message = "VALIDATION_ERROR") Boolean waitingRoomEnabled,
      @NotNull(message = "VALIDATION_ERROR") Boolean recipientIdentityRequired) {}

  public record RefundPolicy(
      @NotNull(message = "VALIDATION_ERROR") RefundPolicyType type,
      @NotBlank(message = "VALIDATION_ERROR") String version,
      @NotBlank(message = "VALIDATION_ERROR") String configVersion,
      @NotNull(message = "VALIDATION_ERROR")
          List<@NotNull(message = "VALIDATION_ERROR") @Valid RefundTier> tiers) {}

  public record RefundTier(
      @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
          Integer minHoursBeforeSession,
      @NotNull(message = "VALIDATION_ERROR")
          @Min(value = 0, message = "VALIDATION_ERROR")
          @Max(value = 10000, message = "VALIDATION_ERROR")
          Integer refundRateBp) {}

  public record TicketType(
      @NotBlank(message = "VALIDATION_ERROR")
          @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
          String ticketTypeId,
      @NotNull(message = "VALIDATION_ERROR") @Valid LocalizedText name,
      @NotNull(message = "VALIDATION_ERROR") SeatType seatType,
      @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
          Long price,
      @NotNull(message = "VALIDATION_ERROR") @Min(value = 1, message = "VALIDATION_ERROR")
          Integer totalQuantity,
      @NotNull(message = "VALIDATION_ERROR") @Min(value = 1, message = "VALIDATION_ERROR")
          Integer maxPerOrder,
      @NotNull(message = "VALIDATION_ERROR") Instant saleStartAt,
      @NotNull(message = "VALIDATION_ERROR") Instant saleEndAt,
      @NotNull(message = "VALIDATION_ERROR")
          List<@NotBlank(message = "VALIDATION_ERROR") String> zoneIds,
      @NotNull(message = "VALIDATION_ERROR")
          List<@NotNull(message = "VALIDATION_ERROR") @Valid PriceTier> priceTiers,
      @NotNull(message = "VALIDATION_ERROR")
          List<@NotNull(message = "VALIDATION_ERROR") @Valid GroupDiscount> groupDiscounts) {}

  public record PriceTier(
      @NotBlank(message = "VALIDATION_ERROR")
          @Pattern(regexp = Patterns.OBJECT_ID, message = "VALIDATION_ERROR")
          String priceTierId,
      @NotNull(message = "VALIDATION_ERROR") PriceTierType type,
      @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
          Long price,
      Instant startsAt,
      Instant endsAt,
      @Min(value = 1, message = "VALIDATION_ERROR") Integer quantity) {}

  public record GroupDiscount(
      @NotBlank(message = "VALIDATION_ERROR")
          @Pattern(regexp = Patterns.OBJECT_ID, message = "VALIDATION_ERROR")
          String groupDiscountId,
      @NotNull(message = "VALIDATION_ERROR") @Min(value = 2, message = "VALIDATION_ERROR")
          Integer minQuantity,
      @NotNull(message = "VALIDATION_ERROR") DiscountType discountType,
      @Min(value = 1, message = "VALIDATION_ERROR")
          @Max(value = 10000, message = "VALIDATION_ERROR")
          Integer discountRateBp,
      @Min(value = 1, message = "VALIDATION_ERROR") Long discountAmount) {}

  public record Session(
      @NotBlank(message = "VALIDATION_ERROR")
          @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
          String sessionId,
      @NotNull(message = "VALIDATION_ERROR") @Min(value = 1, message = "VALIDATION_ERROR")
          Integer sessionNo,
      @NotNull(message = "VALIDATION_ERROR") Instant startsAt,
      @NotNull(message = "VALIDATION_ERROR") Instant endsAt,
      Instant checkinOpensAt,
      Instant checkinClosesAt,
      @NotNull(message = "VALIDATION_ERROR") EventSessionStatus status,
      @Pattern(regexp = Patterns.OBJECT_ID, message = "VALIDATION_ERROR") String seatMapId,
      @NotNull(message = "VALIDATION_ERROR")
          List<@NotNull(message = "VALIDATION_ERROR") @Valid Zone> zones,
      @NotNull(message = "VALIDATION_ERROR")
          List<@NotNull(message = "VALIDATION_ERROR") @Valid Seat> seats) {}

  public record Zone(
      @NotBlank(message = "VALIDATION_ERROR") @Size(max = 100, message = "VALIDATION_ERROR")
          String zoneId,
      @NotBlank(message = "VALIDATION_ERROR") String name,
      @Size(max = 50, message = "VALIDATION_ERROR") String color,
      @NotBlank(message = "VALIDATION_ERROR")
          @Pattern(regexp = "^(SEATED|GA)$", message = "VALIDATION_ERROR")
          String type,
      @Min(value = 0, message = "VALIDATION_ERROR") Integer capacity) {}

  public record Seat(
      @NotBlank(message = "VALIDATION_ERROR")
          @Pattern(regexp = Patterns.OBJECT_ID, message = "VALIDATION_ERROR")
          String seatId,
      @NotBlank(message = "VALIDATION_ERROR") @Size(max = 100, message = "VALIDATION_ERROR")
          String zoneId,
      @Size(max = 20, message = "VALIDATION_ERROR") String row,
      Integer col,
      @NotBlank(message = "VALIDATION_ERROR") @Size(max = 50, message = "VALIDATION_ERROR")
          String label,
      Integer x,
      Integer y) {}
}
