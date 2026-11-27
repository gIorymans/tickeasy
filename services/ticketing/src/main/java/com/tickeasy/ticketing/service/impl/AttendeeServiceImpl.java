package com.tickeasy.ticketing.service.impl;

import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.validation.Patterns;
import com.tickeasy.ticketing.exception.TicketException;
import com.tickeasy.ticketing.model.dto.AttendeePageResponse;
import com.tickeasy.ticketing.model.dto.AttendeeResponse;
import com.tickeasy.ticketing.model.dto.ListAttendeesRequest;
import com.tickeasy.ticketing.model.entity.Ticket;
import com.tickeasy.ticketing.repository.TicketRepository;
import com.tickeasy.ticketing.service.AttendeeAccessGuard;
import com.tickeasy.ticketing.service.AttendeePrivacyUtil;
import com.tickeasy.ticketing.service.AttendeeService;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class AttendeeServiceImpl implements AttendeeService {

  private static final Set<String> ALLOWED_SORT_FIELDS =
      Set.of("issuedAt", "checkedInAt", "customerName", "ticketClassName", "status", "seatLabel");

  private final AttendeeAccessGuard attendeeAccessGuard;
  private final TicketRepository ticketRepository;

  @Override
  public AttendeePageResponse listAttendees(
      UUID organizationId, UUID accountId, UUID eventId, ListAttendeesRequest request) {
    attendeeAccessGuard.requireViewAccess(organizationId, accountId, eventId);

    ListAttendeesRequest effective = request != null ? request : new ListAttendeesRequest();
    int pageIndex = effective.getPage();
    int pageSize = effective.getSize();
    if (pageIndex < 0) {
      throw new TicketException(ErrorCode.INVALID_PAGE_INDEX);
    }
    if (pageSize < 1 || pageSize > PageRequest.MAX_SIZE) {
      throw new TicketException(ErrorCode.INVALID_PAGE_SIZE);
    }

    UUID sessionId = parseOptionalUuid(effective.getSessionId());
    String ticketClass = normalizeOptionalText(effective.getTicketClass());
    Ticket.Status status = parseOptionalStatus(effective.getStatus());
    String query = normalizeOptionalText(effective.getQ());
    Sort sort = resolveSort(effective.getSortBy(), effective.getSortDirection());

    org.springframework.data.domain.PageRequest pageable =
        org.springframework.data.domain.PageRequest.of(pageIndex, pageSize, sort);
    Page<Ticket> page =
        ticketRepository.findAttendees(eventId, sessionId, ticketClass, status, query, pageable);
    List<String> ticketClasses =
        sessionId != null
            ? ticketRepository.findDistinctTicketClassNamesByEventIdAndSessionId(eventId, sessionId)
            : ticketRepository.findDistinctTicketClassNamesByEventId(eventId);

    List<AttendeeResponse> content =
        page.getContent().stream().map(AttendeeServiceImpl::toResponse).toList();
    return AttendeePageResponse.of(
        content, page.getNumber(), page.getSize(), page.getTotalElements(), ticketClasses);
  }

  private static UUID parseOptionalUuid(String raw) {
    if (raw == null || raw.isBlank()) {
      return null;
    }
    String trimmed = raw.trim();
    if (!trimmed.matches(Patterns.UUID)) {
      throw new TicketException(ErrorCode.VALIDATION_ERROR);
    }
    return UUID.fromString(trimmed);
  }

  private static Ticket.Status parseOptionalStatus(String raw) {
    if (raw == null || raw.isBlank()) {
      return null;
    }
    try {
      return Ticket.Status.valueOf(raw.trim().toUpperCase(Locale.ROOT));
    } catch (IllegalArgumentException ex) {
      throw new TicketException(ErrorCode.VALIDATION_ERROR);
    }
  }

  private static String normalizeOptionalText(String raw) {
    if (raw == null || raw.isBlank()) {
      return null;
    }
    return raw.trim();
  }

  private static Sort resolveSort(String rawSortBy, String rawSortDirection) {
    String sortBy = rawSortBy == null || rawSortBy.isBlank() ? "issuedAt" : rawSortBy.trim();
    if (!ALLOWED_SORT_FIELDS.contains(sortBy)) {
      throw new TicketException(ErrorCode.INVALID_PAGE_SORT);
    }

    String directionRaw =
        rawSortDirection == null || rawSortDirection.isBlank() ? "DESC" : rawSortDirection.trim();
    Sort.Direction direction;
    if ("ASC".equalsIgnoreCase(directionRaw)) {
      direction = Sort.Direction.ASC;
    } else if ("DESC".equalsIgnoreCase(directionRaw)) {
      direction = Sort.Direction.DESC;
    } else {
      throw new TicketException(ErrorCode.INVALID_PAGE_SORT);
    }

    return Sort.by(direction, sortBy).and(Sort.by(Sort.Direction.ASC, "id"));
  }

  private static AttendeeResponse toResponse(Ticket ticket) {
    return new AttendeeResponse(
        ticket.getId().toString(),
        ticket.getOrderId().toString(),
        ticket.getSessionId().toString(),
        ticket.getCustomerName(),
        AttendeePrivacyUtil.maskPhone(ticket.getCustomerPhone()),
        AttendeePrivacyUtil.maskEmail(ticket.getCustomerEmail()),
        ticket.getTicketClassName(),
        ticket.getSeatLabel(),
        ticket.getStatus(),
        ticket.getCheckedInAt(),
        ticket.getIssuedAt());
  }
}
