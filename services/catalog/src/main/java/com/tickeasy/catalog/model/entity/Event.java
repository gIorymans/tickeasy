package com.tickeasy.catalog.model.entity;

import com.tickeasy.common.enums.DiscountType;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.enums.FeeSource;
import com.tickeasy.common.enums.PriceTierType;
import com.tickeasy.common.enums.RefundPolicyType;
import com.tickeasy.common.enums.SeatType;
import com.tickeasy.common.enums.UserRole;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.bson.types.ObjectId;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.Id;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;

@Document(collection = "events")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Event {

  public enum ApprovalStatus {
    PENDING,
    IN_REVIEW,
    APPROVED,
    REJECTED
  }

  @Id private UUID id;

  @Field("orgId")
  private UUID orgId;

  @Field("categoryId")
  private ObjectId categoryId;

  @Indexed(unique = true)
  @Field("slug")
  private String slug;

  @Field("name")
  private Category.LocalizedString name;

  /**
   * Language the organizer writes the content in ({@code vi} or {@code en}); the other language is
   * an optional translation. {@code null} on events created before this field means {@code vi}.
   */
  @Field("contentLocale")
  private String contentLocale;

  @Field("venue")
  private Venue venue;

  @Field("description")
  private Category.LocalizedString description;

  @Field("bannerUrl")
  private String bannerUrl;

  @Field("seatMapTemplateId")
  private ObjectId seatMapTemplateId;

  @Field("saleStartAt")
  private Instant saleStartAt;

  @Field("saleEndAt")
  private Instant saleEndAt;

  @Field("status")
  private EventStatus status;

  @Field("isSalePaused")
  @Builder.Default
  private boolean isSalePaused = false;

  @Field("pausedBy")
  private UUID pausedBy;

  @Field("pausedByRole")
  private UserRole pausedByRole;

  @Field("pauseReason")
  private String pauseReason;

  /** Organization suspension that paused this event; set only for suspension-driven pauses. */
  @Field("pausedBySuspensionId")
  private UUID pausedBySuspensionId;

  @Field("contentRemoval")
  private ContentRemovalInfo contentRemoval;

  @Field("pausedAt")
  private Instant pausedAt;

  @Field("isFeatured")
  @Builder.Default
  private boolean isFeatured = false;

  /** Lowest ticket price in VND (smallest unit). */
  @Field("minPrice")
  private Long minPrice;

  /** Highest ticket price in VND (smallest unit). */
  @Field("maxPrice")
  private Long maxPrice;

  /** Platform fee rate locked at first approval, in basis points. */
  @Field("feeRateBp")
  private Integer feeRateBp;

  @Field("feeSource")
  private FeeSource feeSource;

  @Field("feeLockedAt")
  private Instant feeLockedAt;

  @Field("firstApprovedAt")
  private Instant firstApprovedAt;

  @Field("rules")
  private Category.LocalizedString rules;

  @Field("refundPolicy")
  private RefundPolicy refundPolicy;

  @Field("salesPolicy")
  private SalesPolicy salesPolicy;

  @Field("faqs")
  private List<Faq> faqs;

  /** General admission zones of this event, added to or overriding those of its template. */
  @Field("customZones")
  private List<CustomZone> customZones;

  @Field("ticketClasses")
  private List<TicketClass> ticketClasses;

  @Field("approval")
  private ApprovalInfo approval;

  @Field("cancellation")
  private CancellationInfo cancellation;

  @Field("createdBy")
  private UUID createdBy;

  @Field("deletedAt")
  private Instant deletedAt;

  @Field("revision")
  private Long revision;

  @CreatedDate
  @Field("createdAt")
  private Instant createdAt;

  @LastModifiedDate
  @Field("updatedAt")
  private Instant updatedAt;

  // ---- Embedded Objects ----

  @Getter
  @Setter
  @NoArgsConstructor
  @AllArgsConstructor
  @Builder
  public static class Venue {

    @Field("name")
    private Category.LocalizedString name;

    @Field("city")
    private City city;

    @Field("address")
    private Category.LocalizedString address;

    @Field("location")
    private GeoPoint location;

    @Field("maxCapacity")
    private Integer maxCapacity;
  }

  @Getter
  @Setter
  @NoArgsConstructor
  @AllArgsConstructor
  @Builder
  public static class City {

    @Field("code")
    private String code;

    @Field("name")
    private Category.LocalizedString name;
  }

  @Getter
  @Setter
  @NoArgsConstructor
  @AllArgsConstructor
  @Builder
  public static class GeoPoint {

    @Field("type")
    @Builder.Default
    private String type = "Point";

    /** [longitude, latitude] */
    @Field("coordinates")
    private List<Double> coordinates;
  }

  @Getter
  @Setter
  @NoArgsConstructor
  @AllArgsConstructor
  @Builder
  public static class RefundPolicy {

    @Field("type")
    private RefundPolicyType type;

    @Field("version")
    private String version;

    @Field("configVersion")
    private String configVersion;

    @Field("description")
    private Category.LocalizedString description;

    @Field("tiers")
    private List<RefundTier> tiers;
  }

  @Getter
  @Setter
  @NoArgsConstructor
  @AllArgsConstructor
  @Builder
  public static class RefundTier {

    @Field("minHoursBeforeSession")
    private Integer minHoursBeforeSession;

    @Field("refundRateBp")
    private Integer refundRateBp;
  }

  @Getter
  @Setter
  @NoArgsConstructor
  @AllArgsConstructor
  @Builder
  public static class Faq {

    @Field("question")
    private Category.LocalizedString question;

    @Field("answer")
    private Category.LocalizedString answer;
  }

  @Getter
  @Setter
  @NoArgsConstructor
  @AllArgsConstructor
  @Builder
  public static class CustomZone {

    @Field("id")
    private String id;

    @Field("name")
    private String name;

    @Field("color")
    private String color;

    @Field("capacity")
    private Integer capacity;
  }

  @Getter
  @Setter
  @NoArgsConstructor
  @AllArgsConstructor
  @Builder
  public static class TicketClass {

    /** Canonical lowercase UUID string issued by Catalog. */
    @Field("id")
    private String id;

    @Field("name")
    private Category.LocalizedString name;

    @Field("price")
    private Long price;

    @Field("totalQuantity")
    private Integer totalQuantity;

    @Field("seatType")
    private SeatType seatType;

    @Field("zones")
    private List<String> zones;

    @Field("maxPerOrder")
    private Integer maxPerOrder;

    @Field("saleStartAt")
    private Instant saleStartAt;

    @Field("saleEndAt")
    private Instant saleEndAt;

    @Field("priceTiers")
    private List<PriceTier> priceTiers;

    @Field("groupDiscounts")
    private List<GroupDiscount> groupDiscounts;
  }

  /** Automatic discount for orders that reach a minimum quantity of one ticket type. */
  @Getter
  @Setter
  @NoArgsConstructor
  @AllArgsConstructor
  @Builder
  public static class GroupDiscount {
    @Field("id")
    private ObjectId id;

    @Field("minQuantity")
    private Integer minQuantity;

    @Field("discountType")
    private DiscountType discountType;

    /** Set only for PERCENTAGE, in basis points. */
    @Field("discountRateBp")
    private Integer discountRateBp;

    /** Set only for FIXED_AMOUNT, in VND, deducted once per qualifying order. */
    @Field("discountAmount")
    private Long discountAmount;
  }

  /** Optional sales controls chosen by the organizer. */
  @Getter
  @Setter
  @NoArgsConstructor
  @AllArgsConstructor
  @Builder
  public static class SalesPolicy {

    /** Null keeps the platform default account limit. */
    @Field("maxTicketsPerAccount")
    private Integer maxTicketsPerAccount;

    @Field("waitingRoomEnabled")
    private boolean waitingRoomEnabled;

    @Field("recipientIdentityRequired")
    private boolean recipientIdentityRequired;
  }

  @Getter
  @Setter
  @NoArgsConstructor
  @AllArgsConstructor
  @Builder
  public static class PriceTier {
    @Field("id")
    private ObjectId id;

    @Field("type")
    private PriceTierType type;

    @Field("price")
    private Long price;

    @Field("startsAt")
    private Instant startsAt;

    @Field("endsAt")
    private Instant endsAt;

    @Field("quantity")
    private Integer quantity;
  }

  @Getter
  @Setter
  @NoArgsConstructor
  @AllArgsConstructor
  @Builder
  public static class ApprovalInfo {

    @Field("status")
    private ApprovalStatus status;

    @Field("submittedBy")
    private UUID submittedBy;

    @Field("submittedAt")
    private Instant submittedAt;

    @Field("assignedAdminId")
    private UUID assignedAdminId;

    @Field("claimedAt")
    private Instant claimedAt;

    @Field("reviewedBy")
    private UUID reviewedBy;

    @Field("reviewedAt")
    private Instant reviewedAt;

    @Field("reviewNote")
    private String reviewNote;
  }

  @Getter
  @Setter
  @NoArgsConstructor
  @AllArgsConstructor
  @Builder
  public static class CancellationInfo {

    @Field("cancelledBy")
    private UUID cancelledBy;

    @Field("cancelledAt")
    private Instant cancelledAt;

    @Field("reason")
    private String reason;

    @Field("announcementText")
    private String announcementText;
  }

  @Getter
  @Setter
  @NoArgsConstructor
  @AllArgsConstructor
  @Builder
  public static class ContentRemovalInfo {

    @Field("removedBy")
    private UUID removedBy;

    @Field("removedAt")
    private Instant removedAt;

    @Field("reason")
    private String reason;

    @Field("removedFields")
    private List<String> removedFields;
  }
}
