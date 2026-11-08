package com.tickeasy.identity.repository;

import com.tickeasy.identity.model.entity.Account;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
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
}
