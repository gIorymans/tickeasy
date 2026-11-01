package com.tickeasy.identity.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ResourceNotFoundException;
import com.tickeasy.common.exception.UnauthorizedException;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.identity.config.JwtTokenProvider;
import com.tickeasy.identity.grpc.AccountConstraintGrpcAdapter;
import com.tickeasy.identity.model.dto.request.CreateSessionRequest;
import com.tickeasy.identity.model.dto.response.AuthSessionResponse;
import com.tickeasy.identity.model.dto.response.DeleteAccountResponse;
import com.tickeasy.identity.model.dto.response.DeletionEligibilityResponse;
import com.tickeasy.identity.model.dto.response.LogoutSessionResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.model.enums.MembershipStatus;
import com.tickeasy.identity.model.enums.OrganizationStatus;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import com.tickeasy.identity.service.impl.AccountDeletionServiceImpl;
import io.grpc.Status;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.lang.reflect.Proxy;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import javax.crypto.SecretKey;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

class AccountDeletionServiceTest {

  private static final String SECRET = "tickeasy-test-jwt-secret-key-tickeasy-test-jwt-secret-key";
  private final SecretKey key = Keys.hmacShaKeyFor(SECRET.getBytes(StandardCharsets.UTF_8));

  private static class FakeAccountConstraintGrpcAdapter extends AccountConstraintGrpcAdapter {
    boolean upcomingTickets = false;
    boolean pendingRefunds = false;
    boolean failUnavailable = false;

    @Override
    public boolean hasUpcomingValidTickets(UUID accountId) {
      if (failUnavailable) {
        throw Status.UNAVAILABLE.asRuntimeException();
      }
      return upcomingTickets;
    }

    @Override
    public boolean hasPendingRefunds(UUID accountId) {
      if (failUnavailable) {
        throw Status.UNAVAILABLE.asRuntimeException();
      }
      return pendingRefunds;
    }
  }

  private static class FakeOutboxWriter implements OutboxWriter {
    final List<OutboxMessage> writtenMessages = new ArrayList<>();

    @Override
    public UUID write(OutboxMessage message) {
      writtenMessages.add(message);
      return UUID.randomUUID();
    }
  }

  private static class FakeAuthSessionService implements AuthSessionService {
    UUID loggedOutAccountId;
    String loggedOutAccessToken;

    @Override
    public AuthSessionResponse login(CreateSessionRequest request) {
      return null;
    }

    @Override
    public LogoutSessionResponse logout(UUID accountId, String accessToken, String refreshToken) {
      this.loggedOutAccountId = accountId;
      this.loggedOutAccessToken = accessToken;
      return LogoutSessionResponse.builder().loggedOut(true).build();
    }
  }

  private final Map<UUID, Account> accountsById = new HashMap<>();
  private final List<OrganizationMembership> memberships = new ArrayList<>();
  private final List<Organization> organizations = new ArrayList<>();

  private FakeAccountConstraintGrpcAdapter grpcAdapter;
  private FakeOutboxWriter outboxWriter;
  private FakeAuthSessionService authSessionService;
  private JwtTokenProvider jwtTokenProvider;
  private AccountDeletionServiceImpl accountDeletionService;

