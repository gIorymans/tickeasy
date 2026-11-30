package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.SystemParameter;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SystemParameterRepository extends JpaRepository<SystemParameter, UUID> {
  List<SystemParameter> findByParameterGroup(String parameterGroup);
}
