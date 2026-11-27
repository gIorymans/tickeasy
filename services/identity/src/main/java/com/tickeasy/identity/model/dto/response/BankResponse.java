package com.tickeasy.identity.model.dto.response;

/** A bank an organizer can receive payouts at; code is what the payout account stores. */
public record BankResponse(String code, String name) {}
