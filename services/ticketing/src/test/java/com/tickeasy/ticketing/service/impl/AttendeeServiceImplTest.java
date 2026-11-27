package com.tickeasy.ticketing.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.ticketing.exception.TicketException;
import com.tickeasy.ticketing.grpc.CheckinEventCatalogPort;
import com.tickeasy.ticketing.grpc.OrganizationAccessPort;
import com.tickeasy.ticketing.model.dto.AttendeePageResponse;
import com.tickeasy.ticketing.model.dto.AttendeeResponse;
import com.tickeasy.ticketing.model.dto.CheckinEventSessionsInfo;
import com.tickeasy.ticketing.model.dto.CheckinEventSummaryInfo;
import com.tickeasy.ticketing.model.dto.ListAttendeesRequest;
import com.tickeasy.ticketing.model.dto.OrganizationAccess;
import com.tickeasy.ticketing.model.dto.SessionSchedule;
import com.tickeasy.ticketing.model.entity.Ticket;
import com.tickeasy.ticketing.repository.TicketRepository;
import com.tickeasy.ticketing.service.AttendeeAccessGuard;
import java.lang.reflect.Proxy;
import java.time.Instant;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

class AttendeeServiceImplTest {

  private static final UUID ORG_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID OTHER_ORG_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final UUID ACCOUNT_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
  private static final UUID EVENT_ID = UUID.fromString("44444444-4444-4444-8444-444444444444");
  private static final UUID OTHER_EVENT_ID =
      UUID.fromString("55555555-5555-4555-8555-555555555555");
  private static final UUID SESSION_A = UUID.fromString("66666666-6666-4666-8666-666666666666");
  private static final UUID SESSION_B = UUID.fromString("77777777-7777-4777-8777-777777777777");
  private static final UUID ORDER_1 = UUID.fromString("88888888-8888-4888-8888-888888888888");
  private static final UUID ORDER_2 = UUID.fromString("99999999-9999-4999-8999-999999999999");

  private FakeOrganizationAccessPort accessPort;
  private FakeCatalogPort catalogPort;
  private FakeTicketStore ticketStore;
  private AttendeeServiceImpl service;

  @BeforeEach
  void setUp() {
    accessPort = new FakeOrganizationAccessPort();
    catalogPort = new FakeCatalogPort();
    ticketStore = new FakeTicketStore();
    AttendeeAccessGuard accessGuard = new AttendeeAccessGuard(accessPort, catalogPort);
    service = new AttendeeServiceImpl(accessGuard, ticketStore.proxy());

    catalogPort.events.put(EVENT_ID, new CheckinEventSessionsInfo(EVENT_ID, ORG_ID, List.of()));
    accessPort.accessByKey.put(
        key(ORG_ID, ACCOUNT_ID), new OrganizationAccess(UserRole.ORG_MANAGER, Set.of()));
  }

  @Test
  void listAttendeesReturnsPagedMaskedAttendeesAndDistinctTicketClassesForOrgManager() {
    Ticket t1 =
        buildTicket(
            UUID.fromString("00000000-0000-4000-8000-000000000001"),
            ORDER_1,
            SESSION_A,
            "VIP",
            "A1",
            "Nguyen Van An",
            "0901234567",
            "an.nguyen@example.com",
            Ticket.Status.VALID,
            Instant.parse("2026-11-20T09:00:00Z"),
            null);
    Ticket t2 =
        buildTicket(
            UUID.fromString("00000000-0000-4000-8000-000000000002"),
            ORDER_2,
            SESSION_B,
            "GA",
            "B2",
            "Tran Thi Binh",
            "1234",
            "a@example.com",
            Ticket.Status.CHECKED_IN,
            Instant.parse("2026-11-20T10:00:00Z"),
            Instant.parse("2026-11-21T08:30:00Z"));
    Ticket t3 =
        buildTicket(
            UUID.fromString("00000000-0000-4000-8000-000000000003"),
            ORDER_2,
            SESSION_B,
            "Standard",
            null,
            "Le Cuong",
            "098",
            null,
            Ticket.Status.VOIDED,
            Instant.parse("2026-11-20T11:00:00Z"),
            null);
    ticketStore.put(t1);
    ticketStore.put(t2);
    ticketStore.put(t3);

    ListAttendeesRequest request = new ListAttendeesRequest();
    request.setPage(0);
    request.setSize(2);

    AttendeePageResponse page = service.listAttendees(ORG_ID, ACCOUNT_ID, EVENT_ID, request);

    assertThat(page.page()).isZero();
    assertThat(page.size()).isEqualTo(2);
    assertThat(page.totalElements()).isEqualTo(3);
    assertThat(page.totalPages()).isEqualTo(2);
    assertThat(page.ticketClasses()).containsExactly("GA", "Standard", "VIP");

    AttendeeResponse first = page.content().get(0);
    assertThat(first.id()).isEqualTo(t3.getId().toString());
    assertThat(first.customerName()).isEqualTo("Le Cuong");
    assertThat(first.customerPhoneMasked()).isEqualTo("***");
    assertThat(first.customerEmailMasked()).isNull();

    AttendeeResponse second = page.content().get(1);
    assertThat(second.id()).isEqualTo(t2.getId().toString());
    assertThat(second.customerName()).isEqualTo("Tran Thi Binh");
    assertThat(second.customerPhoneMasked()).isEqualTo("1**4");
    assertThat(second.customerEmailMasked()).isEqualTo("*@example.com");
    assertThat(second.checkedInAt()).isEqualTo(Instant.parse("2026-11-21T08:30:00Z"));
  }

