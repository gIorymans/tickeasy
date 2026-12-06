"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { CopyIcon } from "@/components/ui/copy-icon";
import { useCopyText } from "@/hooks/use-copy-text";
import { formatDisplayCode } from "@/lib/format/display-code";

/**
 * DESIGN.md `order-code`: the code on a `neutral` block in `code-md`, with a copy button. A copy is
 * confirmed by the icon turning into a tick; the screen reader hears it through a hidden status.
 * Only a failed copy shows text, because that is the one result the icon cannot show.
 */
export function OrderCode({ code }: { code: string }) {
  const t = useTranslations("Orders.code");
  const { status, copy } = useCopyText();
  const isCopied = status === "copied";
  const displayCode = formatDisplayCode("order", code);

  return (
    <div className="flex flex-wrap items-center gap-x-sm gap-y-xs">
      <span className="min-w-0 rounded-sm bg-neutral p-sm font-mono text-code-md break-words text-ink">{displayCode}</span>
      <Button variant="tertiary" onClick={() => void copy(displayCode)} aria-label={t("copyLabel")}>
        <CopyIcon isCopied={isCopied} />
      </Button>
      <p role="status" className={status === "failed" ? "text-body-sm text-ink-muted" : "sr-only"}>
        {isCopied && t("copied")}
        {status === "failed" && t("copyFailed")}
      </p>
    </div>
  );
}
