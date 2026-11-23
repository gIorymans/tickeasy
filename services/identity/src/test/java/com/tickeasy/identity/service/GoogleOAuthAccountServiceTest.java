package com.tickeasy.identity.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.identity.config.GoogleOAuthProperties;
import com.tickeasy.identity.model.dto.GoogleOAuthProfile;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.model.mapper.AccountMapperImpl;
import com.tickeasy.identity.repository.AccountRepository;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

/**
 * Account side of Google sign-in (account-authorization-business.md 2.1): an existing email signs
 * in to that account instead of creating a duplicate, and a new account records the terms version.
 */
class GoogleOAuthAccountServiceTest {

  private static final GoogleOAuthProfile PROFILE =
      GoogleOAuthProfile.builder()
          .googleId("google-1")
          .email("buyer@gmail.com")
          .fullName("Buyer")
          .build();

  private AccountRepository accountRepository;
  private GoogleOAuthAccountService service;

  @BeforeEach
  void setUp() {
    accountRepository = mock(AccountRepository.class);
    when(accountRepository.saveAndFlush(any(Account.class)))
        .thenAnswer(
            invocation -> {
              Account account = invocation.getArgument(0);
              if (account.getId() == null) {
                account.setId(UUID.randomUUID());
              }
              return account;
            });
    GoogleOAuthProperties properties = new GoogleOAuthProperties();
    properties.setTermsVersion("v1.0");
    service =
        new GoogleOAuthAccountService(
            accountRepository,
            new AccountMapperImpl(),
            mock(AuthSessionTokenService.class),
            properties);
  }

  private static Account existingAccount(String googleId, AccountStatus status) {
    Account account =
        Account.builder().email(PROFILE.getEmail()).googleId(googleId).status(status).build();
    account.setId(UUID.randomUUID());
    return account;
  }

  @Test
  void newEmailCreatesActiveAccountWithTermsVersion() {
    when(accountRepository.findByGoogleId("google-1")).thenReturn(Optional.empty());
    when(accountRepository.findByEmail("buyer@gmail.com")).thenReturn(Optional.empty());

    service.linkOrCreate(PROFILE);

    ArgumentCaptor<Account> saved = ArgumentCaptor.forClass(Account.class);
    verify(accountRepository).saveAndFlush(saved.capture());
    Account account = saved.getValue();
    assertThat(account.getGoogleId()).isEqualTo("google-1");
    assertThat(account.getEmail()).isEqualTo("buyer@gmail.com");
    assertThat(account.getDisplayName()).isEqualTo("Buyer");
    assertThat(account.getStatus()).isEqualTo(AccountStatus.ACTIVE);
    assertThat(account.getPasswordHash()).isNull();
    assertThat(account.getTermsAcceptedAt()).isNotNull();
    assertThat(account.getTermsVersion()).isEqualTo("v1.0");
  }

  @Test
  void existingEmailAccountIsLinkedNotDuplicated() {
    Account account = existingAccount(null, AccountStatus.ACTIVE);
    when(accountRepository.findByGoogleId("google-1")).thenReturn(Optional.empty());
    when(accountRepository.findByEmail("buyer@gmail.com")).thenReturn(Optional.of(account));

    UUID accountId = service.linkOrCreate(PROFILE);

    assertThat(accountId).isEqualTo(account.getId());
    assertThat(account.getGoogleId()).isEqualTo("google-1");
    verify(accountRepository).saveAndFlush(account);
  }

  @Test
  void alreadyLinkedAccountSignsInWithoutWrites() {
    Account account = existingAccount("google-1", AccountStatus.ACTIVE);
    when(accountRepository.findByGoogleId("google-1")).thenReturn(Optional.of(account));

    assertThat(service.linkOrCreate(PROFILE)).isEqualTo(account.getId());
    verify(accountRepository, never()).saveAndFlush(any());
  }

  @Test
  void lockedAccountIsRejected() {
    Account account = existingAccount("google-1", AccountStatus.LOCKED);
    when(accountRepository.findByGoogleId("google-1")).thenReturn(Optional.of(account));

    assertThatThrownBy(() -> service.linkOrCreate(PROFILE))
        .isInstanceOf(BusinessException.class)
        .extracting(exception -> ((BusinessException) exception).getErrorCode())
        .isEqualTo(ErrorCode.AUTH_ACCOUNT_LOCKED);
  }
}
