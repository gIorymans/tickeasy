package com.tickeasy.catalog.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.tickeasy.catalog.model.dto.event.LocalizedText;
import com.tickeasy.catalog.model.dto.event.PublicEventDetailResponse;
import com.tickeasy.catalog.model.dto.event.PublicEventSuggestionResponse;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.redis.config.BlockingRedisConfig;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.serializer.RedisSerializer;

class PublicEventRedisSerializationTest {
  @Test
  @SuppressWarnings("unchecked")
  void roundTripsRecordDetailsAndMutablePageWrappers() throws Exception {
    RedisSerializer<Object> serializer =
        (RedisSerializer<Object>)
            new BlockingRedisConfig()
                .redisTemplate(mock(RedisConnectionFactory.class))
                .getValueSerializer();
    PublicEventDetailResponse detail =
        new ObjectMapper()
            .registerModule(new JavaTimeModule())
            .readValue(
                """
            {"id":"event-1","slug":"example","updatedAt":"2026-10-31T00:00:00Z",
             "name":{"vi":"Example","en":"Example"},
             "sessions":[{"id":"session-1","sessionNo":1,
                          "startsAt":"2026-11-01T00:00:00Z","status":"SCHEDULED"}]}
            """,
                PublicEventDetailResponse.class);
    assertThat(serializer.deserialize(serializer.serialize(detail))).isEqualTo(detail);
    PageResponse<PublicEventDetailResponse> page = PageResponse.of(List.of(detail), 0, 20, 1);
    assertThat(serializer.deserialize(serializer.serialize(page))).isEqualTo(page);
    assertThat(serializer.deserialize(serializer.serialize("plain-value")))
        .isEqualTo("plain-value");
  }

  @Test
  @SuppressWarnings("unchecked")
  void roundTripsSuggestionListsStoredAsMutableLists() {
    RedisSerializer<Object> serializer =
        (RedisSerializer<Object>)
            new BlockingRedisConfig()
                .redisTemplate(mock(RedisConnectionFactory.class))
                .getValueSerializer();
    List<PublicEventSuggestionResponse> suggestions =
        new ArrayList<>(
            List.of(
                new PublicEventSuggestionResponse(
                    "event-1", "example", new LocalizedText("Vi du", "Example"))));
    assertThat(serializer.deserialize(serializer.serialize(suggestions))).isEqualTo(suggestions);
    List<PublicEventSuggestionResponse> none = new ArrayList<>();
    assertThat(serializer.deserialize(serializer.serialize(none))).isEqualTo(none);
  }
}
