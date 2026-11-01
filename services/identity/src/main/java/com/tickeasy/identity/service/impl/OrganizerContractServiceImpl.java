package com.tickeasy.identity.service.impl;

import com.tickeasy.identity.model.dto.response.OrganizerContractResponse;
import com.tickeasy.identity.service.OrganizerContractService;
import java.time.Instant;
import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class OrganizerContractServiceImpl implements OrganizerContractService {

  private static final OrganizerContractResponse CURRENT_CONTRACT =
      new OrganizerContractResponse(
          "v1.0",
          "Hợp đồng dịch vụ Ban tổ chức Tickeasy",
          Instant.parse("2026-01-01T00:00:00Z"),
          List.of(
              "Chính sách giữ tiền và kỳ quyết toán sau sự kiện",
              "Biểu phí nền tảng và phí cổng thanh toán",
              "Nghĩa vụ hoàn tiền 100% và bồi hoàn phí cổng thanh toán khi BTC hủy sự kiện"),
          """
          # Hợp đồng dịch vụ Ban tổ chức Tickeasy

          Khi chấp thuận hợp đồng này, Ban tổ chức đồng ý với chính sách giữ tiền và kỳ
          quyết toán sau sự kiện, biểu phí nền tảng và phí cổng thanh toán của Tickeasy.

          Ban tổ chức có nghĩa vụ hoàn tiền 100% giá vé và bồi hoàn phí cổng thanh toán
          phát sinh khi Ban tổ chức hủy sự kiện. Mọi khoản công nợ phải được thanh toán
          theo quy trình và thời hạn do Tickeasy công bố.
          """);

  @Override
  public OrganizerContractResponse getCurrentContract() {
    return CURRENT_CONTRACT;
  }
}
