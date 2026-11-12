package com.tickeasy.identity.service;

import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.identity.model.dto.request.AdminAuditLogQuery;
import com.tickeasy.identity.model.dto.response.AdminAuditLogResponse;
import com.tickeasy.identity.model.enums.AdminAuditAction;
import com.tickeasy.identity.model.enums.AdminAuditTargetType;
import java.util.Map;
import java.util.UUID;

/** Writes and reads the append-only audit trail of platform staff actions. */
public interface AdminAuditLogService {

  /**
   * Appends one entry in the caller's transaction, so the entry and the audited action commit or
   * roll back together.
   *
   * @param actorAccountId staff account, or null for an automatic system action
   * @param note reason entered by the staff member, if any
   * @param metadata extra non-sensitive facts about the action, if any
   */
  void record(
      UUID actorAccountId,
      AdminAuditAction action,
      AdminAuditTargetType targetType,
      String targetId,
      String note,
      Map<String, Object> metadata);

  PageResponse<AdminAuditLogResponse> listAuditLogs(
      UUID staffAccountId, AdminAuditLogQuery query, PageRequest pageRequest);
}
