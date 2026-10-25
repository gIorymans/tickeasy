package com.tickeasy.identity.repository;

import com.tickeasy.identity.model.entity.Permission;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface PermissionRepository extends JpaRepository<Permission, String> {

  List<Permission> findByModule(String module);
}
