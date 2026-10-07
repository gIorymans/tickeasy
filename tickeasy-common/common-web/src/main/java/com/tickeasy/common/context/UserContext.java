package com.tickeasy.common.context;

import java.util.List;
import java.util.UUID;

public class UserContext {
    private final UUID userId;
    private final List<String> roles;

    public UserContext(UUID userId, List<String> roles) {
        this.userId = userId;
        this.roles = roles;
    }

    public UUID getUserId() {
        return userId;
    }

    public List<String> getRoles() {
        return roles;
    }
}
