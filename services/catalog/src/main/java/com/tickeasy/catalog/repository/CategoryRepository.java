package com.tickeasy.catalog.repository;

import com.tickeasy.catalog.model.entity.Category;
import java.util.List;
import java.util.Optional;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface CategoryRepository extends MongoRepository<Category, ObjectId> {

  Optional<Category> findBySlug(String slug);

  Optional<Category> findByIdAndIsActiveTrue(ObjectId id);

  List<Category> findByIsActiveTrueOrderByDisplayOrderAsc();

  /** Admin view: every category, active or not, in display order. */
  List<Category> findAllByOrderByDisplayOrderAsc();

  /** The category shown last, used to append a new one. */
  Optional<Category> findFirstByOrderByDisplayOrderDesc();
}
