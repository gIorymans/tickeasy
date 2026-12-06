package com.tickeasy.catalog.service.support;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tickeasy.catalog.cache.PublicEventCache;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.repository.EventRepository;
import com.tickeasy.catalog.search.EventSearchSyncRequestedEvent;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;

class GuardedEventWriterTest {

  private EventRepository events;
  private PublicEventCache publicCache;
  private ApplicationEventPublisher eventPublisher;
  private GuardedEventWriter writer;

  @BeforeEach
  void setUp() {
    events = mock(EventRepository.class);
    publicCache = mock(PublicEventCache.class);
    eventPublisher = mock(ApplicationEventPublisher.class);
    writer = new GuardedEventWriter(events, publicCache, eventPublisher);
  }

  @Test
  void updateContentEvictsCacheAndPublishesSyncEvent() {
    UUID eventId = UUID.randomUUID();
    Event event = Event.builder().id(eventId).slug("my-event").build();
    when(events.updateContentIfUnchanged(event)).thenReturn(Optional.of(event));

    writer.updateContent(event);

    verify(publicCache).evictDetail("my-event");
    verify(eventPublisher).publishEvent(new EventSearchSyncRequestedEvent(eventId));
  }

  @Test
  void touchEvictsCacheAndPublishesSyncEvent() {
    UUID eventId = UUID.randomUUID();
    Event event = Event.builder().id(eventId).slug("my-event").build();
    when(events.touchIfUnchanged(event)).thenReturn(true);

    writer.touch(event);

    verify(publicCache).evictDetail("my-event");
    verify(eventPublisher).publishEvent(new EventSearchSyncRequestedEvent(eventId));
  }
}
