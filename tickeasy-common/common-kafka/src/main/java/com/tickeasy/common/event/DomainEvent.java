package com.tickeasy.common.event;

import java.time.Instant;
import java.util.UUID;

import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
public abstract class DomainEvent<T> {
    private UUID eventId;
    private String eventType;
    private Instant timestamp;
    private String aggregateId;
    private T payload;

    protected DomainEvent(String eventType, String aggregateId, T payload) {
        this.eventId = UUID.randomUUID();
        this.eventType = eventType;
        this.timestamp = Instant.now();
        this.aggregateId = aggregateId;
        this.payload = payload;
    }
}
