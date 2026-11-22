package com.tickeasy.catalog.model.dto.refund;

import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/** Sessions to estimate ({@code ?sessionIds=a&sessionIds=b}); absent means the whole event. */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class RefundImpactQuery {

  @Size(
      max = CreateRefundRequestRequest.MAX_SESSIONS,
      message = "CATALOG_REFUND_REQUEST_SCOPE_INVALID")
  private List<
          @NotNull(message = "CATALOG_REFUND_REQUEST_SCOPE_INVALID")
          @Pattern(regexp = Patterns.UUID, message = "CATALOG_SESSION_ID_INVALID") String>
      sessionIds;
}
