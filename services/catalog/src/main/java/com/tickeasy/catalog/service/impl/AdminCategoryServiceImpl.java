package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.cache.PublicEventCache;
import com.tickeasy.catalog.exception.CategoryException;
import com.tickeasy.catalog.model.dto.category.AdminCategoryResponse;
import com.tickeasy.catalog.model.dto.category.CategoryNameRequest;
import com.tickeasy.catalog.model.dto.category.CategoryOrderRequest;
import com.tickeasy.catalog.model.dto.category.CategorySlugs;
import com.tickeasy.catalog.model.dto.category.CreateCategoryRequest;
import com.tickeasy.catalog.model.dto.category.PatchCategoryRequest;
import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.mapper.CategoryMapper;
import com.tickeasy.catalog.repository.CategoryRepository;
import com.tickeasy.catalog.repository.EventRepository;
import com.tickeasy.catalog.search.EventSearchSyncRequestedEvent;
import com.tickeasy.catalog.service.AdminCategoryService;
import com.tickeasy.common.exception.ErrorCode;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;
import org.bson.types.ObjectId;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.dao.TransientDataAccessException;
import org.springframework.data.mongodb.MongoTransactionManager;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Admin category writes. Writes run in a MongoDB transaction; a write conflict with a concurrent
 * admin answers {@code CATALOG_CATEGORY_CONCURRENT_UPDATE} so the client reloads. The slug is
 * unique through the {@code category_slug_unique} index (migration V007).
 */
@Service
public class AdminCategoryServiceImpl implements AdminCategoryService {
  private final CategoryRepository categories;
  private final EventRepository events;
  private final CategoryMapper mapper;
  private final PublicEventCache publicCache;
  private final ApplicationEventPublisher eventPublisher;
  private final TransactionTemplate transaction;

  /** Wires the repositories and a transaction template on the Catalog transaction manager. */
  public AdminCategoryServiceImpl(
      CategoryRepository categories,
      EventRepository events,
      CategoryMapper mapper,
      PublicEventCache publicCache,
      ApplicationEventPublisher eventPublisher,
      @Qualifier("catalogTransactionManager") MongoTransactionManager transactionManager) {
    this.categories = categories;
    this.events = events;
    this.mapper = mapper;
    this.publicCache = publicCache;
    this.eventPublisher = eventPublisher;
    this.transaction = new TransactionTemplate(transactionManager);
  }

  @Override
  public List<AdminCategoryResponse> list() {
    List<Category> ordered = categories.findAllByOrderByDisplayOrderAsc();
    return toResponses(ordered);
  }

  @Override
  public AdminCategoryResponse create(CreateCategoryRequest request) {
    String slug = request.getSlug();
    if (slug == null) {
      slug = slugOf(request.getName().getVi());
    }
    ensureSlugFree(slug, null);
    boolean active = request.getActive() == null || request.getActive();
    Category category = new Category();
    category.setSlug(slug);
    category.setName(toName(request.getName()));
    category.setActive(active);
    Category saved = write(() -> insertLast(category));
    return mapper.toAdminResponse(saved, 0L);
  }

  @Override
  public AdminCategoryResponse patch(ObjectId categoryId, PatchCategoryRequest request) {
    if (request.getSlug() != null) {
      ensureSlugFree(request.getSlug(), categoryId);
    }
    Category saved = write(() -> applyPatch(categoryId, request));
    long eventCount = events.countUndeletedByCategory().getOrDefault(categoryId, 0L);
    return mapper.toAdminResponse(saved, eventCount);
  }

  @Override
  public List<AdminCategoryResponse> reorder(CategoryOrderRequest request) {
    List<ObjectId> wanted = request.getCategoryIds().stream().map(ObjectId::new).toList();
    List<Category> ordered = write(() -> applyOrder(wanted));
    return toResponses(ordered);
  }

  private Category insertLast(Category category) {
    Optional<Category> last = categories.findFirstByOrderByDisplayOrderDesc();
    int lastOrder = last.map(Category::getDisplayOrder).orElse(0);
    category.setDisplayOrder(lastOrder + 1);
    return categories.insert(category);
  }

