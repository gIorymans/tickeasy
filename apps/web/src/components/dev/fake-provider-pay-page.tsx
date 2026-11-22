"use client";

import { useLocale } from "next-intl";
import { useParams, useSearchParams } from "next/navigation";
import { useState } from "react";
import { paymentResultPath } from "@/config/routes";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import { getPathname } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";

// Dev tool, not a product screen: Vietnamese only, no message catalog.

type FakeOutcome = "SUCCESS" | "FAILED" | "CANCELLED";

interface OutcomeOption {
  id: string;
  label: string;
  result: FakeOutcome;
  invalidSignature?: boolean;
}

const OUTCOMES: readonly OutcomeOption[] = [
  { id: "success", label: "Thanh toán thành công", result: "SUCCESS" },
  { id: "failed", label: "Thanh toán thất bại (ví không đủ tiền)", result: "FAILED" },
  { id: "cancelled", label: "Người mua hủy giao dịch", result: "CANCELLED" },
  { id: "forged", label: "Callback sai chữ ký (Payment phải từ chối)", result: "SUCCESS", invalidSignature: true },
];

const FAILURE_REASONS: Partial<Record<FakeOutcome, string>> = {
  FAILED: "Insufficient balance (fake provider)",
  CANCELLED: "Cancelled by buyer (fake provider)",
};

/** Same-origin path of the Tickeasy result page; relative, so it renders the same on the server. */
function resultPath(orderId: string, locale: AppLocale): string {
  return getPathname({ href: paymentResultPath(orderId), locale });
}

/**
 * Checkout page of the dev fake payment provider (`FAKE_PROVIDER`), opened by the `payUrl` Payment
 * returns. Each choice is sent as a signed gateway callback through the Payment dev endpoint, then
 * the browser returns to the Tickeasy result page, which reads the order from the gateway and trusts
 * nothing in this page's query.
 */
export function FakeProviderPayPage() {
  const { transactionId } = useParams<{ transactionId: string }>();
  const params = useSearchParams();
  const locale = useLocale() as AppLocale;
  const { formatPrice, formatDateTime } = useEventFormatters();
  const orderId = params.get("orderId");
  const amount = Number(params.get("amount"));
  const expiresAt = params.get("expiresAt");
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function report(option: OutcomeOption): Promise<void> {
    setPending(option.id);
    setMessage(null);
    try {
      const response = await fetch("/api/dev/fake-provider/payment-results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentTransactionId: transactionId,
          result: option.result,
          failureReason: FAILURE_REASONS[option.result] ?? null,
          invalidSignature: option.invalidSignature ?? false,
        }),
      });
      const body = (await response.json().catch(() => null)) as {
        code?: string;
        message?: string;
        data?: { outcome?: string };
      } | null;
      if (!response.ok) {
        setMessage(`Payment trả ${response.status} ${body?.code ?? ""}: ${body?.message ?? "không rõ lỗi"}`);
        return;
      }
      if (orderId) {
        window.location.assign(resultPath(orderId, locale));
        return;
      }
      setMessage(`Đã gửi kết quả (${body?.data?.outcome ?? "OK"}). Không có mã đơn để quay về trang kết quả.`);
    } catch (cause) {
      setMessage(`Không gọi được Payment: ${String(cause)}`);
    } finally {
      setPending(null);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-reading-max flex-col gap-xl px-margin-mobile py-2xl">
      <header className="flex flex-col gap-sm">
        <p className="text-label-sm text-ink-subtle">Chỉ có khi chạy npm run dev</p>
        <h1 className="text-headline-lg text-ink">Cổng thanh toán giả lập (Fake wallet)</h1>
        <p className="text-body-md text-ink-muted">
          Trình duyệt đã rời Tickeasy sang trang của cổng thanh toán. Chọn kết quả cổng trả về: Payment nhận callback có
          chữ ký như từ cổng thật, rồi trang kết quả của Tickeasy hỏi trạng thái đơn từ máy chủ.
        </p>
      </header>
      <dl className="flex flex-col gap-md bg-surface p-lg">
        <div className="flex flex-col gap-xs">
          <dt className="text-body-sm text-ink-subtle">Mã giao dịch</dt>
          <dd className="font-mono text-code-md break-all text-ink">{transactionId}</dd>
        </div>
        {orderId && (
          <div className="flex flex-col gap-xs">
            <dt className="text-body-sm text-ink-subtle">Mã đơn hàng</dt>
            <dd className="font-mono text-code-md break-all text-ink">{orderId}</dd>
          </div>
        )}
        {Number.isFinite(amount) && amount > 0 && (
          <div className="flex flex-col gap-xs">
            <dt className="text-body-sm text-ink-subtle">Số tiền</dt>
            <dd className="text-price-lg text-ink">{formatPrice(amount)}</dd>
          </div>
        )}
        {expiresAt && (
          <div className="flex flex-col gap-xs">
            <dt className="text-body-sm text-ink-subtle">Hết hạn thanh toán</dt>
            <dd className="text-body-md text-ink">{formatDateTime(expiresAt)}</dd>
          </div>
        )}
      </dl>
      <section className="flex flex-col gap-md">
        <h2 className="text-headline-sm text-ink">Kết quả cổng trả về</h2>
        <ul className="flex flex-col bg-surface">
          {OUTCOMES.map((option) => (
            <li key={option.id} className="border-b border-border last:border-b-0">
              <button
                type="button"
                disabled={pending !== null}
                className="flex min-h-tap-min w-full items-center p-lg text-left text-body-md text-ink hover:bg-neutral disabled:text-ink-subtle"
                onClick={() => void report(option)}
              >
                {pending === option.id ? "Đang gửi..." : option.label}
              </button>
            </li>
          ))}
        </ul>
        {message && (
          <p role="alert" className="bg-surface p-lg text-body-md text-ink">
            {message}
          </p>
        )}
      </section>
      {orderId && (
        <a href={resultPath(orderId, locale)} className="self-start text-body-md text-ink underline">
          Quay về Tickeasy mà không trả kết quả
        </a>
      )}
    </main>
  );
}
