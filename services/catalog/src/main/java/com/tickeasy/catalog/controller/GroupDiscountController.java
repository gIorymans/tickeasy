package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.event.CreateGroupDiscountRequest;
import com.tickeasy.catalog.model.dto.event.GroupDiscountResponse;
import com.tickeasy.catalog.model.dto.event.PatchGroupDiscountRequest;
import com.tickeasy.catalog.service.GroupDiscountService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.net.URI;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Group discount routes behind the API Gateway; identity headers are gateway controlled. */
@RestController
@RequestMapping("/api/v1/organizations/current/events/{eventId}/group-discounts")
@RequiredArgsConstructor
public class GroupDiscountController {
  private final GroupDiscountService service;

  /** Lists group discounts of all ticket types of an accessible event. */
  @GetMapping
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER, UserRole.CHECKIN_STAFF})
  public ResponseEntity<ApiResponse<List<GroupDiscountResponse>>> list(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            service.list(actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId))));
  }

  /** Creates the group discount of a ticket type on an unapproved event. */
  @PostMapping
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<GroupDiscountResponse>> create(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @Valid @RequestBody CreateGroupDiscountRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    GroupDiscountResponse created =
        service.create(
            actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId), request);
    return ResponseEntity.created(
            URI.create(
                "/api/v1/organizations/current/events/"
                    + eventId
                    + "/group-discounts/"
                    + created.id()))
        .body(ApiResponse.created(created));
  }

  /** Patches a group discount of an unapproved event. */
  @PatchMapping("/{groupDiscountId}")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<GroupDiscountResponse>> patch(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @PathVariable
          @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_GROUP_DISCOUNT_ID_INVALID")
          String groupDiscountId,
      @Valid @RequestBody PatchGroupDiscountRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            service.patch(
                actor.getOrganizationId(),
                actor.getUserId(),
                UUID.fromString(eventId),
                groupDiscountId,
                request)));
  }

  /** Removes a group discount of an unapproved event. */
  @DeleteMapping("/{groupDiscountId}")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<Void>> delete(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @PathVariable
          @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_GROUP_DISCOUNT_ID_INVALID")
          String groupDiscountId) {
    UserContext actor = UserContextHolder.requireOrganization();
    service.delete(
        actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId), groupDiscountId);
    return ResponseEntity.ok(ApiResponse.success(null));
  }
}