  private Category applyPatch(ObjectId categoryId, PatchCategoryRequest request) {
    Category category =
        categories
            .findById(categoryId)
            .orElseThrow(() -> new CategoryException(ErrorCode.CATALOG_CATEGORY_NOT_FOUND));
    if (request.getName() != null) {
      category.setName(toName(request.getName()));
    }
    if (request.getSlug() != null) {
      category.setSlug(request.getSlug());
    }
    if (request.getActive() != null) {
      category.setActive(request.getActive());
    }
    Category saved = categories.save(category);
    // The public event detail embeds the category slug and name; drop them after commit.
    List<String> slugs = events.findUndeletedSlugsByCategory(categoryId);
    slugs.forEach(publicCache::evictDetail);
    List<UUID> eventIds = events.findUndeletedIdsByCategory(categoryId);
    if (!eventIds.isEmpty()) {
      eventPublisher.publishEvent(new EventSearchSyncRequestedEvent(Set.copyOf(eventIds)));
    }
    return saved;
  }

  private List<Category> applyOrder(List<ObjectId> wanted) {
    List<Category> existing = categories.findAll();
    Set<ObjectId> existingIds = new HashSet<>();
    Map<ObjectId, Category> byId = new HashMap<>();
    for (Category category : existing) {
      existingIds.add(category.getId());
      byId.put(category.getId(), category);
    }
    if (!existingIds.equals(new HashSet<>(wanted))) {
      throw new CategoryException(ErrorCode.CATALOG_CATEGORY_ORDER_MISMATCH);
    }
    List<Category> ordered = new ArrayList<>();
    for (int index = 0; index < wanted.size(); index++) {
      Category category = byId.get(wanted.get(index));
      category.setDisplayOrder(index + 1);
      ordered.add(category);
    }
    return categories.saveAll(ordered);
  }

  /** Runs one write in a transaction, translating a lost race into a category conflict. */
  private <T> T write(Supplier<T> work) {
    try {
      return transaction.execute(status -> work.get());
    } catch (DuplicateKeyException exception) {
      throw new CategoryException(ErrorCode.CATALOG_CATEGORY_SLUG_CONFLICT);
    } catch (TransientDataAccessException exception) {
      throw new CategoryException(ErrorCode.CATALOG_CATEGORY_CONCURRENT_UPDATE);
    }
  }

  private void ensureSlugFree(String slug, ObjectId ownId) {
    Optional<Category> holder = categories.findBySlug(slug);
    if (holder.isPresent() && !holder.get().getId().equals(ownId)) {
      throw new CategoryException(ErrorCode.CATALOG_CATEGORY_SLUG_CONFLICT);
    }
  }

  private List<AdminCategoryResponse> toResponses(List<Category> ordered) {
    Map<ObjectId, Long> counts = events.countUndeletedByCategory();
    List<AdminCategoryResponse> responses = new ArrayList<>();
    for (Category category : ordered) {
      long eventCount = counts.getOrDefault(category.getId(), 0L);
      responses.add(mapper.toAdminResponse(category, eventCount));
    }
    return responses;
  }

  private Category.LocalizedString toName(CategoryNameRequest name) {
    return new Category.LocalizedString(name.getVi().trim(), name.getEn().trim());
  }

  /**
   * Builds a slug from Vietnamese text: diacritics and {@code đ} folded to ASCII, lowercase, every
   * other run of characters replaced by one hyphen, cut to the maximum length.
   */
  static String slugOf(String text) {
    String folded = text.replace('đ', 'd').replace('Đ', 'D');
    String decomposed = Normalizer.normalize(folded, Normalizer.Form.NFD);
    String ascii = decomposed.replaceAll("\\p{M}+", "");
    String lower = ascii.toLowerCase(Locale.ROOT);
    String hyphenated = lower.replaceAll("[^a-z0-9]+", "-");
    String slug = trimHyphens(hyphenated);
    if (slug.length() > CategorySlugs.MAX_LENGTH) {
      slug = trimHyphens(slug.substring(0, CategorySlugs.MAX_LENGTH));
    }
    if (slug.isEmpty()) {
      throw new CategoryException(ErrorCode.CATALOG_CATEGORY_SLUG_UNAVAILABLE);
    }
    return slug;
  }

  private static String trimHyphens(String value) {
    return value.replaceAll("^-+|-+$", "");
  }
}
