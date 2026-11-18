package com.tickeasy.catalog.search;

import co.elastic.clients.elasticsearch._types.FieldValue;
import co.elastic.clients.elasticsearch._types.SortOptions;
import co.elastic.clients.elasticsearch._types.SortOrder;
import co.elastic.clients.elasticsearch._types.query_dsl.BoolQuery;
import co.elastic.clients.elasticsearch._types.query_dsl.DateRangeQuery;
import co.elastic.clients.elasticsearch._types.query_dsl.MultiMatchQuery;
import co.elastic.clients.elasticsearch._types.query_dsl.NumberRangeQuery;
import co.elastic.clients.elasticsearch._types.query_dsl.Operator;
import co.elastic.clients.elasticsearch._types.query_dsl.Query;
import co.elastic.clients.elasticsearch._types.query_dsl.TextQueryType;
import co.elastic.clients.elasticsearch.core.search.FieldCollapse;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.common.exception.ErrorCode;
import io.micrometer.observation.Observation;
import io.micrometer.observation.ObservationRegistry;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.elasticsearch.NoSuchIndexException;
import org.springframework.data.elasticsearch.client.elc.NativeQuery;
import org.springframework.data.elasticsearch.client.elc.NativeQueryBuilder;
import org.springframework.data.elasticsearch.core.ElasticsearchOperations;
import org.springframework.data.elasticsearch.core.SearchHit;
import org.springframework.data.elasticsearch.core.SearchHits;
import org.springframework.data.elasticsearch.core.query.FetchSourceFilter;
import org.springframework.stereotype.Component;

