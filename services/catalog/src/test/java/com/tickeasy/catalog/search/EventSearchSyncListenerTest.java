package com.tickeasy.catalog.search;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class EventSearchSyncListenerTest {

  @Test
  void onSyncRequestedDelegatesEachEventId() {
    EventSearchSynchronizer synchronizer = mock(EventSearchSynchronizer.class);
    EventSearchSyncListener listener = new EventSearchSyncListener(synchronizer);

    UUID id1 = UUID.randomUUID();
    UUID id2 = UUID.randomUUID();
    listener.onSyncRequested(new EventSearchSyncRequestedEvent(Set.of(id1, id2)));

    verify(synchronizer).synchronizeEvent(id1);
    verify(synchronizer).synchronizeEvent(id2);
  }

  @Test
  void onSyncRequestedIgnoresNullOrEmpty() {
    EventSearchSynchronizer synchronizer = mock(EventSearchSynchronizer.class);
    EventSearchSyncListener listener = new EventSearchSyncListener(synchronizer);

    listener.onSyncRequested(null);
    listener.onSyncRequested(new EventSearchSyncRequestedEvent((UUID) null));

    verifyNoInteractions(synchronizer);
  }
}
