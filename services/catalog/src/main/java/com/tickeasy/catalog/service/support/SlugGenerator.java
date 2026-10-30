package com.tickeasy.catalog.service.support;

import java.text.Normalizer;
import java.util.Locale;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Builds URL slugs for events; the id suffix keeps slugs unique and stable. */
@Component
public class SlugGenerator {

  /** Returns {@code <ascii-name>-<id>}, falling back to {@code event} for an unusable name. */
  public String generate(String name, UUID id) {
    String base =
        Normalizer.normalize(name, Normalizer.Form.NFD)
            .replaceAll("\\p{M}+", "")
            .replace('đ', 'd')
            .replace('Đ', 'D')
            .toLowerCase(Locale.ROOT)
            .replaceAll("[^a-z0-9]+", "-")
            .replaceAll("^-|-$", "");
    return (base.isEmpty() ? "event" : base) + "-" + id;
  }
}
