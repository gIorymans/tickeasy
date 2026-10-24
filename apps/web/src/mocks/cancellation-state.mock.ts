import type { CancellationStatus } from "@/types/ticket";
import { readMockCookie } from "./mock-utils";

// State of the mock buyer cancellations, shared by the ticket mocks (tickets of a cancelled order
// read as voided) and the cancellation mocks. Kept in localStorage so a reload, the ticket detail
// and "Vé của tôi" all see the same cancellation. The outcome comes from a cookie set on /dev/mock.

export const MOCK_CANCELLATION_COOKIE = "tickeasy_mock_cancellation";

export type MockCancellationOutcome =
  | "refund-later"
  | "refund-now"
  | "refund-pending"
  | "refund-failed"
  | "network-once"
  | "rejected"
  | "server-error";

export const MOCK_CANCELLATION_OUTCOMES: { outcome: MockCancellationOutcome; label: string }[] = [
  { outcome: "refund-later", label: "MoMo xác nhận hoàn tiền sau khoảng 8 giây (Đang hoàn rồi Đã hoàn)" },
  { outcome: "refund-now", label: "MoMo hoàn tiền ngay (Đã hoàn)" },
  { outcome: "refund-pending", label: "MoMo chưa trả kết quả (Đang hoàn, không đổi)" },
  { outcome: "refund-failed", label: "MoMo từ chối hoàn tiền sau khoảng 8 giây (Thất bại)" },
  { outcome: "network-once", label: "Lần gửi đầu mất kết nối, gửi lại thì thành công" },
  { outcome: "rejected", label: "Máy chủ từ chối: một vé của đơn vừa được soát" },
  { outcome: "server-error", label: "Máy chủ lỗi khi gửi yêu cầu" },
];

/** Outcomes that create a cancellation; the others fail the request. */
export type MockSettledOutcome = Extract<
  MockCancellationOutcome,
  "refund-later" | "refund-now" | "refund-pending" | "refund-failed"
>;

export interface MockCancellationRecord {
  id: string;
  orderId: string;
  idempotencyKey: string;
  outcome: MockSettledOutcome;
  /** Epoch milliseconds. */
  requestedAt: number;
  refundRateBp: number;
  refundBaseAmount: number;
  refundAmount: number;
}

const STORAGE_KEY = "tickeasy_mock_cancellations";
/** How long MoMo takes to answer in the `refund-later` and `refund-failed` outcomes. */
export const MOCK_PROVIDER_DELAY_MS = 8_000;

export function readCancellationOutcome(): MockCancellationOutcome {
  const value = readMockCookie(MOCK_CANCELLATION_COOKIE);
  return MOCK_CANCELLATION_OUTCOMES.find((item) => item.outcome === value)?.outcome ?? "refund-later";
}

function readAll(): Record<string, MockCancellationRecord> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, MockCancellationRecord>;
  } catch {
    // A hand-edited or old entry: start again rather than break every ticket screen.
    return {};
  }
}

export function findMockCancellation(orderId: string): MockCancellationRecord | null {
  return readAll()[orderId] ?? null;
}

export function saveMockCancellation(record: MockCancellationRecord): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...readAll(), [record.orderId]: record }));
}

/** Forgets every mock cancellation, so the tickets are valid again. */
export function resetMockCancellations(): void {
  window.localStorage.removeItem(STORAGE_KEY);
}

/** State of the cancellation now, as Booking Service would have moved it (buyer-order-cancellation-flow 5). */
export function mockCancellationStatus(record: MockCancellationRecord, now = Date.now()): CancellationStatus {
  const answered = now >= record.requestedAt + MOCK_PROVIDER_DELAY_MS;
  switch (record.outcome) {
    case "refund-now":
      return "COMPLETED";
    case "refund-later":
      return answered ? "COMPLETED" : "PROCESSING";
    case "refund-pending":
      return "PROCESSING";
    case "refund-failed":
      return answered ? "FAILED" : "PROCESSING";
  }
}

/** Refund of one ticket of the order at the cancellation's rate, rounded HALF_UP to the đồng. */
export function mockTicketRefund(paidPrice: number, refundRateBp: number): number {
  return Math.round((paidPrice * refundRateBp) / 10_000);
}
