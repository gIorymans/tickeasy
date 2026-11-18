package com.tickeasy.booking.controller;

import com.tickeasy.booking.model.dto.booking.BookingContextResponse;
import com.tickeasy.booking.model.dto.booking.SessionSeatResponse;
import com.tickeasy.booking.service.SessionBookingService;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Booking step 1 of a session for signed-in buyers. While the waiting room of the session is on,
 * the Gateway lets {@code booking-context} through only with a queue pass ({@code X-Queue-Pass}).
 */
@RestController
@RequestMapping("/api/v1/event-sessions/{sessionId}")
@RequiredArgsConstructor
public class SessionBookingController {

  private final SessionBookingService sessionBookingService;

  /**
   * Reads the event, session, ticket types with GA stock left and the caller's account limit and
   * active hold. Responses carry live stock, so clients must not cache them.
   *
   * @return HTTP 200 with the booking context, 400 {@code BOOKING_SESSION_ID_INVALID} or 404 {@code
   *     BOOKING_SESSION_NOT_FOUND}
   */
  @GetMapping("/booking-context")
  public ResponseEntity<ApiResponse<BookingContextResponse>> getBookingContext(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "BOOKING_SESSION_ID_INVALID")
          String sessionId) {
    UserContext actor = UserContextHolder.require();
    BookingContextResponse context =
        sessionBookingService.getBookingContext(actor.getUserId(), sessionId);
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(ApiResponse.success(context));
  }

  /**
   * Lists the sellable seats of the session with their live state ({@code AVAILABLE}, {@code HELD}
   * or {@code SOLD}); clients poll it to grey out seats other buyers just held. Filter by {@code
   * ?zoneId=} to load one zone of the seat map.
   *
   * @return HTTP 200 with the seats, 400 {@code BOOKING_SESSION_ID_INVALID} or {@code
   *     BOOKING_ZONE_ID_INVALID}, or 404 {@code BOOKING_SESSION_NOT_FOUND}
   */
  @GetMapping("/seats")
  public ResponseEntity<ApiResponse<List<SessionSeatResponse>>> listSeats(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "BOOKING_SESSION_ID_INVALID")
          String sessionId,
      @RequestParam(required = false) @Size(min = 1, max = 100, message = "BOOKING_ZONE_ID_INVALID")
          String zoneId) {
    UserContextHolder.require();
    List<SessionSeatResponse> seats = sessionBookingService.listSeats(sessionId, zoneId);
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(ApiResponse.success(seats));
  }
}
