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

  List<Category> findByIsActiveTrueOrderByDisplayOrderAsc();
}
