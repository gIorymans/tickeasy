package com.tickeasy.identity.service;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.UnauthorizedException;
import com.tickeasy.identity.config.GoogleOAuthProperties;
import com.tickeasy.identity.model.dto.GoogleOAuthProfile;
import com.tickeasy.identity.model.dto.response.AuthSessionResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.model.mapper.AccountMapper;
import com.tickeasy.identity.repository.AccountRepository;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class GoogleOAuthAccountService {

  private final AccountRepository accountRepository;
  private final AccountMapper accountMapper;
  private final AuthSessionTokenService authSessionTokenService;
  private final GoogleOAuthProperties googleOAuthProperties;

  /** Links or creates the account for a verified Google profile without issuing browser tokens. */
  @Transactional
  public UUID linkOrCreate(GoogleOAuthProfile profile) {
    Account account = findAccount(profile).orElse(null);
    if (account == null) {
      account = createAccount(profile);
    } else {
      validateActive(account);
      if (account.getGoogleId() == null) {
        account.setGoogleId(profile.getGoogleId());
        account = accountRepository.saveAndFlush(account);
      }
    }

    return account.getId();
  }

  /** Issues a session after the short-lived OAuth handoff code has been consumed. */
  @Transactional(readOnly = true)
  public AuthSessionResponse authenticate(UUID accountId) {
    Account account = accountRepository.findById(accountId).orElseThrow(UnauthorizedException::new);
    validateActive(account);
    return authSessionTokenService.createSession(account);
  }

  private Optional<Account> findAccount(GoogleOAuthProfile profile) {
    Optional<Account> byGoogleId = accountRepository.findByGoogleId(profile.getGoogleId());
    return byGoogleId.isPresent() ? byGoogleId : accountRepository.findByEmail(profile.getEmail());
  }

  private Account createAccount(GoogleOAuthProfile profile) {
    return accountRepository.saveAndFlush(
        accountMapper.toGoogleAccount(profile, googleOAuthProperties.getTermsVersion()));
  }

  private void validateActive(Account account) {
    if (account.getStatus() != AccountStatus.ACTIVE) {
      throw new BusinessException(ErrorCode.AUTH_ACCOUNT_LOCKED);
    }
  }
}