  @BeforeEach
  void setUp() {
    accountsById.clear();
    memberships.clear();
    organizations.clear();

    grpcAdapter = new FakeAccountConstraintGrpcAdapter();
    outboxWriter = new FakeOutboxWriter();
    authSessionService = new FakeAuthSessionService();

    jwtTokenProvider = new JwtTokenProvider();
    ReflectionTestUtils.setField(jwtTokenProvider, "jwtSecret", SECRET);
    ReflectionTestUtils.setField(jwtTokenProvider, "jwtExpirationMs", 900_000L);
    ReflectionTestUtils.setField(jwtTokenProvider, "refreshExpirationMs", 604_800_000L);

    AccountRepository accountRepository =
        (AccountRepository)
            Proxy.newProxyInstance(
                AccountRepository.class.getClassLoader(),
                new Class<?>[] {AccountRepository.class},
                (proxy, method, args) -> {
                  String name = method.getName();
                  if ("existsById".equals(name)) {
                    return accountsById.containsKey((UUID) args[0]);
                  } else if ("findByIdForUpdate".equals(name) || "findById".equals(name)) {
                    return Optional.ofNullable(accountsById.get((UUID) args[0]));
                  } else if ("save".equals(name)) {
                    Account acc = (Account) args[0];
                    accountsById.put(acc.getId(), acc);
                    return acc;
                  }
                  return null;
                });

    OrganizationMembershipRepository membershipRepository =
        (OrganizationMembershipRepository)
            Proxy.newProxyInstance(
                OrganizationMembershipRepository.class.getClassLoader(),
                new Class<?>[] {OrganizationMembershipRepository.class},
                (proxy, method, args) -> {
                  String name = method.getName();
                  if ("existsByAccountIdAndStatusAndIsRepresentativeTrue".equals(name)) {
                    UUID accountId = (UUID) args[0];
                    MembershipStatus status = (MembershipStatus) args[1];
                    return memberships.stream()
                        .anyMatch(
                            m ->
                                m.getAccountId().equals(accountId)
                                    && m.getStatus() == status
                                    && m.isRepresentative());
                  } else if ("findByAccountIdAndStatus".equals(name)) {
                    UUID accountId = (UUID) args[0];
                    MembershipStatus status = (MembershipStatus) args[1];
                    return memberships.stream()
                        .filter(m -> m.getAccountId().equals(accountId) && m.getStatus() == status)
                        .toList();
                  } else if ("saveAll".equals(name)) {
                    return args[0];
                  }
                  return Collections.emptyList();
                });

    OrganizationRepository orgRepository =
        (OrganizationRepository)
            Proxy.newProxyInstance(
                OrganizationRepository.class.getClassLoader(),
                new Class<?>[] {OrganizationRepository.class},
                (proxy, method, args) -> {
                  String name = method.getName();
                  if ("existsByOwnerAccountIdAndStatusNot".equals(name)) {
                    UUID ownerId = (UUID) args[0];
                    OrganizationStatus status = (OrganizationStatus) args[1];
                    return organizations.stream()
                        .anyMatch(
                            o -> o.getOwnerAccountId().equals(ownerId) && o.getStatus() != status);
                  } else if ("findByOwnerAccountIdAndStatusNot".equals(name)) {
                    UUID ownerId = (UUID) args[0];
                    OrganizationStatus status = (OrganizationStatus) args[1];
                    return organizations.stream()
                        .filter(
                            o -> o.getOwnerAccountId().equals(ownerId) && o.getStatus() != status)
                        .toList();
                  }
                  return Collections.emptyList();
                });

    AccountDeletionEventFactory eventFactory = new AccountDeletionEventFactory();
    AccountDeletionTransactionService transactionService =
        new AccountDeletionTransactionService(
            accountRepository, membershipRepository, orgRepository, eventFactory, outboxWriter);

    accountDeletionService =
        new AccountDeletionServiceImpl(
            accountRepository,
            membershipRepository,
            orgRepository,
            grpcAdapter,
            transactionService,
            authSessionService,
            jwtTokenProvider);
  }

  private String createToken(UUID accountId) {
    return Jwts.builder()
        .subject(accountId.toString())
        .id(UUID.randomUUID().toString())
        .expiration(Date.from(Instant.now().plus(15, ChronoUnit.MINUTES)))
        .signWith(key)
        .compact();
  }

  private Account createAccount(UUID accountId) {
    Account account =
        Account.builder()
            .email("user@example.com")
            .phone("0987654321")
            .fullName("Nguyen Van A")
            .displayName("Van A")
            .passwordHash("hashed-password")
            .googleId("google-id-123")
            .avatarKey("avatars/user.jpg")
            .status(AccountStatus.ACTIVE)
            .build();
    account.setId(accountId);
    return account;
  }

  @Test
  void checkEligibility_hasUpcomingValidTickets_returnsFalseWithReason() {
    UUID accountId = UUID.randomUUID();
    accountsById.put(accountId, createAccount(accountId));
    grpcAdapter.upcomingTickets = true;

    DeletionEligibilityResponse response = accountDeletionService.checkEligibility(accountId);

    assertThat(response.isEligible()).isFalse();
    assertThat(response.getReasons())
        .anyMatch(r -> "HAS_UPCOMING_VALID_TICKETS".equals(r.getCode()));

    // Attempting to delete must throw ACCOUNT_DELETION_NOT_ELIGIBLE (409)
    String token = createToken(accountId);
    assertThatThrownBy(() -> accountDeletionService.deleteAccount(accountId, token))
        .isInstanceOf(BusinessException.class)
        .matches(
            ex ->
                ((BusinessException) ex).getErrorCode() == ErrorCode.ACCOUNT_DELETION_NOT_ELIGIBLE);
  }

  @Test
  void checkEligibility_hasPendingRefunds_returnsFalseWithReason() {
    UUID accountId = UUID.randomUUID();
    accountsById.put(accountId, createAccount(accountId));
    grpcAdapter.pendingRefunds = true;

    DeletionEligibilityResponse response = accountDeletionService.checkEligibility(accountId);

    assertThat(response.isEligible()).isFalse();
    assertThat(response.getReasons()).anyMatch(r -> "HAS_PENDING_REFUNDS".equals(r.getCode()));

    String token = createToken(accountId);
    assertThatThrownBy(() -> accountDeletionService.deleteAccount(accountId, token))
        .isInstanceOf(BusinessException.class)
        .matches(
            ex ->
                ((BusinessException) ex).getErrorCode() == ErrorCode.ACCOUNT_DELETION_NOT_ELIGIBLE);
  }

