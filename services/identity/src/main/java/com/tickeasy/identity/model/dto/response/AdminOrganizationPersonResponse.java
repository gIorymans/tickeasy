package com.tickeasy.identity.model.dto.response;

import java.util.UUID;

/** An account shown by id, display name and email: a representative, member or acting staff. */
public record AdminOrganizationPersonResponse(UUID accountId, String name, String email) {}
