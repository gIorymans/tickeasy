package com.tickeasy.identity.controller;

import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.identity.grpc.AccountPurchaseGrpcAdapter;
import com.tickeasy.identity.model.dto.request.AdminAccountQuery;
import com.tickeasy.identity.model.dto.request.ChangeAccountStatusRequest;
import com.tickeasy.identity.model.dto.response.AdminAccountDetailResponse;
import com.tickeasy.identity.model.dto.response.AdminAccountListResponse;
import com.tickeasy.identity.service.AdminAccountService;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Platform staff management of accounts. Every endpoint checks platform staff access in the
 * database and answers 403 IDENTITY_PLATFORM_STAFF_REQUIRED to anyone else.
 */
@RestController
@RequestMapping("/api/v1/admin/accounts")
@RequiredArgsConstructor
public class AdminAccountController {

  private final AdminAccountService accountService;
  private final AccountPurchaseGrpcAdapter purchases;

  /** Accounts newest first unless sorted otherwise, with per-status counts for the tabs. */
  @GetMapping
  public ResponseEntity<ApiResponse<AdminAccountListResponse>> listAccounts(
      @Valid AdminAccountQuery query, @Valid PageRequest pageRequest) {
    AdminAccountListResponse accounts =
        accountService.listAccounts(currentAccountId(), query, pageRequest);
    return ResponseEntity.ok(ApiResponse.success(accounts));
  }

  @GetMapping("/{accountId}")
  public ResponseEntity<ApiResponse<AdminAccountDetailResponse>> getAccount(
      @PathVariable UUID accountId) {
    AdminAccountDetailResponse account = accountService.getAccount(currentAccountId(), accountId);
    return ResponseEntity.ok(ApiResponse.success(withPurchases(account)));
  }

  /** Locks an ACTIVE account, revokes its sessions and publishes ACCOUNT_LOCKED. */
  @PostMapping("/{accountId}/lock")
  public ResponseEntity<ApiResponse<AdminAccountDetailResponse>> lockAccount(
      @PathVariable UUID accountId, @Valid @RequestBody ChangeAccountStatusRequest request) {
    AdminAccountDetailResponse account =
        accountService.lockAccount(currentAccountId(), accountId, request);
    return ResponseEntity.ok(ApiResponse.success(withPurchases(account)));
  }

  /** Reactivates a LOCKED account and publishes ACCOUNT_UNLOCKED. */
  @PostMapping("/{accountId}/unlock")
  public ResponseEntity<ApiResponse<AdminAccountDetailResponse>> unlockAccount(
      @PathVariable UUID accountId, @Valid @RequestBody ChangeAccountStatusRequest request) {
    AdminAccountDetailResponse account =
        accountService.unlockAccount(currentAccountId(), accountId, request);
    return ResponseEntity.ok(ApiResponse.success(withPurchases(account)));
  }

  /** Read after the service returned, so no database transaction waits on another service. */
  private AdminAccountDetailResponse withPurchases(AdminAccountDetailResponse account) {
    AccountPurchaseGrpcAdapter.Purchases found = purchases.findPurchases(account.id());
    return account.withPurchases(found.orderCount(), found.validTicketCount());
  }

  private UUID currentAccountId() {
    return UserContextHolder.require().getUserId();
  }
}