  @Test
  void listAttendeesFiltersBySessionTicketClassStatusAndSearchQuery() {
    Ticket match =
        buildTicket(
            UUID.fromString("00000000-0000-4000-8000-000000000010"),
            ORDER_1,
            SESSION_A,
            "VIP",
            "VIP-12",
            "Pham Minh Duc",
            "0912345678",
            "duc.pham@tickeasy.vn",
            Ticket.Status.CHECKED_IN,
            Instant.parse("2026-11-20T10:00:00Z"),
            Instant.parse("2026-11-21T09:00:00Z"));
    Ticket otherClass =
        buildTicket(
            UUID.fromString("00000000-0000-4000-8000-000000000011"),
            ORDER_2,
            SESSION_A,
            "GA",
            "GA-01",
            "Pham Minh Duc",
            "0912345678",
            "duc.pham@tickeasy.vn",
            Ticket.Status.CHECKED_IN,
            Instant.parse("2026-11-20T10:05:00Z"),
            Instant.parse("2026-11-21T09:05:00Z"));
    Ticket otherSession =
        buildTicket(
            UUID.fromString("00000000-0000-4000-8000-000000000012"),
            ORDER_1,
            SESSION_B,
            "VIP",
            "VIP-12",
            "Pham Minh Duc",
            "0912345678",
            "duc.pham@tickeasy.vn",
            Ticket.Status.CHECKED_IN,
            Instant.parse("2026-11-20T10:10:00Z"),
            Instant.parse("2026-11-21T09:10:00Z"));
    ticketStore.put(match);
    ticketStore.put(otherClass);
    ticketStore.put(otherSession);

    ListAttendeesRequest request = new ListAttendeesRequest();
    request.setSessionId(SESSION_A.toString());
    request.setTicketClass("VIP");
    request.setStatus("CHECKED_IN");
    request.setQ(ORDER_1.toString());
    request.setSortBy("customerName");
    request.setSortDirection("ASC");

    AttendeePageResponse page = service.listAttendees(ORG_ID, ACCOUNT_ID, EVENT_ID, request);

    assertThat(page.totalElements()).isEqualTo(1);
    assertThat(page.content().get(0).id()).isEqualTo(match.getId().toString());
    assertThat(page.content().get(0).customerPhoneMasked()).isEqualTo("091****678");
    assertThat(page.content().get(0).customerEmailMasked()).isEqualTo("du******@tickeasy.vn");
    assertThat(page.ticketClasses()).containsExactly("GA", "VIP");
  }

  @Test
  void listAttendeesAllowsAssignedEventManagerAndCheckinStaffAndDeniesUnassigned() {
    ticketStore.put(
        buildTicket(
            UUID.randomUUID(),
            ORDER_1,
            SESSION_A,
            "VIP",
            "A1",
            "Buyer",
            "0901112222",
            "buyer@example.com",
            Ticket.Status.VALID,
            Instant.parse("2026-11-20T10:00:00Z"),
            null));

    accessPort.accessByKey.put(
        key(ORG_ID, ACCOUNT_ID), new OrganizationAccess(UserRole.EVENT_MANAGER, Set.of(EVENT_ID)));
    assertThat(
            service
                .listAttendees(ORG_ID, ACCOUNT_ID, EVENT_ID, new ListAttendeesRequest())
                .totalElements())
        .isEqualTo(1);

    accessPort.accessByKey.put(
        key(ORG_ID, ACCOUNT_ID), new OrganizationAccess(UserRole.CHECKIN_STAFF, Set.of(EVENT_ID)));
    assertThat(
            service
                .listAttendees(ORG_ID, ACCOUNT_ID, EVENT_ID, new ListAttendeesRequest())
                .totalElements())
        .isEqualTo(1);

    accessPort.accessByKey.put(
        key(ORG_ID, ACCOUNT_ID),
        new OrganizationAccess(UserRole.EVENT_MANAGER, Set.of(OTHER_EVENT_ID)));
    assertThatThrownBy(
            () -> service.listAttendees(ORG_ID, ACCOUNT_ID, EVENT_ID, new ListAttendeesRequest()))
        .isInstanceOf(TicketException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.FORBIDDEN);

    accessPort.accessByKey.put(
        key(ORG_ID, ACCOUNT_ID),
        new OrganizationAccess(UserRole.CHECKIN_STAFF, Set.of(OTHER_EVENT_ID)));
    assertThatThrownBy(
            () -> service.listAttendees(ORG_ID, ACCOUNT_ID, EVENT_ID, new ListAttendeesRequest()))
        .isInstanceOf(TicketException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.FORBIDDEN);
  }

