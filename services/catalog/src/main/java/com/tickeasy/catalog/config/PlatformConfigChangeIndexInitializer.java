package com.tickeasy.catalog.config;

import com.tickeasy.catalog.model.entity.PlatformConfigChange;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.index.Index;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class PlatformConfigChangeIndexInitializer implements ApplicationRunner {

  private static final String INDEX_NAME = "idx_platform_config_changes_group_occurred_at";

  private final MongoTemplate mongo;

  @Override
  public void run(ApplicationArguments args) {
    mongo
        .indexOps(PlatformConfigChange.class)
        .createIndex(
            new Index()
                .on("group", Sort.Direction.ASC)
                .on("occurredAt", Sort.Direction.DESC)
                .named(INDEX_NAME));
  }
}
