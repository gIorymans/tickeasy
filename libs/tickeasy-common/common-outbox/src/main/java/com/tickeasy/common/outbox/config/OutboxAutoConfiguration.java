package com.tickeasy.common.outbox.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.tickeasy.common.outbox.InboxService;
import com.tickeasy.common.outbox.JdbcInboxService;
import com.tickeasy.common.outbox.JdbcOutboxRepository;
import com.tickeasy.common.outbox.JdbcOutboxWriter;
import com.tickeasy.common.outbox.OutboxRelay;
import com.tickeasy.common.outbox.OutboxWriter;
import java.time.Clock;
import javax.sql.DataSource;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.autoconfigure.condition.ConditionalOnSingleCandidate;
import org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Registers the outbox writer and relay ({@code tickeasy.outbox.enabled=true}) and the inbox
 * deduplication service ({@code tickeasy.inbox.enabled=true}). Both use the service DataSource, so
 * their statements join the JPA transaction of the business change.
 */
@AutoConfiguration(after = DataSourceAutoConfiguration.class)
@ConditionalOnSingleCandidate(DataSource.class)
@EnableConfigurationProperties({OutboxProperties.class, InboxProperties.class})
public class OutboxAutoConfiguration {

  private static ObjectMapper resolveObjectMapper(ObjectProvider<ObjectMapper> objectMapper) {
    return objectMapper.getIfAvailable(() -> JsonMapper.builder().findAndAddModules().build());
  }

  @Configuration(proxyBeanMethods = false)
  @ConditionalOnProperty(prefix = "tickeasy.outbox", name = "enabled", havingValue = "true")
  static class OutboxConfiguration {

    @Bean
    @ConditionalOnMissingBean
    public JdbcOutboxRepository outboxRepository(
        DataSource dataSource, OutboxProperties properties) {
      return new JdbcOutboxRepository(new JdbcTemplate(dataSource), properties.getTableName());
    }

    @Bean
    @ConditionalOnMissingBean(OutboxWriter.class)
    public OutboxWriter outboxWriter(
        JdbcOutboxRepository repository,
        ObjectProvider<ObjectMapper> objectMapper,
        OutboxProperties properties,
        Environment environment) {
      String producer = properties.getProducer();
      if (producer == null || producer.isBlank()) {
        producer = environment.getProperty("spring.application.name");
      }
      if (producer == null || producer.isBlank()) {
        throw new IllegalStateException(
            "tickeasy.outbox.producer or spring.application.name must be configured");
      }
      return new JdbcOutboxWriter(
          repository, resolveObjectMapper(objectMapper), producer, Clock.systemUTC());
    }

    @Bean
    @ConditionalOnMissingBean
    @ConditionalOnProperty(
        prefix = "tickeasy.outbox.relay",
        name = "enabled",
        matchIfMissing = true)
    public OutboxRelay outboxRelay(
        JdbcOutboxRepository repository,
        KafkaTemplate<String, String> kafkaTemplate,
        PlatformTransactionManager transactionManager,
        ObjectProvider<ObjectMapper> objectMapper,
        OutboxProperties properties) {
      return new OutboxRelay(
          repository,
          kafkaTemplate,
          new TransactionTemplate(transactionManager),
          resolveObjectMapper(objectMapper),
          properties,
          Clock.systemUTC());
    }
  }

  @Configuration(proxyBeanMethods = false)
  @ConditionalOnProperty(prefix = "tickeasy.inbox", name = "enabled", havingValue = "true")
  static class InboxConfiguration {

    @Bean
    @ConditionalOnMissingBean(InboxService.class)
    public InboxService inboxService(
        DataSource dataSource,
        PlatformTransactionManager transactionManager,
        InboxProperties properties) {
      return new JdbcInboxService(
          new JdbcTemplate(dataSource),
          new TransactionTemplate(transactionManager),
          properties.getTableName(),
          Clock.systemUTC());
    }
  }
}
