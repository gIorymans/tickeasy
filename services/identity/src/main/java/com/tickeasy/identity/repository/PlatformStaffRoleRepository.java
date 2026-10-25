package com.tickeasy.identity.repository;

import com.tickeasy.identity.model.entity.PlatformStaffRole;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PlatformStaffRoleRepository
    extends JpaRepository<PlatformStaffRole, PlatformStaffRole.PlatformStaffRoleId> {
  List<PlatformStaffRole> findByIdAccountId(UUID id);

  List<PlatformStaffRole> findByIdRoleId(UUID id);
}
