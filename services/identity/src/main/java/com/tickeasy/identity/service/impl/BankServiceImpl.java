package com.tickeasy.identity.service.impl;

import com.tickeasy.identity.model.dto.response.BankResponse;
import com.tickeasy.identity.service.BankService;
import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class BankServiceImpl implements BankService {

  // Codes are stored as the payout account bank_code and match the Web App bank picker.
  private static final List<BankResponse> BANKS =
      List.of(
          new BankResponse("VCB", "Vietcombank"),
          new BankResponse("CTG", "VietinBank"),
          new BankResponse("BIDV", "BIDV"),
          new BankResponse("VBA", "Agribank"),
          new BankResponse("TCB", "Techcombank"),
          new BankResponse("MB", "MB Bank"),
          new BankResponse("ACB", "ACB"),
          new BankResponse("VPB", "VPBank"),
          new BankResponse("TPB", "TPBank"),
          new BankResponse("STB", "Sacombank"));

  @Override
  public List<BankResponse> getBanks() {
    return BANKS;
  }
}
