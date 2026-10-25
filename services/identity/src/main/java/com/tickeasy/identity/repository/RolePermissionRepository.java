package com.tickeasy.identity.repository;

import com.tickeasy.identity.model.entity.RolePermission;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RolePermissionRepository
    extends JpaRepository<RolePermission, RolePermission.RolePermissionId> {
  List<RolePermission> findByIdRoleId(UUID id);

  List<RolePermission> findByIdPermissionCode(String code);
}
