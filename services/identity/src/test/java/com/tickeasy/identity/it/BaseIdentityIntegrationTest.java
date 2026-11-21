package com.tickeasy.identity.it;

import com.tickeasy.common.storage.ObjectStorageService;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.kafka.KafkaContainer;

/**
 * Base of Identity integration tests: real PostgreSQL (Flyway migrations), Redis and Kafka in
 * containers. The outbox relay publishes to the Kafka container, never to a developer's broker.
 *
 * <p>The containers are singletons started once per test JVM and stopped by Testcontainers' Ryuk at
 * the end. Spring caches the application context across test classes; per-class containers would
 * stop after the first class while the cached context still pointed at their ports.
 *
 * <p>Run with {@code mvn -pl services/identity -Ppersistence-validation test -Dtest='*IT'}; the
 * profile pins the Docker API version that Docker Engine 29 still accepts.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
public abstract class BaseIdentityIntegrationTest {

  public static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:17");

  public static final GenericContainer<?> REDIS =
      new GenericContainer<>("redis:7-alpine").withExposedPorts(6379);

  public static final KafkaContainer KAFKA = new KafkaContainer("apache/kafka:3.9.1");

  static {
    POSTGRES.start();
    REDIS.start();
    KAFKA.start();
  }

  /** MinIO is off in tests; flows that store documents stub this. */
  @MockitoBean protected ObjectStorageService objectStorageService;

  @DynamicPropertySource
  static void configureProperties(DynamicPropertyRegistry registry) {
    registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
    registry.add("spring.datasource.username", POSTGRES::getUsername);
    registry.add("spring.datasource.password", POSTGRES::getPassword);
    registry.add("spring.data.redis.host", REDIS::getHost);
    registry.add("spring.data.redis.port", () -> REDIS.getMappedPort(6379));
    registry.add("spring.kafka.bootstrap-servers", KAFKA::getBootstrapServers);
    registry.add("spring.grpc.server.port", () -> "0");
  }
}
