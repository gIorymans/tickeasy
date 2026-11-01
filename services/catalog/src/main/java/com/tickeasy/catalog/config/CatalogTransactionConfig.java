package com.tickeasy.catalog.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.mongodb.MongoDatabaseFactory;
import org.springframework.data.mongodb.MongoTransactionManager;

/** Multi-document configuration commands require a Mongo replica set. */
@Configuration
public class CatalogTransactionConfig {
  /** Creates the transaction manager used for event, session and seat snapshot writes. */
  @Bean
  public MongoTransactionManager catalogTransactionManager(MongoDatabaseFactory factory) {
    return new MongoTransactionManager(factory);
  }
}
