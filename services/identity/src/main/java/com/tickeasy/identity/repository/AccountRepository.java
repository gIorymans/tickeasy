package com.tickeasy.identity.repository;

import com.tickeasy.identity.model.entity.Account;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface AccountRepository extends JpaRepository<Account, UUID> {

  Optional<Account> findByEmail(String email);

  Optional<Account> findByGoogleId(String googleId);

  boolean existsByEmail(String email);
}