  @Test
  void listAttendeesChecksCatalogOwnershipAndValidatesInputs() {
    catalogPort.events.put(
        EVENT_ID, new CheckinEventSessionsInfo(EVENT_ID, OTHER_ORG_ID, List.of()));
    assertThatThrownBy(
            () -> service.listAttendees(ORG_ID, ACCOUNT_ID, EVENT_ID, new ListAttendeesRequest()))
        .isInstanceOf(TicketException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.FORBIDDEN);

    catalogPort.events.remove(EVENT_ID);
    assertThatThrownBy(
            () -> service.listAttendees(ORG_ID, ACCOUNT_ID, EVENT_ID, new ListAttendeesRequest()))
        .isInstanceOf(TicketException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.RESOURCE_NOT_FOUND);

    catalogPort.events.put(EVENT_ID, new CheckinEventSessionsInfo(EVENT_ID, ORG_ID, List.of()));
    ListAttendeesRequest badSort = new ListAttendeesRequest();
    badSort.setSortBy("qrSecretHash");
    assertThatThrownBy(() -> service.listAttendees(ORG_ID, ACCOUNT_ID, EVENT_ID, badSort))
        .isInstanceOf(TicketException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.INVALID_PAGE_SORT);

    ListAttendeesRequest badSession = new ListAttendeesRequest();
    badSession.setSessionId("not-a-uuid");
    assertThatThrownBy(() -> service.listAttendees(ORG_ID, ACCOUNT_ID, EVENT_ID, badSession))
        .isInstanceOf(TicketException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.VALIDATION_ERROR);
  }

  private static Ticket buildTicket(
      UUID id,
      UUID orderId,
      UUID sessionId,
      String ticketClassName,
      String seatLabel,
      String customerName,
      String customerPhone,
      String customerEmail,
      Ticket.Status status,
      Instant issuedAt,
      Instant checkedInAt) {
    return Ticket.builder()
        .id(id)
        .orderId(orderId)
        .orderItemId(UUID.randomUUID())
        .eventId(EVENT_ID)
        .sessionId(sessionId)
        .ticketClassName(ticketClassName)
        .seatLabel(seatLabel)
        .customerName(customerName)
        .customerPhone(customerPhone)
        .customerEmail(customerEmail)
        .qrSecretHash("secret-hash")
        .status(status)
        .issuedAt(issuedAt)
        .checkedInAt(checkedInAt)
        .build();
  }

  private static String key(UUID orgId, UUID accountId) {
    return orgId + ":" + accountId;
  }

  private static final class FakeOrganizationAccessPort implements OrganizationAccessPort {
    private final Map<String, OrganizationAccess> accessByKey = new HashMap<>();

    @Override
    public OrganizationAccess resolveAccess(UUID organizationId, UUID accountId) {
      OrganizationAccess access = accessByKey.get(key(organizationId, accountId));
      if (access == null) {
        throw new TicketException(ErrorCode.FORBIDDEN);
      }
      return access;
    }
  }

  private static final class FakeCatalogPort implements CheckinEventCatalogPort {
    private final Map<UUID, CheckinEventSessionsInfo> events = new HashMap<>();

    @Override
    public SessionSchedule getSession(UUID sessionId) {
      throw new UnsupportedOperationException();
    }

    @Override
    public List<CheckinEventSummaryInfo> listCheckinEvents(
        Collection<UUID> organizationIds, Collection<UUID> eventIds) {
      throw new UnsupportedOperationException();
    }

