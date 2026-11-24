package com.tickeasy.catalog.search;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.PublicEventQuery;
import com.tickeasy.common.exception.ErrorCode;
import java.text.Normalizer;
import java.time.Instant;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Validated and normalized public search criteria. Building one is the single place where query
 * parameters are checked, so a request that reaches Elasticsearch or Redis is always well formed
 * and bounded.
 */
public record EventSearchCriteria(
    String keyword,
    String city,
    String category,
    Boolean featured,
    boolean upcoming,
    Instant startsFrom,
    Instant startsTo,
    Long priceMin,
    Long priceMax,
    SortField sortField,
    boolean descending,
    int page,
    int pageSize) {

  /** Largest accepted keyword, in Unicode code points. */
  public static final int KEYWORD_MAX_LENGTH = 100;

  /** Smallest keyword accepted by suggestions. */
  public static final int SUGGESTION_MIN_LENGTH = 2;

  public static final int DEFAULT_PAGE_SIZE = 20;
  public static final int MAX_PAGE_SIZE = 50;

  /** Elasticsearch refuses windows beyond {@code index.max_result_window}. */
  public static final int MAX_RESULT_WINDOW = 10_000;

  /** 2200-01-01T00:00:00Z. */
  private static final long MAX_DATE_EPOCH_SECOND = 7_258_118_400L;

  private static final Pattern CODE = Pattern.compile("^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$");

  /** Supported result orders. */
  public enum SortField {
    RELEVANCE,
    NEXT_SESSION_STARTS_AT,
    MIN_PRICE
  }

  /**
   * Validates raw request parameters.
   *
   * @throws EventException with a stable code for every invalid parameter
   */
  public static EventSearchCriteria from(PublicEventQuery query) {
    String keyword = normalizeKeyword(query.getQ());
    if (query.getSize() > MAX_PAGE_SIZE) {
      throw new EventException(ErrorCode.INVALID_PAGE_SIZE);
    }
    if ((long) (query.getPage() + 1) * query.getSize() > MAX_RESULT_WINDOW) {
      throw new EventException(ErrorCode.INVALID_PAGE_INDEX);
    }
    Instant from = query.getStartsFrom();
    Instant to = query.getStartsTo();
    if ((from != null
            && (from.getEpochSecond() < 0 || from.getEpochSecond() > MAX_DATE_EPOCH_SECOND))
        || (to != null
            && (to.getEpochSecond() < 0 || to.getEpochSecond() > MAX_DATE_EPOCH_SECOND))) {
      throw filterInvalid();
    }
    if (from != null && to != null && from.isAfter(to)) {
      throw filterInvalid();
    }
    Long min = query.getPriceMin();
    Long max = query.getPriceMax();
    if (min != null && max != null && min > max) {
      throw filterInvalid();
    }
    Boolean upcoming = query.getUpcoming();
    SortField field = keyword == null ? SortField.NEXT_SESSION_STARTS_AT : SortField.RELEVANCE;
    boolean descending = false;
    String sort = query.getSort() == null ? "" : query.getSort().trim();
    if (!sort.isEmpty()) {
      descending = sort.startsWith("-");
      String name = descending ? sort.substring(1) : sort;
      switch (name) {
        case "relevance" -> {
          if (descending) {
            throw new EventException(ErrorCode.CATALOG_EVENT_SEARCH_SORT_INVALID);
          }
          // Without a keyword there is no relevance, so fall back to the default order.
          field = keyword == null ? SortField.NEXT_SESSION_STARTS_AT : SortField.RELEVANCE;
        }
        case "nextSessionStartsAt" -> field = SortField.NEXT_SESSION_STARTS_AT;
        case "minPrice" -> field = SortField.MIN_PRICE;
        default -> throw new EventException(ErrorCode.CATALOG_EVENT_SEARCH_SORT_INVALID);
      }
    }
    return new EventSearchCriteria(
        keyword,
        code(query.getCity()),
        code(query.getCategory()),
        query.getFeatured(),
        upcoming == null || upcoming,
        from,
        to,
        min,
        max,
        field,
        descending,
        query.getPage(),
        query.getSize());
  }

  /**
   * Normalizes a keyword: Unicode NFC, collapsed whitespace, bounded length.
   *
   * @return the keyword, or null if the input is null or blank
   * @throws EventException if the keyword contains control characters or is too long
   */
  public static String normalizeKeyword(String raw) {
    if (raw == null) {
      return null;
    }
    String text = Normalizer.normalize(raw, Normalizer.Form.NFC).replaceAll("\\s+", " ").trim();
    if (text.isEmpty()) {
      return null;
    }
    if (text.codePointCount(0, text.length()) > KEYWORD_MAX_LENGTH
        || text.codePoints().anyMatch(Character::isISOControl)) {
      throw new EventException(ErrorCode.CATALOG_EVENT_SEARCH_KEYWORD_INVALID);
    }
    return text;
  }

  /** Index of the first result of the requested page. */
  public int offset() {
    return page * pageSize;
  }

  /** The same filters and order on another page. */
  public EventSearchCriteria withPage(int newPage, int newPageSize) {
    return new EventSearchCriteria(
        keyword,
        city,
        category,
        featured,
        upcoming,
        startsFrom,
        startsTo,
        priceMin,
        priceMax,
        sortField,
        descending,
        newPage,
        newPageSize);
  }

  /**
   * Canonical form of the criteria used as a cache key. Case-insensitive values are lowercased so
   * equivalent requests share an entry.
   */
  public String canonical() {
    return String.join(
        "|",
        "q=" + (keyword == null ? "" : keyword.toLowerCase(Locale.ROOT)),
        "city=" + (city == null ? "" : city.toLowerCase(Locale.ROOT)),
        "category=" + (category == null ? "" : category.toLowerCase(Locale.ROOT)),
        "featured=" + (featured == null ? "" : featured),
        "upcoming=" + upcoming,
        "from=" + (startsFrom == null ? "" : startsFrom),
        "to=" + (startsTo == null ? "" : startsTo),
        "min=" + (priceMin == null ? "" : priceMin),
        "max=" + (priceMax == null ? "" : priceMax),
        "sort=" + sortField + (descending ? "-" : "+"),
        "page=" + page,
        "size=" + pageSize);
  }

  private static String code(String raw) {
    if (raw == null || raw.isBlank()) {
      return null;
    }
    String value = raw.trim();
    if (!CODE.matcher(value).matches()) {
      throw filterInvalid();
    }
    return value;
  }

  private static EventException filterInvalid() {
    return new EventException(ErrorCode.CATALOG_EVENT_SEARCH_FILTER_INVALID);
  }
}