  @Test
  void checkEligibility_isOrganizationRepresentative_returnsFalseWithReason() {
    UUID accountId = UUID.randomUUID();
    accountsById.put(accountId, createAccount(accountId));

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .accountId(accountId)
            .orgId(UUID.randomUUID())
            .roleId(UUID.randomUUID())
            .status(MembershipStatus.ACTIVE)
            .isRepresentative(true)
            .build();
    memberships.add(membership);

    DeletionEligibilityResponse response = accountDeletionService.checkEligibility(accountId);

    assertThat(response.isEligible()).isFalse();
    assertThat(response.getReasons())
        .anyMatch(r -> "IS_ORGANIZATION_REPRESENTATIVE".equals(r.getCode()));

    String token = createToken(accountId);
    assertThatThrownBy(() -> accountDeletionService.deleteAccount(accountId, token))
        .isInstanceOf(BusinessException.class)
        .matches(
            ex ->
                ((BusinessException) ex).getErrorCode() == ErrorCode.ACCOUNT_DELETION_NOT_ELIGIBLE);
  }

  @Test
  void checkEligibility_isOrganizationOwner_returnsFalseWithReason() {
    UUID accountId = UUID.randomUUID();
    accountsById.put(accountId, createAccount(accountId));

    Organization org =
        Organization.builder().ownerAccountId(accountId).status(OrganizationStatus.ACTIVE).build();
    org.setId(UUID.randomUUID());
    organizations.add(org);

    DeletionEligibilityResponse response = accountDeletionService.checkEligibility(accountId);

    assertThat(response.isEligible()).isFalse();
    assertThat(response.getReasons())
        .anyMatch(r -> "IS_ORGANIZATION_REPRESENTATIVE".equals(r.getCode()));
  }

  @Test
  void checkEligibility_grpcUnavailable_throwsConstraintCheckUnavailable() {
    UUID accountId = UUID.randomUUID();
    accountsById.put(accountId, createAccount(accountId));
    grpcAdapter.failUnavailable = true;

    assertThatThrownBy(() -> accountDeletionService.checkEligibility(accountId))
        .isInstanceOf(BusinessException.class)
        .matches(
            ex ->
                ((BusinessException) ex).getErrorCode()
                    == ErrorCode.ACCOUNT_CONSTRAINT_CHECK_UNAVAILABLE);
  }

  @Test
  void checkEligibility_accountNotFound_throwsResourceNotFound() {
    UUID missingId = UUID.randomUUID();

    assertThatThrownBy(() -> accountDeletionService.checkEligibility(missingId))
        .isInstanceOf(ResourceNotFoundException.class);
  }

  @Test
  void deleteAccount_noConstraints_anonymizesAccountAndWritesOutbox() {
    UUID accountId = UUID.randomUUID();
    Account account = createAccount(accountId);
    accountsById.put(accountId, account);

    OrganizationMembership member =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .accountId(accountId)
            .orgId(UUID.randomUUID())
            .roleId(UUID.randomUUID())
            .status(MembershipStatus.ACTIVE)
            .isRepresentative(false)
            .build();
    memberships.add(member);

    String token = createToken(accountId);

    DeleteAccountResponse response = accountDeletionService.deleteAccount(accountId, token);

    assertThat(response).isNotNull();
    assertThat(response.isDeleted()).isTrue();

    // Check account anonymization
    Account savedAccount = accountsById.get(accountId);
    assertThat(savedAccount.getStatus()).isEqualTo(AccountStatus.DELETED);
    assertThat(savedAccount.getDeletedAt()).isNotNull();
    assertThat(savedAccount.getEmail())
        .isEqualTo("deleted+" + accountId + "@deleted.tickeasy.local");
    assertThat(savedAccount.getPhone()).isNull();
    assertThat(savedAccount.getFullName()).isEqualTo("Deleted User");
    assertThat(savedAccount.getDisplayName()).isEqualTo("Deleted User");
    assertThat(savedAccount.getPasswordHash()).isNull();
    assertThat(savedAccount.getGoogleId()).isNull();
    assertThat(savedAccount.getAvatarKey()).isNull();

    // Check membership updated
    assertThat(member.getStatus()).isEqualTo(MembershipStatus.IN_ACTIVE);
    assertThat(member.getLeftAt()).isNotNull();

    // Check outbox message written
    assertThat(outboxWriter.writtenMessages).hasSize(1);
    OutboxMessage msg = outboxWriter.writtenMessages.getFirst();
    assertThat(msg.aggregateType()).isEqualTo("ACCOUNT");
    assertThat(msg.aggregateId()).isEqualTo(accountId.toString());
    assertThat(msg.eventType()).isEqualTo("ACCOUNT_DELETED");

    // Check auth session logout invoked
    assertThat(authSessionService.loggedOutAccountId).isEqualTo(accountId);
    assertThat(authSessionService.loggedOutAccessToken).isEqualTo(token);
  }

  @Test
  void deleteAccount_invalidToken_throwsUnauthorized() {
    UUID accountId = UUID.randomUUID();
    accountsById.put(accountId, createAccount(accountId));

    // Invalid token format
    assertThatThrownBy(() -> accountDeletionService.deleteAccount(accountId, "bad-token"))
        .isInstanceOf(UnauthorizedException.class);

    // Token subject mismatch
    String token = createToken(UUID.randomUUID());
    assertThatThrownBy(() -> accountDeletionService.deleteAccount(accountId, token))
        .isInstanceOf(UnauthorizedException.class);
  }
}
