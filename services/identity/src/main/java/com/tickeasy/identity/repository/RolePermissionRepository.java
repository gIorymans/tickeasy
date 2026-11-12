package com.tickeasy.identity.repository;

import com.tickeasy.identity.model.entity.RolePermission;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface RolePermissionRepository
    extends JpaRepository<RolePermission, RolePermission.RolePermissionId> {

  List<RolePermission> findByIdRoleId(UUID roleId);

  List<RolePermission> findByIdRoleIdIn(Collection<UUID> roleIds);

  List<RolePermission> findByIdPermissionCode(String permissionCode);
}
