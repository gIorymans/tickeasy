package com.tickeasy.identity.repository;

import com.tickeasy.identity.model.entity.SystemParameter;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SystemParameterRepository extends JpaRepository<SystemParameter, UUID> {
  List<SystemParameter> findByParameterGroup(String parameterGroup);
}
