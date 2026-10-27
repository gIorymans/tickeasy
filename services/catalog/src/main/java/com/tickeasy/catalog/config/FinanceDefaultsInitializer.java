package com.tickeasy.catalog.config;

import com.tickeasy.catalog.model.entity.PlatformConfig;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.bson.Document;
import org.bson.types.ObjectId;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ClassPathResource;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.index.Index;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Component;

/** Applies the versioned finance seed once, preserving all subsequent admin changes. */
@Component
@RequiredArgsConstructor
@Slf4j
@ConditionalOnProperty(name = "tickeasy.catalog.finance-seed.enabled", havingValue = "true")
public class FinanceDefaultsInitializer implements ApplicationRunner {
  private final MongoTemplate mongo;
  private final FinanceSeedProperties properties;

  /**
   * Creates FINANCE_DEFAULTS when absent; never modifies an existing configuration.
   *
   * @param args application startup arguments
   * @throws IOException if the versioned seed cannot be read
   * @throws IllegalArgumentException if initial rates or admin identity are missing or invalid
   */
  @Override
  public void run(ApplicationArguments args) throws IOException {
    mongo
        .indexOps(PlatformConfig.class)
        .createIndex(
            new Index().on("key", Sort.Direction.ASC).unique().named("uk_platform_config_key"));
    Query query = Query.query(Criteria.where("key").is("FINANCE_DEFAULTS"));
    if (mongo.exists(query, PlatformConfig.class)) {
      log.info("Finance defaults already exist; preserving current configuration");
      return;
    }
    validateRate(properties.getDefaultFeeRateBp(), "defaultFeeRateBp");
    validateRate(properties.getGatewayPaymentFeeRateBp(), "gatewayPaymentFeeRateBp");
    validateRate(properties.getGatewayRefundFeeRateBp(), "gatewayRefundFeeRateBp");
    if (properties.getUpdatedBy() == null || !ObjectId.isValid(properties.getUpdatedBy())) {
      throw new IllegalArgumentException("Finance seed updatedBy must be an admin ObjectId");
    }
    var resource = new ClassPathResource("db/migration/V001__finance_defaults.json");
    Document defaults = Document.parse(resource.getContentAsString(StandardCharsets.UTF_8));
    defaults.put("defaultFeeRateBp", properties.getDefaultFeeRateBp());
    defaults.put("gatewayPaymentFeeRateBp", properties.getGatewayPaymentFeeRateBp());
    defaults.put("gatewayRefundFeeRateBp", properties.getGatewayRefundFeeRateBp());
    defaults.put("updatedBy", new ObjectId(properties.getUpdatedBy()));
    defaults.put("updatedAt", Instant.now());
    Update insertOnly = new Update();
    defaults.forEach(insertOnly::setOnInsert);
    try {
      mongo.upsert(query, insertOnly, PlatformConfig.class);
    } catch (DuplicateKeyException exception) {
      // Another instance may have inserted the same key after our initial existence check.
      if (!mongo.exists(query, PlatformConfig.class)) {
        throw exception;
      }
      log.info("Finance defaults were initialized concurrently; preserving current configuration");
    }
  }

  private void validateRate(Integer rate, String field) {
    if (rate == null || rate < 0 || rate > 10000) {
      throw new IllegalArgumentException(
          "Finance seed " + field + " must be between 0 and 10000 bp");
    }
  }
}
