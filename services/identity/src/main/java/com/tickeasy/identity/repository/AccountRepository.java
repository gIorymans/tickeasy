package com.tickeasy.identity.repository;

import com.tickeasy.identity.model.entity.Account;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

@Repository
public interface AccountRepository extends JpaRepository<Account, UUID> {

  Optional<Account> findByEmail(String email);

  Optional<Account> findByGoogleId(String googleId);

  Optional<Account> findByEmailIgnoreCase(String email);

  boolean existsByEmail(String email);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select account from Account account where account.id = :accountId")
  Optional<Account> findByIdForUpdate(UUID accountId);

  /** Admin quick search; {@code pattern} is a lowercase LIKE pattern escaped with '!'. */
  @Query(
      "select account from Account account where lower(account.email) like :pattern escape '!'"
          + " order by account.email")
  List<Account> searchByEmail(String pattern, Pageable pageable);
}
