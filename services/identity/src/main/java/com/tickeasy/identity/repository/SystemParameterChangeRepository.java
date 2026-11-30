package com.tickeasy.identity.repository;

import com.tickeasy.identity.model.entity.SystemParameterChange;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SystemParameterChangeRepository
    extends JpaRepository<SystemParameterChange, UUID> {
  Page<SystemParameterChange> findByParameterGroup(String parameterGroup, Pageable pageable);
}
