package com.tickeasy.identity.model.dto.response;

/** Payout bank account; the account number is masked except its last four digits. */
public record AdminOrganizationPayoutAccountResponse(
    String bankCode, String bankName, String accountNumber, String accountHolder) {}
