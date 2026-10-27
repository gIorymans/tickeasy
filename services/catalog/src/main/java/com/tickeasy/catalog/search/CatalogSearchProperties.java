package com.tickeasy.catalog.search;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Component
@ConfigurationProperties("tickeasy.catalog.search")
@Getter
@Setter
public class CatalogSearchProperties {
  private String indexName = "catalog-events-v1";
  private int batchSize = 200;
}
