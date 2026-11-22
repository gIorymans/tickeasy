package com.tickeasy.catalog.model.dto.refund;

import com.tickeasy.catalog.model.entity.RefundRequest;
import com.tickeasy.common.enums.OrganizerRefundReasonType;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/** Organizer request to refund 100% of the paid amount of the whole event or some sessions. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CreateRefundRequestRequest {

  /** Upper bound of selected sessions; an event never has this many. */
  public static final int MAX_SESSIONS = 200;

  @NotNull(message = "CATALOG_REFUND_REQUEST_SCOPE_INVALID")
  private RefundRequest.Scope scope;

  /** Required and distinct for scope SESSIONS; must be absent or empty for scope EVENT. */
  @Size(max = MAX_SESSIONS, message = "CATALOG_REFUND_REQUEST_SCOPE_INVALID")
  private List<
          @NotNull(message = "CATALOG_REFUND_REQUEST_SCOPE_INVALID")
          @Pattern(regexp = Patterns.UUID, message = "CATALOG_SESSION_ID_INVALID") String>
      sessionIds;

  @NotNull(message = "CATALOG_REFUND_REQUEST_REASON_TYPE_INVALID")
  private OrganizerRefundReasonType reasonType;

  @NotBlank(message = "CATALOG_REFUND_REQUEST_REASON_REQUIRED")
  @Size(max = 1000, message = "CATALOG_REFUND_REQUEST_REASON_REQUIRED")
  private String reason;

  /** Official announcement sent to buyers once the request is approved. */
  @NotBlank(message = "CATALOG_REFUND_REQUEST_ANNOUNCEMENT_REQUIRED")
  @Size(max = 5000, message = "CATALOG_REFUND_REQUEST_ANNOUNCEMENT_REQUIRED")
  private String announcementText;
}
