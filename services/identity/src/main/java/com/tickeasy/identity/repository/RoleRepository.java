package com.tickeasy.identity.repository;

import com.tickeasy.identity.model.entity.Role;
import com.tickeasy.identity.model.enums.RoleScope;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface RoleRepository extends JpaRepository<Role, UUID> {

  Optional<Role> findByCode(String code);

  List<Role> findByScope(RoleScope scope);

  List<Role> findByOrgId(UUID orgId);
}
