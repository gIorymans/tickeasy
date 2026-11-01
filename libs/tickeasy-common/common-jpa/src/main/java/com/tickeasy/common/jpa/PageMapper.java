package com.tickeasy.common.jpa;

import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.dto.SortablePageRequest;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

/** Converts between the API paging contract ({@link PageRequest}) and Spring Data paging. */
public final class PageMapper {

  private PageMapper() {}

  /**
   * Builds a {@link Pageable} whose sort only uses whitelisted fields, so a client cannot sort on
   * an arbitrary or unindexed column.
   *
   * @param request page index, size, {@code sortBy} and {@code sortDirection} from the query string
   * @param sortFields API sort name to entity property; the default {@code createdAt} of {@link
   *     SortablePageRequest} must be one of the keys
   * @param tieBreaker unique entity property appended to the sort so pages stay stable
   * @throws BusinessException {@code INVALID_PAGE_SORT} for an unknown field or direction
   */
  public static Pageable toPageable(
      SortablePageRequest request, Map<String, String> sortFields, String tieBreaker) {
    String property = sortFields.get(request.getSortBy());
    if (property == null) {
      throw new BusinessException(
          ErrorCode.INVALID_PAGE_SORT, "sortBy must be one of " + sortFields.keySet());
    }
    Sort.Direction direction = parseDirection(request.getSortDirection());
    Sort sort = Sort.by(direction, property);
    if (!property.equals(tieBreaker)) {
      sort = sort.and(Sort.by(direction, tieBreaker));
    }
    return org.springframework.data.domain.PageRequest.of(
        request.getPage(), request.getSize(), sort);
  }

  /** Wraps a Spring Data page into the {@link PageResponse} returned to clients. */
  public static <E, R> PageResponse<R> toPageResponse(Page<E> page, Function<E, R> mapper) {
    return toPageResponse(page, page.getContent().stream().map(mapper).toList());
  }

  /** Same as {@link #toPageResponse(Page, Function)} for content already mapped in bulk. */
  public static <R> PageResponse<R> toPageResponse(Page<?> page, List<R> content) {
    return new PageResponse<>(
        content, page.getNumber(), page.getSize(), page.getTotalElements(), page.getTotalPages());
  }

  private static Sort.Direction parseDirection(String direction) {
    if (direction == null) {
      return Sort.Direction.DESC;
    }
    return switch (direction.toUpperCase(Locale.ROOT)) {
      case "ASC" -> Sort.Direction.ASC;
      case "DESC" -> Sort.Direction.DESC;
      default ->
          throw new BusinessException(
              ErrorCode.INVALID_PAGE_SORT, "sortDirection must be ASC or DESC");
    };
  }
}