    @Override
    public Optional<CheckinEventSessionsInfo> findSessionsByEvent(UUID eventId) {
      return Optional.ofNullable(events.get(eventId));
    }
  }

  private static final class FakeTicketStore {
    private final Map<UUID, Ticket> tickets = new LinkedHashMap<>();

    private void put(Ticket ticket) {
      tickets.put(ticket.getId(), ticket);
    }

    private TicketRepository proxy() {
      return (TicketRepository)
          Proxy.newProxyInstance(
              TicketRepository.class.getClassLoader(),
              new Class<?>[] {TicketRepository.class},
              (proxy, method, args) -> handle(method.getName(), args));
    }

    private Object handle(String name, Object[] args) {
      return switch (name) {
        case "findAttendees" -> {
          UUID eventId = (UUID) args[0];
          UUID sessionId = (UUID) args[1];
          String ticketClass = (String) args[2];
          Ticket.Status status = (Ticket.Status) args[3];
          String query = (String) args[4];
          Pageable pageable = (Pageable) args[5];
          List<Ticket> filtered =
              tickets.values().stream()
                  .filter(t -> t.getEventId().equals(eventId))
                  .filter(t -> sessionId == null || t.getSessionId().equals(sessionId))
                  .filter(t -> ticketClass == null || ticketClass.equals(t.getTicketClassName()))
                  .filter(t -> status == null || t.getStatus() == status)
                  .filter(t -> matchesQuery(t, query))
                  .sorted(comparatorFor(pageable.getSort()))
                  .toList();
          int from = Math.min((int) pageable.getOffset(), filtered.size());
          int to = Math.min(from + pageable.getPageSize(), filtered.size());
          yield new PageImpl<>(filtered.subList(from, to), pageable, filtered.size());
        }
        case "findDistinctTicketClassNamesByEventId" -> {
          UUID eventId = (UUID) args[0];
          yield tickets.values().stream()
              .filter(t -> t.getEventId().equals(eventId) && t.getTicketClassName() != null)
              .map(Ticket::getTicketClassName)
              .distinct()
              .sorted()
              .toList();
        }
        case "findDistinctTicketClassNamesByEventIdAndSessionId" -> {
          UUID eventId = (UUID) args[0];
          UUID sessionId = (UUID) args[1];
          yield tickets.values().stream()
              .filter(
                  t ->
                      t.getEventId().equals(eventId)
                          && t.getSessionId().equals(sessionId)
                          && t.getTicketClassName() != null)
              .map(Ticket::getTicketClassName)
              .distinct()
              .sorted()
              .toList();
        }
        default ->
            throw new UnsupportedOperationException("Unexpected TicketRepository call: " + name);
      };
    }

    private static boolean matchesQuery(Ticket t, String query) {
      if (query == null || query.isBlank()) {
        return true;
      }
      String needle = query.trim().toLowerCase(Locale.ROOT);
      return contains(t.getCustomerName(), needle)
          || contains(t.getCustomerPhone(), needle)
          || contains(t.getCustomerEmail(), needle)
          || contains(t.getSeatLabel(), needle)
          || contains(t.getOrderId().toString(), needle);
    }

    private static boolean contains(String value, String needle) {
      return value != null && value.toLowerCase(Locale.ROOT).contains(needle);
    }

    private static Comparator<Ticket> comparatorFor(Sort sort) {
      Comparator<Ticket> combined = null;
      for (Sort.Order order : sort) {
        Comparator<Ticket> next =
            switch (order.getProperty()) {
              case "issuedAt" ->
                  Comparator.comparing(
                      Ticket::getIssuedAt, Comparator.nullsLast(Comparator.naturalOrder()));
              case "checkedInAt" ->
                  Comparator.comparing(
                      Ticket::getCheckedInAt, Comparator.nullsLast(Comparator.naturalOrder()));
              case "customerName" ->
                  Comparator.comparing(
                      Ticket::getCustomerName, Comparator.nullsLast(Comparator.naturalOrder()));
              case "ticketClassName" ->
                  Comparator.comparing(
                      Ticket::getTicketClassName, Comparator.nullsLast(Comparator.naturalOrder()));
              case "status" -> Comparator.comparing(t -> t.getStatus().name());
              case "seatLabel" ->
                  Comparator.comparing(
                      Ticket::getSeatLabel, Comparator.nullsLast(Comparator.naturalOrder()));
              default -> Comparator.comparing(Ticket::getId);
            };
        if (order.isDescending()) {
          next = next.reversed();
        }
        combined = combined == null ? next : combined.thenComparing(next);
      }
      return combined == null ? Comparator.comparing(Ticket::getId) : combined;
    }
  }
}
