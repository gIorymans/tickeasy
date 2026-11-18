package com.tickeasy.catalog.search;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import co.elastic.clients.elasticsearch._types.SortOrder;
import co.elastic.clients.elasticsearch._types.query_dsl.BoolQuery;
import co.elastic.clients.elasticsearch._types.query_dsl.TextQueryType;
import com.tickeasy.catalog.model.dto.event.PublicEventQuery;
import io.micrometer.observation.ObservationRegistry;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.elasticsearch.client.elc.NativeQuery;
import org.springframework.data.elasticsearch.core.ElasticsearchOperations;
import org.springframework.data.elasticsearch.core.SearchHits;

class EventSearchClientTest {
  private static final Instant NOW = Instant.parse("2026-10-30T10:00:00Z");
  private final ElasticsearchOperations elasticsearch = mock(ElasticsearchOperations.class);
  private final EventSearchClient client =
      new EventSearchClient(elasticsearch, ObservationRegistry.NOOP);

  @BeforeEach
  @SuppressWarnings("unchecked")
  void setUp() {
    SearchHits<EventSearchDocument> hits = mock(SearchHits.class);
    when(hits.getSearchHits()).thenReturn(List.of());
    when(elasticsearch.search(any(NativeQuery.class), eq(EventSearchDocument.class)))
        .thenReturn(hits);
  }

  @Test
  void listKeepsAllFiltersInclusiveBoundsAndStableSort() {
    PublicEventQuery request = new PublicEventQuery();
    request.setQ("live music");
    request.setCity("HCM");
    request.setCategory("music");
    request.setFeatured(false);
    request.setStartsFrom(NOW.minusSeconds(60));
    request.setStartsTo(NOW.plusSeconds(3600));
    request.setPriceMin(0L);
    request.setPriceMax(500_000L);
    request.setSort("-minPrice");
    request.setPage(2);
    request.setSize(10);
    client.search(EventSearchCriteria.from(request), NOW);

    NativeQuery query = capturedQuery();
    BoolQuery bool = query.getQuery().bool();
    assertThat(bool.must().getFirst().multiMatch().type()).isEqualTo(TextQueryType.BestFields);
    assertThat(bool.must().getFirst().multiMatch().fields())
        .containsExactly("nameVi^3", "nameEn^3", "venueNameVi", "venueNameEn");
    assertThat(bool.filter()).hasSize(5);
    assertThat(bool.filter().get(0).term().value().stringValue()).isEqualTo("HCM");
    assertThat(bool.filter().get(1).term().value().stringValue()).isEqualTo("music");
    assertThat(bool.filter().get(2).term().value().booleanValue()).isFalse();
    assertThat(bool.filter().get(3).range().date().gte()).isEqualTo(NOW.toString());
    assertThat(bool.filter().get(3).range().date().lte())
        .isEqualTo(NOW.plusSeconds(3600).toString());
    assertThat(bool.filter().get(4).range().number().gte()).isEqualTo(0.0);
    assertThat(bool.filter().get(4).range().number().lte()).isEqualTo(500_000.0);
    assertThat(query.getSortOptions().getFirst().field().field()).isEqualTo("minPrice");
    assertThat(query.getSortOptions().getFirst().field().order()).isEqualTo(SortOrder.Desc);
    assertThat(query.getSortOptions().getLast().field().field()).isEqualTo("eventId");
    assertThat(query.getPageable().getOffset()).isEqualTo(20);
    assertThat(query.getTrackTotalHits()).isTrue();
  }

  @Test
  void explicitHistoricalWindowIsKeptWhenUpcomingIsFalse() {
    PublicEventQuery request = new PublicEventQuery();
    request.setUpcoming(false);
    request.setStartsFrom(NOW.minusSeconds(3600));
    request.setStartsTo(NOW.minusSeconds(60));
    client.search(EventSearchCriteria.from(request), NOW);

    var range = capturedQuery().getQuery().bool().filter().getFirst().range().date();
    assertThat(range.gte()).isEqualTo(request.getStartsFrom().toString());
    assertThat(range.lte()).isEqualTo(request.getStartsTo().toString());
  }

  @Test
  void disablingUpcomingWithoutDatesDoesNotAddSessionFilter() {
    PublicEventQuery request = new PublicEventQuery();
    request.setUpcoming(false);
    client.search(EventSearchCriteria.from(request), NOW);
    assertThat(capturedQuery().getQuery().bool().filter()).isEmpty();
  }

  @Test
  void suggestionsKeepPrefixMatchingUpcomingFilterAndLimit() {
    client.suggest("live mu", 7, NOW);
    NativeQuery query = capturedQuery();
    BoolQuery bool = query.getQuery().bool();
    assertThat(bool.must().getFirst().multiMatch().type()).isEqualTo(TextQueryType.BoolPrefix);
    assertThat(bool.must().getFirst().multiMatch().query()).isEqualTo("live mu");
    assertThat(bool.filter().getFirst().range().date().gte()).isEqualTo(NOW.toString());
    assertThat(query.getPageable().getPageSize()).isEqualTo(7);
    assertThat(query.getSourceFilter().getIncludes())
        .containsExactly("eventId", "slug", "nameVi", "nameEn");
    assertThat(query.getSortOptions().getLast().field().field()).isEqualTo("eventId");
  }

  @Test
  void citiesCollapseUpcomingEventsByCity() {
    client.cities(100, NOW);
    NativeQuery query = capturedQuery();
    assertThat(query.getFieldCollapse().field()).isEqualTo("cityCode");
    assertThat(query.getQuery().bool().filter().getFirst().range().date().gte())
        .isEqualTo(NOW.toString());
    assertThat(query.getSourceFilter().getIncludes())
        .containsExactly("cityCode", "cityNameVi", "cityNameEn");
  }

  private NativeQuery capturedQuery() {
    ArgumentCaptor<NativeQuery> captor = ArgumentCaptor.forClass(NativeQuery.class);
    verify(elasticsearch).search(captor.capture(), eq(EventSearchDocument.class));
    return captor.getValue();
  }
}
