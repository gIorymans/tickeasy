"use client";

import { Copy } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useCopyText } from "@/hooks/use-copy-text";

/**
 * DESIGN.md `order-code`: the code on a `neutral` block in `code-md`, with "Sao chép". The result of
 * the copy is announced next to the button.
 */
export function OrderCode({ code }: { code: string }) {
  const t = useTranslations("Orders.code");
  const { status, copy } = useCopyText();

  return (
    <div className="flex flex-wrap items-center gap-x-sm gap-y-xs">
      <span className="min-w-0 rounded-sm bg-neutral p-sm font-mono text-code-md break-words text-ink">{code}</span>
      <Button variant="tertiary" onClick={() => void copy(code)} aria-label={t("copyLabel")}>
        <Copy aria-hidden size={20} strokeWidth={1.75} />
        {t("copy")}
      </Button>
      <p role="status" className="text-body-sm text-ink-muted">
        {status === "copied" && t("copied")}
        {status === "failed" && t("copyFailed")}
      </p>
    </div>
  );
}
