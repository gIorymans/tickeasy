package com.tickeasy.ticketing.controller;

import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.validation.Patterns;
import com.tickeasy.ticketing.model.dto.CheckinTicketPageResponse;
import com.tickeasy.ticketing.model.dto.CheckinTicketSearchResponse;
import com.tickeasy.ticketing.service.CheckinService;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Scanner App offline dataset download and manual ticket lookup endpoints. */
@RestController
@RequestMapping("/api/v1/tickets")
@RequiredArgsConstructor
public class CheckinTicketController {

  private final CheckinService checkinService;

  /** Downloads one page of session tickets (with {@code qrSecretHash}) for offline scanning. */
  @GetMapping
  public ResponseEntity<ApiResponse<CheckinTicketPageResponse>> listSessionTickets(
      @RequestParam @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String eventId,
      @RequestParam @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String sessionId,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(name = "page_size", defaultValue = "500") int pageSize) {
    UserContext actor = UserContextHolder.require();
    CheckinTicketPageResponse body =
        checkinService.listSessionTickets(
            actor, UUID.fromString(eventId), UUID.fromString(sessionId), page, pageSize);
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.success(body));
  }

  /** Searches tickets of a session manually by customer name, phone, phone hash, or order ID. */
  @GetMapping("/search")
  public ResponseEntity<ApiResponse<CheckinTicketSearchResponse>> searchSessionTickets(
      @RequestParam @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String eventId,
      @RequestParam @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String sessionId,
      @RequestParam(defaultValue = "") String q) {
    UserContext actor = UserContextHolder.require();
    CheckinTicketSearchResponse body =
        checkinService.searchSessionTickets(
            actor, UUID.fromString(eventId), UUID.fromString(sessionId), q);
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.success(body));
  }
}
