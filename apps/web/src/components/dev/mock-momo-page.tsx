"use client";

import { useLocale } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useSyncExternalStore } from "react";
import { ButtonLink } from "@/components/ui/button-link";
import { bookingPaymentPath, paymentResultPath } from "@/config/routes";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import { getPathname } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { readState } from "@/mocks/booking.mock";
import {
  findMockMomoTransaction,
  MOCK_MOMO_OUTCOMES,
  MOCK_MOMO_TRANSACTION_PARAM,
  recordMockMomoOutcome,
  type MockMomoOutcomeOption,
} from "@/mocks/payment.mock";

function subscribeNever(): () => void {
  return () => undefined;
}

// Dev tool, not a product screen: Vietnamese only, no message catalog.

/** Rendered on the server, where the mock storage does not exist. */
const SERVER_SNAPSHOT = "server";

/**
 * Sends the browser back to Tickeasy the way MoMo does, with MoMo's own redirect parameters. The
 * result page ignores them and asks the gateway for the order instead.
 */
function returnFromMomo(transactionId: string, option: MockMomoOutcomeOption, locale: AppLocale): void {
  const orderId = recordMockMomoOutcome(transactionId, option.outcome);
  if (!orderId) return;
  const query = new URLSearchParams({
    partnerCode: "MOMO",
    orderId,
    requestId: transactionId,
    resultCode: String(option.resultCode),
    message: option.resultCode === 0 ? "Successful." : "Transaction denied.",
  });
  // A full page load, as when MoMo redirects: nothing of this page's client state survives.
  const target = new URL(getPathname({ href: paymentResultPath(orderId), locale }), window.location.origin);
  target.search = query.toString();
  window.location.assign(target);
}

/**
 * Stand-in for the MoMo payment page that `pay_url` opens in mock mode. Shows what the gateway
 * created, including how many transactions exist for the hold (to check that retries reused the
 * idempotency key), and lets the tester pick what MoMo answers before returning to Tickeasy.
 */
export function MockMomoPage() {
  const params = useSearchParams();
  const locale = useLocale();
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
          Trình duyệt đã rời Tickeasy sang trang thanh toán của cổng. Chọn kết quả MoMo trả về; trang kết quả của
          Tickeasy bỏ qua tham số trên đường dẫn và hỏi trạng thái đơn từ máy chủ.
        </p>
      </header>
      {parsed ? (
        <>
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
          <section className="flex flex-col gap-md">
            <h2 className="text-headline-sm text-ink">Kết quả MoMo trả về</h2>
            <ul className="flex flex-col bg-surface">
              {MOCK_MOMO_OUTCOMES.map((option) => (
                <li key={option.outcome} className="border-b border-border last:border-b-0">
                  <button
                    type="button"
                    className="flex min-h-tap-min w-full items-center p-lg text-left text-body-md text-ink hover:bg-neutral"
                    onClick={() => returnFromMomo(transactionId, option, locale)}
                  >
                    {option.label}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </>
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
