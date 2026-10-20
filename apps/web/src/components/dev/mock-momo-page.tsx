"use client";

import { useSearchParams } from "next/navigation";
import { useSyncExternalStore } from "react";
import { ButtonLink } from "@/components/ui/button-link";
import { bookingPaymentPath } from "@/config/routes";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import { readState } from "@/mocks/booking.mock";
import { findMockMomoTransaction, MOCK_MOMO_TRANSACTION_PARAM } from "@/mocks/payment.mock";

function subscribeNever(): () => void {
  return () => undefined;
}

// Dev tool, not a product screen: Vietnamese only, no message catalog.

/** Rendered on the server, where the mock storage does not exist. */
const SERVER_SNAPSHOT = "server";

/**
 * Stand-in for the MoMo payment page that `pay_url` opens in mock mode. Shows what the gateway
 * created, including how many transactions exist for the hold, to check that retries reused the
 * idempotency key. The payment result belongs to TASK 10.
 */
export function MockMomoPage() {
  const params = useSearchParams();
  const transactionId = params.get(MOCK_MOMO_TRANSACTION_PARAM) ?? "";
  const { formatPrice, formatDateTime } = useEventFormatters();
  // Mock storage only exists in the browser.
  const transaction = useSyncExternalStore(
    subscribeNever,
    () => JSON.stringify(findMockMomoTransaction(transactionId)),
    () => SERVER_SNAPSHOT,
  );
  const isRead = transaction !== SERVER_SNAPSHOT;
  const parsed = isRead ? (JSON.parse(transaction) as ReturnType<typeof findMockMomoTransaction>) : null;
  const sessionId = parsed
    ? (readState().reservations.find((item) => item.id === parsed.reservationId)?.sessionId ?? null)
    : null;

  return (
    <main className="mx-auto flex w-full max-w-reading-max flex-col gap-xl px-margin-mobile py-2xl">
      <header className="flex flex-col gap-sm">
        <p className="text-label-sm text-ink-subtle">Chỉ có khi chạy npm run dev</p>
        <h1 className="text-headline-lg text-ink">Trang thanh toán MoMo giả lập</h1>
        <p className="text-body-md text-ink-muted">
          Trình duyệt đã rời Tickeasy sang trang thanh toán của cổng. Kết quả thanh toán được làm ở TASK 10.
        </p>
      </header>
      {parsed ? (
        <dl className="flex flex-col gap-md bg-surface p-lg">
          <div className="flex flex-col gap-xs">
            <dt className="text-body-sm text-ink-subtle">Mã đơn hàng</dt>
            <dd className="font-mono text-code-md break-all text-ink">{parsed.orderId}</dd>
          </div>
          <div className="flex flex-col gap-xs">
            <dt className="text-body-sm text-ink-subtle">Số tiền</dt>
            <dd className="text-price-lg text-ink">{formatPrice(parsed.amount)}</dd>
          </div>
          <div className="flex flex-col gap-xs">
            <dt className="text-body-sm text-ink-subtle">Hết hạn thanh toán</dt>
            <dd className="text-body-md text-ink">{formatDateTime(parsed.expiresAt)}</dd>
          </div>
          <div className="flex flex-col gap-xs">
            <dt className="text-body-sm text-ink-subtle">Số giao dịch đã tạo cho phiên giữ chỗ này</dt>
            <dd className="text-body-md text-ink">{parsed.transactionsForHold}</dd>
          </div>
        </dl>
      ) : (
        isRead && <p className="bg-surface p-lg text-body-md text-ink">Không tìm thấy giao dịch {transactionId}.</p>
      )}
      {sessionId && (
        <ButtonLink href={bookingPaymentPath(sessionId)} variant="secondary" className="self-start">
          Quay lại bước thanh toán
        </ButtonLink>
      )}
    </main>
  );
}
