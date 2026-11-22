package com.tickeasy.identity.service;

import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.identity.model.dto.request.AdminAccountQuery;
import com.tickeasy.identity.model.dto.request.ChangeAccountStatusRequest;
import com.tickeasy.identity.model.dto.response.AdminAccountDetailResponse;
import com.tickeasy.identity.model.dto.response.AdminAccountListResponse;
import java.util.UUID;

/** Platform staff view and lock state of accounts (account-authorization-business.md 2.3). */
public interface AdminAccountService {

  AdminAccountListResponse listAccounts(
      UUID staffAccountId, AdminAccountQuery query, PageRequest pageRequest);

  AdminAccountDetailResponse getAccount(UUID staffAccountId, UUID accountId);

  AdminAccountDetailResponse lockAccount(
      UUID staffAccountId, UUID accountId, ChangeAccountStatusRequest request);

  AdminAccountDetailResponse unlockAccount(
      UUID staffAccountId, UUID accountId, ChangeAccountStatusRequest request);
}
