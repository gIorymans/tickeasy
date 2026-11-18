package com.tickeasy.booking.controller;

import com.tickeasy.booking.model.dto.reservation.ApplyVoucherRequest;
import com.tickeasy.booking.model.dto.reservation.CheckoutResponse;
import com.tickeasy.booking.model.dto.reservation.CreateReservationRequest;
import com.tickeasy.booking.model.dto.reservation.ReservationResponse;
import com.tickeasy.booking.model.dto.reservation.UpdateRecipientRequest;
import com.tickeasy.booking.service.CheckoutService;
import com.tickeasy.booking.service.ReservationService;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.net.URI;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Temporary holds of the signed-in buyer (booking step 1). While the waiting room of the session is
 * on, the Gateway requires a queue pass ({@code X-Queue-Pass}) to create one and uses the pass up
 * once Booking answers 201.
 */
@RestController
@RequestMapping("/api/v1/reservations")
@RequiredArgsConstructor
public class ReservationController {

  private final ReservationService reservationService;
  private final CheckoutService checkoutService;

  /**
   * Holds seats and GA tickets of one session for the configured hold time (10 minutes).
   *
   * @return HTTP 201 with the reservation and its {@code expiresAt}; 400 on an invalid selection or
   *     the account limit, 404 for an unknown session, seat or ticket type, 409 when the sale is
   *     closed, a seat is taken, stock is short or the account already holds tickets for the event
   */
  @PostMapping
  public ResponseEntity<ApiResponse<ReservationResponse>> create(
      @Valid @RequestBody CreateReservationRequest request) {
    UserContext actor = UserContextHolder.require();
    ReservationResponse reservation = reservationService.create(actor.getUserId(), request);
    URI location = URI.create("/api/v1/reservations/" + reservation.reservationId());
    return ResponseEntity.created(location).body(ApiResponse.created(reservation));
  }

  /**
   * Reads one reservation of the caller, including holds that expired or were released within the
   * retention period.
   *
   * @return HTTP 200 with the reservation, 400 {@code BOOKING_RESERVATION_ID_INVALID} or 404 {@code
   *     BOOKING_RESERVATION_NOT_FOUND}
   */
  @GetMapping("/{reservationId}")
  public ResponseEntity<ApiResponse<ReservationResponse>> get(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "BOOKING_RESERVATION_ID_INVALID")
          String reservationId) {
    UserContext actor = UserContextHolder.require();
    ReservationResponse reservation =
        reservationService.get(actor.getUserId(), UUID.fromString(reservationId));
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(ApiResponse.success(reservation));
  }

  /**
   * Releases the hold at once so its seats and tickets go back on sale. Repeating the call returns
   * the same released reservation without changing stock again.
   *
   * @return HTTP 200 with the reservation ({@code RELEASED} or {@code EXPIRED}), 400 {@code
   *     BOOKING_RESERVATION_ID_INVALID} or 404 {@code BOOKING_RESERVATION_NOT_FOUND}
   */
  @DeleteMapping("/{reservationId}")
  public ResponseEntity<ApiResponse<ReservationResponse>> release(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "BOOKING_RESERVATION_ID_INVALID")
          String reservationId) {
    UserContext actor = UserContextHolder.require();
    ReservationResponse reservation =
        reservationService.release(actor.getUserId(), UUID.fromString(reservationId));
    return ResponseEntity.ok(ApiResponse.success(reservation, "Reservation released"));
  }

  /**
   * Checkout summary of a held reservation: tickets at their early bird prices, group discounts,
   * the applied voucher, recipient and totals computed by the server.
   *
   * @return HTTP 200 with the summary, 400 {@code BOOKING_RESERVATION_ID_INVALID}, 404 {@code
   *     BOOKING_RESERVATION_NOT_FOUND} or {@code BOOKING_SESSION_NOT_FOUND}, 409 {@code
   *     BOOKING_RESERVATION_EXPIRED} or {@code BOOKING_RESERVATION_RELEASED}
   */
  @GetMapping("/{reservationId}/checkout")
  public ResponseEntity<ApiResponse<CheckoutResponse>> getCheckout(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "BOOKING_RESERVATION_ID_INVALID")
          String reservationId) {
    UserContext actor = UserContextHolder.require();
    CheckoutResponse checkout =
        checkoutService.getCheckout(actor.getUserId(), UUID.fromString(reservationId));
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(ApiResponse.success(checkout));
  }

  /**
   * Sets who receives the tickets, replacing the previous recipient.
   *
   * @return HTTP 200 with the checkout summary; 400 {@code BOOKING_RECIPIENT_*_INVALID} or {@code
   *     BOOKING_RECIPIENT_IDENTITY_REQUIRED}; 404 and 409 as for the checkout summary
   */
  @PutMapping("/{reservationId}/recipient")
  public ResponseEntity<ApiResponse<CheckoutResponse>> updateRecipient(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "BOOKING_RESERVATION_ID_INVALID")
          String reservationId,
      @Valid @RequestBody UpdateRecipientRequest request) {
    UserContext actor = UserContextHolder.require();
    CheckoutResponse checkout =
        checkoutService.updateRecipient(actor.getUserId(), UUID.fromString(reservationId), request);
    return ResponseEntity.ok(ApiResponse.success(checkout, "Recipient updated"));
  }

  /**
   * Applies a voucher code and holds one of its uses until the reservation ends; another code
   * replaces the current voucher, the same code changes nothing.
   *
   * @return HTTP 200 with the checkout summary; 400 {@code BOOKING_VOUCHER_CODE_INVALID} or a rule
   *     the tickets break; 404 {@code BOOKING_VOUCHER_NOT_FOUND}; 409 when the voucher is paused,
   *     not started, expired or has no uses left, or the hold has ended
   */
  @PutMapping("/{reservationId}/voucher")
  public ResponseEntity<ApiResponse<CheckoutResponse>> applyVoucher(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "BOOKING_RESERVATION_ID_INVALID")
          String reservationId,
      @Valid @RequestBody ApplyVoucherRequest request) {
    UserContext actor = UserContextHolder.require();
    CheckoutResponse checkout =
        checkoutService.applyVoucher(actor.getUserId(), UUID.fromString(reservationId), request);
    return ResponseEntity.ok(ApiResponse.success(checkout, "Voucher applied"));
  }

  /**
   * Removes the voucher and gives its held use back. Repeating the call returns the same summary.
   *
   * @return HTTP 200 with the checkout summary; 400, 404 and 409 as for the checkout summary
   */
  @DeleteMapping("/{reservationId}/voucher")
  public ResponseEntity<ApiResponse<CheckoutResponse>> removeVoucher(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "BOOKING_RESERVATION_ID_INVALID")
          String reservationId) {
    UserContext actor = UserContextHolder.require();
    CheckoutResponse checkout =
        checkoutService.removeVoucher(actor.getUserId(), UUID.fromString(reservationId));
    return ResponseEntity.ok(ApiResponse.success(checkout, "Voucher removed"));
  }
}
