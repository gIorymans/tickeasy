package com.tickeasy.catalog.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.tickeasy.catalog.model.dto.event.GroupDiscountResponse;
import com.tickeasy.catalog.service.GroupDiscountService;
import java.net.URI;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Group discount routes behind the API Gateway; identity headers are gateway controlled. */
@RestController
@RequestMapping("/api/v1/organizations/current/events/{eventId}/group-discounts")
@RequiredArgsConstructor
public class GroupDiscountController {
  private final GroupDiscountService service;

  public record Result<T>(T data) {}

  /** Lists group discounts of all ticket types of an accessible event. */
  @GetMapping
  public Result<List<GroupDiscountResponse>> list(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String eventId) {
    return new Result<>(service.list(org, eventId));
  }

  /** Creates the group discount of a ticket type on an unapproved event. */
  @PostMapping
  public ResponseEntity<Result<GroupDiscountResponse>> create(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String eventId,
      @RequestBody JsonNode body) {
    GroupDiscountResponse created = service.create(org, eventId, body);
    return ResponseEntity.created(
            URI.create(
                "/api/v1/organizations/current/events/"
                    + eventId
                    + "/group-discounts/"
                    + created.id()))
        .body(new Result<>(created));
  }

  /** Patches a group discount of an unapproved event. */
  @PatchMapping("/{groupDiscountId}")
  public Result<GroupDiscountResponse> patch(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String eventId,
      @PathVariable String groupDiscountId,
      @RequestBody JsonNode body) {
    return new Result<>(service.patch(org, eventId, groupDiscountId, body));
  }

  /** Removes a group discount of an unapproved event. */
  @DeleteMapping("/{groupDiscountId}")
  public ResponseEntity<Void> delete(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String eventId,
      @PathVariable String groupDiscountId) {
    service.delete(org, eventId, groupDiscountId);
    return ResponseEntity.noContent().build();
  }
}
