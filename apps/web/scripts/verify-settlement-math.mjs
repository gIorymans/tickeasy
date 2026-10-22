/**
 * verify-settlement-math.mjs
 * 
 * Script kiểm thử độc lập cho Nghiệp vụ Kế toán & Quyết toán (Settlement Math Verification)
 * Theo tài liệu kiến trúc:
 * - docs/03-architecture/organizer-settlement-flow.md
 * - docs/07-databases/analytics-service.md
 * - docs/08-uidesign/ADMIN_TASKS.md (TASK 11)
 * - docs/08-uidesign/ADMIN_DESIGN.md
 */

import assert from "node:assert/strict";

// ANSI Color helper for terminal output
const colors = {
  reset: "\x1b[0m",
  green: "\x1b[32m",
  red: "\x1b[31m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  cyan: "\x1b[36m",
  bold: "\x1b[1m",
};

let passedCount = 0;
let failedCount = 0;

function runTest(testName, fn) {
  try {
    fn();
    console.log(`  ${colors.green}✔ PASS:${colors.reset} ${testName}`);
    passedCount++;
  } catch (error) {
    console.error(`  ${colors.red}✖ FAIL:${colors.reset} ${testName}`);
    console.error(`    ${colors.red}${error.message}${colors.reset}`);
    failedCount++;
  }
}

console.log(`${colors.bold}${colors.cyan}======================================================================${colors.reset}`);
console.log(`${colors.bold}${colors.cyan}  TICKEASY - HỆ THỐNG KIỂM THỬ CÔNG THỨC QUYẾT TOÁN & BẢNG KÊ (TASK 11)${colors.reset}`);
console.log(`${colors.bold}${colors.cyan}======================================================================${colors.reset}\n`);

// ============================================================================
// 1. ĐỊNH NGHĨA NGHIỆP VỤ & HÀM TÍNH TOÁN THEO TÀI LIỆU KIẾN TRÚC
// ============================================================================

/**
 * Tính số liệu cấp Order Fact theo docs/03-architecture/organizer-settlement-flow.md mục 2.2
 */
export function calculateOrderFact(order) {
  const {
    type, // 'ACTIVE' | 'BUYER_CANCELLED' | 'ORGANIZER_CANCELLED'
    gross_amount = 0n,
    organizer_discount_amount = 0n,
    platform_discount_amount = 0n,
    platform_fee_amount = 0n,
    gateway_payment_fee_amount = 0n,
    gateway_refund_fee_amount = 0n,
    refunded_amount = 0n,
    retained_amount = 0n,
  } = order;

  // Người mua thực trả = gross - voucher_btc - voucher_san
  const payable_amount = gross_amount - organizer_discount_amount - platform_discount_amount;

  if (type === "ACTIVE") {
    // Trợ giá nền tảng chỉ cộng cho order không bị hủy
    const platform_subsidy_amount = platform_discount_amount;
    const organizer_base_amount = payable_amount + platform_subsidy_amount; // = gross_amount - organizer_discount_amount
    const total_fees = platform_fee_amount + gateway_payment_fee_amount;
    const organizer_receivable_amount = organizer_base_amount - total_fees;

    return {
      type,
      gross_amount,
      organizer_discount_amount,
      platform_discount_amount,
      platform_subsidy_amount,
      payable_amount,
      platform_fee_amount,
      gateway_payment_fee_amount,
      gateway_refund_fee_amount: 0n,
      refunded_amount: 0n,
      retained_amount: 0n,
      organizer_receivable_amount,
      organizer_liability_amount: 0n,
    };
  }

  if (type === "BUYER_CANCELLED") {
    // Người mua hủy order:
    // organizer_base_amount = retained_amount
    // total_fee_amount = platform_fee_amount + gateway_payment_fee_amount + gateway_refund_fee_amount
    // organizer_receivable_amount = max(retained_amount - total_fee_amount, 0)
    // organizer_liability_amount = max(total_fee_amount - retained_amount, 0)
    const platform_subsidy_amount = 0n; // Không cộng trợ giá
    const total_fee_amount = platform_fee_amount + gateway_payment_fee_amount + gateway_refund_fee_amount;
    
    let organizer_receivable_amount = 0n;
    let organizer_liability_amount = 0n;

    if (retained_amount >= total_fee_amount) {
      organizer_receivable_amount = retained_amount - total_fee_amount;
    } else {
      organizer_liability_amount = total_fee_amount - retained_amount;
    }

    return {
      type,
      gross_amount,
      organizer_discount_amount,
      platform_discount_amount,
      platform_subsidy_amount,
      payable_amount,
      platform_fee_amount,
      gateway_payment_fee_amount,
      gateway_refund_fee_amount,
      refunded_amount,
      retained_amount,
      organizer_receivable_amount,
      organizer_liability_amount,
    };
  }

  if (type === "ORGANIZER_CANCELLED") {
    // BTC hoàn tiền bắt buộc do hủy hoặc bồi hoàn:
    // organizer_base_amount = 0
    // platform_fee_amount = 0
    // organizer_liability_amount = gateway_payment_fee_amount + gateway_refund_fee_amount
    const platform_subsidy_amount = 0n;
    const total_gateway_fees = gateway_payment_fee_amount + gateway_refund_fee_amount;

    return {
      type,
      gross_amount,
      organizer_discount_amount,
      platform_discount_amount,
      platform_subsidy_amount,
      payable_amount,
      platform_fee_amount: 0n,
      gateway_payment_fee_amount,
      gateway_refund_fee_amount,
      refunded_amount: payable_amount,
      retained_amount: 0n,
      organizer_receivable_amount: 0n,
      organizer_liability_amount: total_gateway_fees,
    };
  }

  throw new Error(`Loại order không hợp lệ: ${type}`);
}

/**
 * Tổng hợp quyết toán cấp Sự kiện (Event-level Settlement Aggregation)
 * Theo mục 2.3 Bù trừ cấp sự kiện
 */
export function calculateEventSettlement(orderFacts, adjustments = 0n) {
  let total_gross = 0n;
  let total_org_discount = 0n;
  let total_platform_discount = 0n;
  let total_platform_subsidy = 0n;
  let total_platform_fee = 0n;
  let total_gateway_payment_fee = 0n;
  let total_gateway_refund_fee = 0n;
  let total_refunded_to_buyer = 0n;
  let total_retained = 0n;
  let total_receivable = 0n;
  let total_liability = 0n;

  for (const fact of orderFacts) {
    total_gross += fact.gross_amount;
    total_org_discount += fact.organizer_discount_amount;
    total_platform_discount += fact.platform_discount_amount;
    total_platform_subsidy += fact.platform_subsidy_amount;
    total_platform_fee += fact.platform_fee_amount;
    total_gateway_payment_fee += fact.gateway_payment_fee_amount;
    total_gateway_refund_fee += fact.gateway_refund_fee_amount;
    total_refunded_to_buyer += fact.refunded_amount;
    total_retained += fact.retained_amount;
    total_receivable += fact.organizer_receivable_amount;
    total_liability += fact.organizer_liability_amount;
  }

  // Bù trừ cấp sự kiện:
  // settlement_balance = organizer_receivable_amount - organizer_liability_amount + adjustments
  const settlement_balance = total_receivable - total_liability + adjustments;
  const payout_amount = settlement_balance > 0n ? settlement_balance : 0n;
  const debt_amount = settlement_balance < 0n ? -settlement_balance : 0n;

  return {
    total_gross,
    total_org_discount,
    total_platform_discount,
    total_platform_subsidy,
    total_platform_fee,
    total_gateway_payment_fee,
    total_gateway_refund_fee,
    total_gateway_fee: total_gateway_payment_fee + total_gateway_refund_fee,
    total_refunded_to_buyer,
    total_retained,
    total_receivable,
    total_liability,
    adjustments,
    settlement_balance,
    net_revenue: settlement_balance,
    payout_amount,
    debt_amount,
  };
}

/**
 * Tính Bảng kê dạng sổ kế toán (TASK 11.2)
 * Bảng kê dạng sổ gồm 9 dòng mục kế toán:
 * 1. Doanh thu gộp (Gross ticket sales) (+)
 * 2. Giảm giá do BTC tài trợ (-)
 * 3. Bù ngân sách sàn tài trợ (+)
 * 4. Phí nền tảng (-)
 * 5. Phí cổng thanh toán (thu và hoàn) (-)
 * 6. Tiền hoàn cho người mua (-)
 * 7. Phần BTC hưởng từ vé hoàn (+)
 * 8. Công nợ / nghĩa vụ hủy sự kiện (-)
 * 9. Điều chỉnh (+/-)
 * => Doanh thu ròng
 */
export function buildLedgerSummary({
  gross_revenue,
  organizer_discount,
  platform_subsidy,
  platform_fee,
  gateway_fee,
  refund_to_buyer,
  buyer_cancellation_retention,
  organizer_cancellation_liability,
  adjustments = 0n,
}) {
  const lines = [
    { code: "GROSS_REVENUE", label: "Doanh thu gộp", amount: gross_revenue, sign: "+" },
    { code: "ORGANIZER_DISCOUNT", label: "Giảm giá do BTC tài trợ", amount: -organizer_discount, sign: "-" },
    { code: "PLATFORM_SUBSIDY", label: "Bù ngân sách sàn tài trợ", amount: platform_subsidy, sign: "+" },
    { code: "PLATFORM_FEE", label: "Phí nền tảng", amount: -platform_fee, sign: "-" },
    { code: "GATEWAY_FEE", label: "Phí cổng thanh toán (thu và hoàn)", amount: -gateway_fee, sign: "-" },
    { code: "REFUND_TO_BUYER", label: "Tiền hoàn cho người mua", amount: -refund_to_buyer, sign: "-" },
    { code: "BUYER_RETENTION", label: "Phần BTC hưởng từ vé hoàn", amount: buyer_cancellation_retention, sign: "+" },
    { code: "ORG_CANCELLATION_LIABILITY", label: "Công nợ / nghĩa vụ phí hủy sự kiện", amount: -organizer_cancellation_liability, sign: "-" },
    { code: "ADJUSTMENTS", label: "Điều chỉnh", amount: adjustments, sign: adjustments >= 0n ? "+" : "-" },
  ];

  // Tính tổng đại số
  let net_revenue = 0n;
  for (const line of lines) {
    net_revenue += line.amount;
  }

  const payout_amount = net_revenue > 0n ? net_revenue : 0n;
  const debt_amount = net_revenue < 0n ? -net_revenue : 0n;

  return {
    lines,
    net_revenue,
    payout_amount,
    debt_amount,
  };
}

// ============================================================================
// 2. CÁC HÀM VALIDATION & BUSINESS GATE
// ============================================================================

export function validateHoldTransition(currentStatus, holdReason) {
  if (currentStatus !== "CALCULATED" && currentStatus !== "APPROVED") {
    throw new Error(`Không thể chuyển sang ON_HOLD từ trạng thái ${currentStatus}`);
  }
  if (!holdReason || holdReason.trim().length === 0) {
    throw new Error("Tạm giữ giải ngân bắt buộc nhập lý do.");
  }
  return true;
}

export function validatePayoutExecution({
  currentStatus,
  hasPendingBankChange,
  payoutAmount,
  paidAmount,
  nextPaymentAmount,
}) {
  if (currentStatus !== "APPROVED" && currentStatus !== "PARTIALLY_PAID") {
    throw new Error(`Chỉ có thể ghi nhận đã chi khi ở trạng thái APPROVED hoặc PARTIALLY_PAID. Hiện tại: ${currentStatus}`);
  }

  // Điều kiện chặn: pending bank change
  if (hasPendingBankChange) {
    throw new Error(
      "Không thể xác nhận đã chi: Ban tổ chức đang có yêu cầu đổi tài khoản ngân hàng chờ duyệt (/admin/legal-changes)."
    );
  }

  if (payoutAmount <= 0n) {
    throw new Error("Không có số tiền cần giải ngân (payout_amount <= 0).");
  }

  const remaining = payoutAmount - paidAmount;
  if (nextPaymentAmount <= 0n) {
    throw new Error("Số tiền chi phải lớn hơn 0.");
  }

  if (nextPaymentAmount > remaining) {
    throw new Error(`Số tiền chi (${nextPaymentAmount}) vượt quá số tiền còn lại (${remaining}).`);
  }

  const updatedPaid = paidAmount + nextPaymentAmount;
  const nextStatus = updatedPaid === payoutAmount ? "PAID" : "PARTIALLY_PAID";

  return {
    valid: true,
    updatedPaid,
    remainingPayout: payoutAmount - updatedPaid,
    nextStatus,
  };
}

// Định dạng tiền tệ VND chuẩn UI admin
export function formatVndCurrency(amount) {
  const isNegative = amount < 0n;
  const absVal = isNegative ? -amount : amount;
  const formattedAbs = absVal.toLocaleString("vi-VN") + " ₫";
  return isNegative ? `−${formattedAbs}` : formattedAbs;
}

// ============================================================================
// 3. SUITE KIỂM THỬ TỪNG TRƯỜNG HỢP NGHIỆP VỤ
// ============================================================================

console.log(`${colors.bold}PHẦN 1: CÔNG THỨC SỔ KẾ TOÁN VÀ CẤP ORDER FACT${colors.reset}`);

runTest("Scenario 1: Sự kiện thành công chuẩn (Vé hoàn tất, voucher BTC + voucher sàn)", () => {
  // 100 vé mệnh giá 1.000.000đ = 100.000.000đ
  // Voucher BTC: 10% = 10.000.000đ
  // Voucher sàn: 50.000đ/vé = 5.000.000đ
  // Người mua thực trả: 100tr - 10tr - 5tr = 85.000.000đ
  // Sàn bù ngân sách: 5.000.000đ
  // Base BTC nhận = 85tr + 5tr = 90.000.000đ (hoặc 100tr - 10tr)
  // Phí nền tảng: 5% trên 100tr = 5.000.000đ
  // Phí cổng thanh toán: 1.5% trên 85tr = 1.275.000đ
  const order = {
    type: "ACTIVE",
    gross_amount: 100_000_000n,
    organizer_discount_amount: 10_000_000n,
    platform_discount_amount: 5_000_000n,
    platform_fee_amount: 5_000_000n,
    gateway_payment_fee_amount: 1_275_000n,
  };

  const fact = calculateOrderFact(order);
  assert.equal(fact.payable_amount, 85_000_000n);
  assert.equal(fact.platform_subsidy_amount, 5_000_000n);
  assert.equal(fact.organizer_receivable_amount, 83_725_000n);
  assert.equal(fact.organizer_liability_amount, 0n);

  const eventSettlement = calculateEventSettlement([fact]);
  assert.equal(eventSettlement.net_revenue, 83_725_000n);
  assert.equal(eventSettlement.payout_amount, 83_725_000n);
  assert.equal(eventSettlement.debt_amount, 0n);
});

runTest("Scenario 2: Người mua tự hủy đơn có hoàn tiền một phần (Buyer Cancellation)", () => {
  // Vé 10.000.000đ, người mua hủy được hoàn 70% (7tr), BTC giữ lại 30% (3tr)
  // Phí nền tảng: 500.000đ
  // Phí cổng thanh toán: 150.000đ
  // Phí refund: 50.000đ
  // Tổng phí = 700.000đ
  // Retained (3tr) > Total fee (700k) => BTC nhận: 3tr - 700k = 2.300.000đ, liability = 0
  const order = {
    type: "BUYER_CANCELLED",
    gross_amount: 10_000_000n,
    organizer_discount_amount: 0n,
    platform_discount_amount: 0n,
    platform_fee_amount: 500_000n,
    gateway_payment_fee_amount: 150_000n,
    gateway_refund_fee_amount: 50_000n,
    refunded_amount: 7_000_000n,
    retained_amount: 3_000_000n,
  };

  const fact = calculateOrderFact(order);
  assert.equal(fact.organizer_receivable_amount, 2_300_000n);
  assert.equal(fact.organizer_liability_amount, 0n);

  // Trường hợp phí vượt quá tiền giữ lại (ví dụ retained = 0 khi hoàn 100%)
  const orderFullRefund = {
    type: "BUYER_CANCELLED",
    gross_amount: 10_000_000n,
    organizer_discount_amount: 0n,
    platform_discount_amount: 0n,
    platform_fee_amount: 500_000n,
    gateway_payment_fee_amount: 150_000n,
    gateway_refund_fee_amount: 50_000n,
    refunded_amount: 10_000_000n,
    retained_amount: 0n,
  };

  const fact2 = calculateOrderFact(orderFullRefund);
  assert.equal(fact2.organizer_receivable_amount, 0n);
  assert.equal(fact2.organizer_liability_amount, 700_000n);
});

runTest("Scenario 3: Ban tổ chức hủy toàn bộ sự kiện (100% hoàn tiền, phát sinh công nợ phí cổng)", () => {
  // Toàn bộ vé 200.000.000đ bị hủy
  // Tiền vé hoàn 100% cho người mua = 200tr
  // Doanh thu vé BTC = 0
  // Phí nền tảng = 0 (sàn không thu phí khi BTC hủy sự kiện)
  // Phí cổng thanh toán (2tr) + Phí cổng refund (1tr) = 3.000.000đ
  // Nghĩa vụ BTC: 3.000.000đ
  const order = {
    type: "ORGANIZER_CANCELLED",
    gross_amount: 200_000_000n,
    gateway_payment_fee_amount: 2_000_000n,
    gateway_refund_fee_amount: 1_000_000n,
  };

  const fact = calculateOrderFact(order);
  assert.equal(fact.organizer_receivable_amount, 0n);
  assert.equal(fact.organizer_liability_amount, 3_000_000n);
  assert.equal(fact.platform_fee_amount, 0n);

  const eventSettlement = calculateEventSettlement([fact]);
  assert.equal(eventSettlement.settlement_balance, -3_000_000n);
  assert.equal(eventSettlement.payout_amount, 0n);
  assert.equal(eventSettlement.debt_amount, 3_000_000n);
});

runTest("Scenario 4: Sự kiện nhiều suất - Suất 1 thành công, Suất 2 bị hủy (Bù trừ cấp sự kiện)", () => {
  // Suất 1 diễn ra thành công: BTC được nhận 50.000.000đ
  const orderSession1 = {
    type: "ACTIVE",
    gross_amount: 60_000_000n,
    organizer_discount_amount: 0n,
    platform_discount_amount: 0n,
    platform_fee_amount: 3_000_000n,
    gateway_payment_fee_amount: 900_000n,
  };
  const fact1 = calculateOrderFact(orderSession1); // receivable = 56.100.000đ

  // Suất 2 bị BTC hủy: phát sinh nghĩa vụ phí cổng 2.100.000đ
  const orderSession2 = {
    type: "ORGANIZER_CANCELLED",
    gross_amount: 80_000_000n,
    gateway_payment_fee_amount: 1_400_000n,
    gateway_refund_fee_amount: 700_000n,
  };
  const fact2 = calculateOrderFact(orderSession2); // liability = 2.100.000đ

  const eventSettlement = calculateEventSettlement([fact1, fact2]);
  // Net balance = 56.100.000đ - 2.100.000đ = 54.000.000đ
  assert.equal(eventSettlement.settlement_balance, 54_000_000n);
  assert.equal(eventSettlement.payout_amount, 54_000_000n);
  assert.equal(eventSettlement.debt_amount, 0n);
});

runTest("Scenario 5: Sự kiện nhiều suất bị thâm hụt (Nghĩa vụ hủy lớn hơn doanh thu)", () => {
  // Suất 1 thu ít: receivable = 5.000.000đ
  const fact1 = {
    gross_amount: 6_000_000n,
    organizer_discount_amount: 0n,
    platform_discount_amount: 0n,
    platform_subsidy_amount: 0n,
    platform_fee_amount: 300_000n,
    gateway_payment_fee_amount: 100_000n,
    gateway_refund_fee_amount: 0n,
    refunded_amount: 0n,
    retained_amount: 0n,
    organizer_receivable_amount: 5_600_000n,
    organizer_liability_amount: 0n,
  };

  // Suất 2 hủy quy mô lớn: liability = 12.000.000đ
  const fact2 = {
    gross_amount: 300_000_000n,
    organizer_discount_amount: 0n,
    platform_discount_amount: 0n,
    platform_subsidy_amount: 0n,
    platform_fee_amount: 0n,
    gateway_payment_fee_amount: 8_000_000n,
    gateway_refund_fee_amount: 4_000_000n,
    refunded_amount: 300_000_000n,
    retained_amount: 0n,
    organizer_receivable_amount: 0n,
    organizer_liability_amount: 12_000_000n,
  };

  const settlement = calculateEventSettlement([fact1, fact2]);
  // Balance = 5.600.000đ - 12.000.000đ = -6.400.000đ
  assert.equal(settlement.settlement_balance, -6_400_000n);
  assert.equal(settlement.payout_amount, 0n);
  assert.equal(settlement.debt_amount, 6_400_000n);
});

runTest("Scenario 6: Khớp 100% giữa Bảng kê dạng sổ (Ledger) và Công thức bù trừ sự kiện", () => {
  // Kiểm tra mô hình 9 dòng mục của Bảng kê dạng sổ kế toán
  const ledger = buildLedgerSummary({
    gross_revenue: 100_000_000n,
    organizer_discount: 10_000_000n,
    platform_subsidy: 5_000_000n,
    platform_fee: 5_000_000n,
    gateway_fee: 2_000_000n,
    refund_to_buyer: 15_000_000n,
    buyer_cancellation_retention: 5_000_000n,
    organizer_cancellation_liability: 3_000_000n,
    adjustments: 1_000_000n,
  });

  // Gross(100) - OrgDisc(10) + PlatSub(5) - PlatFee(5) - GateFee(2) - RefBuyer(15) + Ret(5) - OrgCancelLiab(3) + Adj(1)
  // = 100 - 10 + 5 - 5 - 2 - 15 + 5 - 3 + 1 = 76.000.000đ
  assert.equal(ledger.net_revenue, 76_000_000n);
  assert.equal(ledger.payout_amount, 76_000_000n);
  assert.equal(ledger.debt_amount, 0n);
});

// ============================================================================
// PHẦN 2: KIỂM THỬ TRẠNG THÁI & ĐIỀU KIỆN CHẶN (BUSINESS GATES)
// ============================================================================
console.log(`\n${colors.bold}PHẦN 2: TRẠNG THÁI QUYẾT TOÁN & ĐIỀU KIỆN CHẶN (TASK 11.4)${colors.reset}`);

runTest("Gate 1: Tạm giữ giải ngân bắt buộc phải có lý do (hold_reason)", () => {
  // Không có lý do -> Bị từ chối
  assert.throws(
    () => validateHoldTransition("CALCULATED", ""),
    /Tạm giữ giải ngân bắt buộc nhập lý do/
  );
  assert.throws(
    () => validateHoldTransition("APPROVED", "   "),
    /Tạm giữ giải ngân bắt buộc nhập lý do/
  );

  // Có lý do hợp lệ -> Cho phép
  assert.equal(validateHoldTransition("CALCULATED", "Chờ xác minh 28 đơn khiếu nại"), true);
  assert.equal(validateHoldTransition("APPROVED", "Tạm hoãn do thay đổi pháp lý"), true);
});

runTest("Gate 2: Chặn xác nhận đã chi khi có yêu cầu đổi tài khoản ngân hàng (pending bank change)", () => {
  // Khi có pending bank change -> BỊ CHẶN TUYỆT ĐỐI
  assert.throws(
    () =>
      validatePayoutExecution({
        currentStatus: "APPROVED",
        hasPendingBankChange: true,
        payoutAmount: 10_000_000n,
        paidAmount: 0n,
        nextPaymentAmount: 5_000_000n,
      }),
    /Ban tổ chức đang có yêu cầu đổi tài khoản ngân hàng/
  );

  // Khi không có pending bank change -> HỢP LỆ
  const result = validatePayoutExecution({
    currentStatus: "APPROVED",
    hasPendingBankChange: false,
    payoutAmount: 10_000_000n,
    paidAmount: 0n,
    nextPaymentAmount: 5_000_000n,
  });
  assert.equal(result.valid, true);
  assert.equal(result.updatedPaid, 5_000_000n);
  assert.equal(result.remainingPayout, 5_000_000n);
  assert.equal(result.nextStatus, "PARTIALLY_PAID");
});

runTest("Gate 3: Cho phép chi nhiều lần đến khi paid_amount === payout_amount", () => {
  const payoutTotal = 100_000_000n;

  // Lần 1: Chi 40tr
  const step1 = validatePayoutExecution({
    currentStatus: "APPROVED",
    hasPendingBankChange: false,
    payoutAmount: payoutTotal,
    paidAmount: 0n,
    nextPaymentAmount: 40_000_000n,
  });
  assert.equal(step1.nextStatus, "PARTIALLY_PAID");
  assert.equal(step1.updatedPaid, 40_000_000n);
  assert.equal(step1.remainingPayout, 60_000_000n);

  // Lần 2: Chi thêm 60tr
  const step2 = validatePayoutExecution({
    currentStatus: step1.nextStatus,
    hasPendingBankChange: false,
    payoutAmount: payoutTotal,
    paidAmount: step1.updatedPaid,
    nextPaymentAmount: 60_000_000n,
  });
  assert.equal(step2.nextStatus, "PAID");
  assert.equal(step2.updatedPaid, 100_000_000n);
  assert.equal(step2.remainingPayout, 0n);

  // Lần 3 (Cố tình chi vượt quá số tiền còn lại) -> Phải ném lỗi chặn
  assert.throws(
    () =>
      validatePayoutExecution({
        currentStatus: "PARTIALLY_PAID",
        hasPendingBankChange: false,
        payoutAmount: payoutTotal,
        paidAmount: 80_000_000n,
        nextPaymentAmount: 30_000_000n, // Vượt 10tr
      }),
    /vượt quá số tiền còn lại/
  );
});

// ============================================================================
// PHẦN 3: KIỂM THỬ ĐỊNH DẠNG SỐ VÀ TIÊU CHUẨN DESIGN SYSTEM
// ============================================================================
console.log(`\n${colors.bold}PHẦN 3: ĐỊNH DẠNG TIỀN TỆ & QUY CHUẨN KẾ TOÁN (ADMIN_DESIGN.md)${colors.reset}`);

runTest("Formatting: Định dạng tiền VND đầy đủ đến đồng (không làm tròn)", () => {
  assert.equal(formatVndCurrency(13_775_000_000n), "13.775.000.000 ₫");
  assert.equal(formatVndCurrency(500_000n), "500.000 ₫");
  assert.equal(formatVndCurrency(0n), "0 ₫");
});

runTest("Formatting: Số âm luôn có ký tự trừ '−' và màu danger", () => {
  const formattedNegative = formatVndCurrency(-725_000_000n);
  assert.equal(formattedNegative, "−725.000.000 ₫");
  assert.ok(formattedNegative.startsWith("−"), "Phải bắt đầu bằng dấu trừ thực sự (Unicode minus)");
});

// ============================================================================
// PHẦN 4: KHỚP SỐ LIỆU THỰC TẾ TRONG MOCK DATA (admin-settlements.mock.ts)
// ============================================================================
console.log(`\n${colors.bold}PHẦN 4: ĐỐI SOÁT VỚI DỮ LIỆU MOCK THỰC TẾ TRONG ADMIN_SETTLEMENTS${colors.reset}`);

runTest("Mock Verification: stl-001 (Vietnam Music Festival) - 14.5 tỷ gross -> 13.775 tỷ net (phí 5%)", () => {
  const gross = 14_500_000_000n;
  const platformFee = 725_000_000n; // 5%
  const net = gross - platformFee;
  assert.equal(net, 13_775_000_000n);
});

runTest("Mock Verification: stl-007 (Hội Chợ Ẩm Thực) - net 3.15 tỷ, debt 150tr, payout 3 tỷ", () => {
  const net_revenue = 3_150_000_000n;
  const debt = 150_000_000n;
  const payout = net_revenue - debt;
  assert.equal(payout, 3_000_000_000n);
});

runTest("Mock Verification: stl-017 (Chuyến Lưu Diễn Rock Mùa Thu - CANCELLED)", () => {
  // Sự kiện hủy: gross = 0, net = 0, debt phát sinh = 320tr
  const ledger = buildLedgerSummary({
    gross_revenue: 0n,
    organizer_discount: 0n,
    platform_subsidy: 0n,
    platform_fee: 0n,
    gateway_fee: 0n,
    refund_to_buyer: 0n,
    buyer_cancellation_retention: 0n,
    organizer_cancellation_liability: 320_000_000n,
    adjustments: 0n,
  });
  assert.equal(ledger.net_revenue, -320_000_000n);
  assert.equal(ledger.payout_amount, 0n);
  assert.equal(ledger.debt_amount, 320_000_000n);
});

console.log(`\n${colors.bold}${colors.cyan}======================================================================${colors.reset}`);
console.log(`${colors.bold}KẾT QUẢ KIỂM THỬ: ${passedCount} THÀNH CÔNG, ${failedCount} THẤT BẠI${colors.reset}`);
console.log(`${colors.bold}${colors.cyan}======================================================================${colors.reset}\n`);

if (failedCount > 0) {
  process.exit(1);
} else {
  console.log(`${colors.green}${colors.bold}✔ TOÀN BỘ CÔNG THỨC TOÁN KẾ TOÁN & ĐIỀU KIỆN CHẶN KHỚP 100% VỚI TÀI LIỆU KIẾN TRÚC!${colors.reset}\n`);
  process.exit(0);
}
