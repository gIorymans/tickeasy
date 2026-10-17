"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { Button } from "@/components/ui/button";
import { SearchFilterPanel, type SearchFilterPanelProps } from "./search-filter-panel";

interface SearchFiltersSheetProps extends Omit<SearchFilterPanelProps, "chipLayout"> {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Results for the filters chosen so far, shown on the close button. */
  resultCount: number | null;
  isCounting: boolean;
}

/**
 * Phone bottom sheet with every filter. Filters apply as they are chosen, so the
 * results behind the sheet are already up to date when it closes.
 */
export function SearchFiltersSheet({
  isOpen,
  onOpenChange,
  resultCount,
  isCounting,
  ...panelProps
}: SearchFiltersSheetProps) {
  const t = useTranslations("Search");

  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isDismissable
      className="fixed inset-0 z-40 bg-ink/55 data-[entering]:animate-overlay-in data-[exiting]:animate-overlay-out"
    >
      <Modal className="fixed inset-x-0 bottom-0 flex max-h-[85dvh] flex-col rounded-t-md bg-surface shadow-overlay outline-none data-[entering]:animate-sheet-in data-[exiting]:animate-sheet-out">
        <Dialog className="flex min-h-0 flex-1 flex-col outline-none">
          {({ close }) => (
            <>
              <div className="flex items-center justify-between gap-md border-b border-border py-xs pr-xs pl-lg">
                <Heading slot="title" className="text-headline-sm text-ink">
                  {t("filtersHeading")}
                </Heading>
                <button
                  type="button"
                  onClick={close}
                  aria-label={t("closeFilters")}
                  className="inline-flex size-tap-min items-center justify-center rounded-sm text-ink"
                >
                  <X aria-hidden size={20} strokeWidth={1.75} />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-lg">
                <SearchFilterPanel {...panelProps} chipLayout="scroll" />
              </div>
              <div className="border-t border-border p-lg pb-[calc(var(--spacing-lg)+env(safe-area-inset-bottom))]">
                {/* The sheet's single main action, so it carries the yellow button. */}
                <Button variant="primary" onClick={close} className="w-full">
                  {isCounting || resultCount === null
                    ? t("showResultsLoading")
                    : t("showResults", { count: resultCount })}
                </Button>
              </div>
            </>
          )}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
