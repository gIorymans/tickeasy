"use client";

import { useTranslations } from "next-intl";
import { InlineError } from "@/components/feedback/inline-error";
import { Button } from "@/components/ui/button";

interface EventListFooterProps {
  shown: number;
  total: number;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  onLoadMore: () => void;
}

/** "Showing x of y" plus the "Show more" button, or the retry block when the next page failed. */
export function EventListFooter({
  shown,
  total,
  hasNextPage,
  isFetchingNextPage,
  isFetchNextPageError,
  onLoadMore,
}: EventListFooterProps) {
  const t = useTranslations("EventList");

  return (
    <div className="flex flex-col items-start gap-md">
      <p className="text-body-sm text-ink-subtle">{t("shownCount", { shown, total })}</p>
      {isFetchNextPageError ? (
        <InlineError
          message={t("loadMoreError")}
          action={
            <Button variant="secondary" disabled={isFetchingNextPage} onClick={onLoadMore}>
              {isFetchingNextPage ? t("retrying") : t("retry")}
            </Button>
          }
        />
      ) : (
        hasNextPage && (
          <Button variant="secondary" disabled={isFetchingNextPage} onClick={onLoadMore}>
            {isFetchingNextPage ? t("loadingMore") : t("showMore")}
          </Button>
        )
      )}
    </div>
  );
}
