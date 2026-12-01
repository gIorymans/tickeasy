package com.tickeasy.analytics.service.support;

import com.tickeasy.analytics.repository.SettlementRepository;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class SettlementNumberGenerator {
  private static final ZoneId ICT = ZoneId.of("Asia/Ho_Chi_Minh");
  private static final DateTimeFormatter MONTH = DateTimeFormatter.ofPattern("yyyyMM", Locale.ROOT);

  private final SettlementRepository settlementRepository;

  public String next(Instant calculatedAt) {
    String month = MONTH.format(calculatedAt.atZone(ICT));
    long sequence = settlementRepository.nextSettlementNumber();
    return String.format(Locale.ROOT, "STL-%s-%04d", month, sequence);
  }
}