/**
 * Read side of the public event index. Builds bounded queries only from validated criteria; user
 * text reaches Elasticsearch through {@code multi_match}, never through query-string syntax.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class EventSearchClient {
  private static final List<String> SEARCH_FIELDS =
      List.of("nameVi^3", "nameEn^3", "venueNameVi", "venueNameEn");
  private static final List<String> SUGGEST_FIELDS = List.of("nameVi", "nameEn");
  private static final String[] SUGGEST_SOURCE = {"eventId", "slug", "nameVi", "nameEn"};
  private static final String[] CITY_SOURCE = {"cityCode", "cityNameVi", "cityNameEn"};

  private final ElasticsearchOperations elasticsearch;
  private final ObservationRegistry observations;

  /** One page of hits and the total number of matches. */
  public record Result(List<EventSearchDocument> items, long total) {
    static Result empty() {
      return new Result(List.of(), 0);
    }
  }

  /**
   * Searches published events.
   *
   * @param now reference instant for the {@code upcoming} filter
   * @throws EventException {@code CATALOG_EVENT_SEARCH_UNAVAILABLE} if Elasticsearch fails
   */
  public Result search(EventSearchCriteria criteria, Instant now) {
    BoolQuery.Builder bool = new BoolQuery.Builder();
    if (criteria.keyword() != null) {
      MultiMatchQuery.Builder keywordQuery = new MultiMatchQuery.Builder();
      keywordQuery.query(criteria.keyword());
      keywordQuery.fields(SEARCH_FIELDS);
      keywordQuery.type(TextQueryType.BestFields);
      keywordQuery.operator(Operator.And);
      bool.must(keywordQuery.build()._toQuery());
    }
    if (criteria.city() != null) {
      bool.filter(f -> f.term(t -> t.field("cityCode").value(criteria.city())));
    }
    if (criteria.category() != null) {
      bool.filter(f -> f.term(t -> t.field("categorySlug").value(criteria.category())));
    }
    if (criteria.featured() != null) {
      bool.filter(f -> f.term(t -> t.field("featured").value(criteria.featured())));
    }
    Instant startsFrom = criteria.startsFrom();
    if (criteria.upcoming() && (startsFrom == null || startsFrom.isBefore(now))) {
      startsFrom = now;
    }
    if (startsFrom != null || criteria.startsTo() != null) {
      DateRangeQuery.Builder sessionRange = new DateRangeQuery.Builder();
      sessionRange.field("sessionStartsAt");
      if (startsFrom != null) {
        sessionRange.gte(format(startsFrom));
      }
      if (criteria.startsTo() != null) {
        sessionRange.lte(format(criteria.startsTo()));
      }
      DateRangeQuery dateRange = sessionRange.build();
      bool.filter(f -> f.range(r -> r.date(dateRange)));
    }
    if (criteria.priceMin() != null || criteria.priceMax() != null) {
      NumberRangeQuery.Builder priceRange = new NumberRangeQuery.Builder();
      priceRange.field("minPrice");
      if (criteria.priceMin() != null) {
        priceRange.gte(criteria.priceMin().doubleValue());
      }
      if (criteria.priceMax() != null) {
        priceRange.lte(criteria.priceMax().doubleValue());
      }
      NumberRangeQuery numberRange = priceRange.build();
      bool.filter(f -> f.range(r -> r.number(numberRange)));
    }
    Query filters = bool.build()._toQuery();
    NativeQueryBuilder queryBuilder = new NativeQueryBuilder();
    queryBuilder.withQuery(filters);
    queryBuilder.withSort(sorts(criteria));
    queryBuilder.withPageable(PageRequest.of(criteria.page(), criteria.pageSize()));
    queryBuilder.withTrackTotalHits(true);
    NativeQuery query = queryBuilder.build();
    return execute(query);
  }

  /**
   * Finds published, upcoming events whose name starts with the typed text; the last typed word is
   * matched as a prefix.
   */
  public Result suggest(String keyword, int limit, Instant now) {
    BoolQuery.Builder bool = new BoolQuery.Builder();
    MultiMatchQuery.Builder keywordQuery = new MultiMatchQuery.Builder();
    keywordQuery.query(keyword);
    keywordQuery.fields(SUGGEST_FIELDS);
    keywordQuery.type(TextQueryType.BoolPrefix);
    keywordQuery.operator(Operator.And);
    bool.must(keywordQuery.build()._toQuery());

    DateRangeQuery.Builder sessionRange = new DateRangeQuery.Builder();
    sessionRange.field("sessionStartsAt");
    sessionRange.gte(format(now));
    DateRangeQuery dateRange = sessionRange.build();
    bool.filter(f -> f.range(r -> r.date(dateRange)));

    List<SortOptions> sortOptions =
        List.of(
            SortOptions.of(s -> s.score(sc -> sc.order(SortOrder.Desc))),
            nextSession(SortOrder.Asc),
            tieBreaker());
    NativeQueryBuilder queryBuilder = new NativeQueryBuilder();
    queryBuilder.withQuery(bool.build()._toQuery());
    queryBuilder.withSort(sortOptions);
    queryBuilder.withPageable(PageRequest.of(0, limit));
    queryBuilder.withSourceFilter(new FetchSourceFilter(true, SUGGEST_SOURCE, null));
    NativeQuery query = queryBuilder.build();
    return execute(query);
  }

  /** One document per city that has a published upcoming event, for the public city picker. */
  public Result cities(int limit, Instant now) {
    DateRangeQuery.Builder sessionRange = new DateRangeQuery.Builder();
    sessionRange.field("sessionStartsAt");
    sessionRange.gte(format(now));
    DateRangeQuery dateRange = sessionRange.build();
    BoolQuery.Builder bool = new BoolQuery.Builder();
    bool.filter(f -> f.range(r -> r.date(dateRange)));
    NativeQueryBuilder queryBuilder = new NativeQueryBuilder();
    queryBuilder.withQuery(bool.build()._toQuery());
    queryBuilder.withFieldCollapse(FieldCollapse.of(c -> c.field("cityCode")));
    queryBuilder.withSort(List.of(SortOptions.of(s -> s.field(f -> f.field("cityCode")))));
    queryBuilder.withPageable(PageRequest.of(0, limit));
    queryBuilder.withSourceFilter(new FetchSourceFilter(true, CITY_SOURCE, null));
    NativeQuery query = queryBuilder.build();
    return execute(query);
  }

  private Result execute(NativeQuery query) {
    try {
      SearchHits<EventSearchDocument> hits =
          Observation.createNotStarted("catalog.elasticsearch.search", observations)
              .lowCardinalityKeyValue("db.system", "elasticsearch")
              .lowCardinalityKeyValue("db.operation", "search")
              .observe(() -> elasticsearch.search(query, EventSearchDocument.class));
      return new Result(
          hits.getSearchHits().stream().map(SearchHit::getContent).toList(), hits.getTotalHits());
    } catch (NoSuchIndexException exception) {
      // Nothing has been synchronized yet, so there is nothing to find.
      log.warn("Public event index {} does not exist yet", exception.getIndex());
      return Result.empty();
    } catch (RuntimeException exception) {
      log.error("Public event search failed", exception);
      throw new EventException(ErrorCode.CATALOG_EVENT_SEARCH_UNAVAILABLE);
    }
  }

  private List<SortOptions> sorts(EventSearchCriteria criteria) {
    SortOrder order = criteria.descending() ? SortOrder.Desc : SortOrder.Asc;
    List<SortOptions> sorts = new ArrayList<>();
    switch (criteria.sortField()) {
      case RELEVANCE -> {
        sorts.add(SortOptions.of(s -> s.score(sc -> sc.order(SortOrder.Desc))));
        sorts.add(nextSession(SortOrder.Asc));
      }
      case MIN_PRICE -> {
        sorts.add(
            SortOptions.of(
                s ->
                    s.field(
                        f -> f.field("minPrice").order(order).missing(FieldValue.of("_last")))));
        sorts.add(nextSession(SortOrder.Asc));
      }
      case NEXT_SESSION_STARTS_AT -> sorts.add(nextSession(order));
    }
    // A unique final key keeps page boundaries stable between requests.
    sorts.add(tieBreaker());
    return sorts;
  }

  private SortOptions nextSession(SortOrder order) {
    return SortOptions.of(
        s ->
            s.field(
                f -> f.field("nextSessionStartsAt").order(order).missing(FieldValue.of("_last"))));
  }

  private SortOptions tieBreaker() {
    return SortOptions.of(s -> s.field(f -> f.field("eventId").order(SortOrder.Asc)));
  }

  private String format(Instant instant) {
    return instant.truncatedTo(ChronoUnit.MILLIS).toString();
  }
}
