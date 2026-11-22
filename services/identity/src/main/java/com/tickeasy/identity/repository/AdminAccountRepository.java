package com.tickeasy.identity.repository;

import com.tickeasy.identity.model.entity.Account;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

/** Read side of the admin account screens: filtered listing and batch lookups. */
public interface AdminAccountRepository
    extends Repository<Account, UUID>, JpaSpecificationExecutor<Account> {

  Optional<Account> findById(UUID accountId);

  List<Account> findAllById(Iterable<UUID> accountIds);

  Account saveAndFlush(Account account);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select account from Account account where account.id = :accountId")
  Optional<Account> findByIdForUpdate(UUID accountId);

  /** Accounts among {@code accountIds} that hold at least one platform role. */
  @Query(
      "select distinct role.id.accountId from PlatformStaffRole role"
          + " where role.id.accountId in :accountIds")
  List<UUID> findPlatformStaffAccountIds(Collection<UUID> accountIds);
}
