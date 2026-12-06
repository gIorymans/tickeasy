"use client";

import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { ADMIN_CONTROL_HEIGHT_CLASS, adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminDateTime } from "@/components/admin/ui/admin-cells";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { ADMIN_OVERLAY_ROOT_CLASS } from "@/components/admin/ui/admin-overlay";
import { useAddFeaturedEvent, useFeaturableEventSearch } from "@/hooks/use-admin-featured-events";
import { useDebouncedValue } from "@/hooks/use-debounce";
import { cn } from "@/lib/cn";
import { formatDisplayCode } from "@/lib/format/display-code";
import { FeaturedEventError } from "@/lib/admin/featured-events";
import type { FeaturedEventDto } from "@/types/admin";
import { FeaturedEventBanner } from "./featured-event-banner";
import { FeaturedEventStateTag, useEventName } from "./featured-event-cells";
import { useAdminErrorMessage } from "@/components/admin/ui/use-admin-error-message";

const SEARCH_DELAY_MS = 300;

interface AddFeaturedEventDialogProps {
  onClose: () => void;
  /** Called with the pinned event once it is saved. */
  onPinned: (event: FeaturedEventDto) => void;
}

/**
 * Add-event dialog of TASK 16.2: search approved events by name or code. Cancelled and ended
 * events are listed with the reason they cannot be pinned instead of a pin button.
 */
export function AddFeaturedEventDialog({ onClose, onPinned }: AddFeaturedEventDialogProps) {
  const describeError = useAdminErrorMessage();
  const t = useTranslations("AdminFeaturedEvents.addDialog");
  const nameOf = useEventName();
  const searchId = useId();
  const hintId = useId();
  const [term, setTerm] = useState("");
  const debouncedTerm = useDebouncedValue(term, SEARCH_DELAY_MS);
  const search = useFeaturableEventSearch(debouncedTerm);
  const add = useAddFeaturedEvent();
  const [pinningId, setPinningId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isRunning = useRef(false);

  const pin = async (event: FeaturedEventDto) => {
    if (isRunning.current) return;
    isRunning.current = true;
    setPinningId(event.id);
    setError(null);
    try {
      await add.mutateAsync(event.id);
      onPinned(event);
    } catch (failure) {
      setError(failure instanceof FeaturedEventError ? t(`rejected.${failure.reason}`) : describeError(failure, t("rejected.failed")));
    } finally {
      isRunning.current = false;
      setPinningId(null);
    }
  };

  const action = (event: FeaturedEventDto) => {
    if (event.is_featured) {
      return <span className="text-admin-body-sm text-admin-ink-muted">{t("alreadyPinned")}</span>;
    }
    if (event.state === "CANCELLED" || event.state === "ENDED") {
      return <span className="text-admin-body-sm text-admin-ink-muted">{t(`blocked.${event.state}`)}</span>;
    }
    return (
      <button
        type="button"
        onClick={() => void pin(event)}
        disabled={pinningId !== null}
        aria-label={t("pinLabel", { name: nameOf(event) })}
        className={cn(adminButtonVariants({ variant: "secondary" }), "h-8 px-admin-md")}
      >
        {pinningId === event.id ? t("pinning") : t("pin")}
      </button>
    );
  };

  const results = search.data ?? [];
  const isSearching = search.isFetching || term !== debouncedTerm;

  return (
    <ModalOverlay
      isOpen
      onOpenChange={(open) => {
        if (!open && pinningId === null) onClose();
      }}
      isDismissable={pinningId === null}
      className={cn(
        ADMIN_OVERLAY_ROOT_CLASS,
        "fixed inset-0 z-50 flex items-center justify-center bg-admin-ink/40 p-admin-lg data-[entering]:animate-admin-fade-in",
      )}
    >
      <Modal className="flex max-h-full w-full flex-col overflow-hidden rounded-admin-md bg-admin-surface shadow-admin-overlay outline-none md:w-[720px]">
        <Dialog className="flex min-h-0 flex-1 flex-col outline-none">
          <div className="flex flex-col gap-admin-md border-b border-admin-border p-admin-xl">
            <Heading slot="title" className="text-admin-title-sm text-admin-ink">
              {t("title")}
            </Heading>
            <div className="flex flex-col gap-admin-xs">
              <label htmlFor={searchId} className="text-admin-label-md text-admin-ink-muted">
                {t("searchLabel")}
              </label>
              <input
                id={searchId}
                type="search"
                autoFocus
                value={term}
                onChange={(event) => setTerm(event.target.value)}
                placeholder={t("searchPlaceholder")}
                aria-describedby={hintId}
                className={cn(
                  "w-full rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info max-md:text-[16px]",
                  ADMIN_CONTROL_HEIGHT_CLASS,
                )}
              />
              <p id={hintId} className="text-admin-body-sm text-admin-ink-muted">
                {t("hint")}
              </p>
            </div>
            {error && <AdminNotice tone="danger" message={error} />}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto" aria-busy={isSearching}>
            <p role="status" className="sr-only">
              {isSearching ? t("searching") : ""}
            </p>
            {search.isError && (
              <div className="p-admin-lg">
                <AdminNotice
                  tone="danger"
                  message={t("error")}
                  action={
                    <button
                      type="button"
                      onClick={() => void search.refetch()}
                      className={adminButtonVariants({ variant: "secondary" })}
                    >
                      {t("retry")}
                    </button>
                  }
                />
              </div>
            )}
            {search.data && results.length === 0 && (
              <p className="p-admin-xl text-admin-body-md text-admin-ink-muted">{t("noResults")}</p>
            )}
            {results.length > 0 && (
              <ul aria-label={t("resultsLabel")} className={cn("divide-y divide-admin-border", isSearching && "opacity-60")}>
                {results.map((event) => (
                  <li key={event.id} className="flex flex-col gap-admin-sm px-admin-xl py-admin-md sm:flex-row sm:items-center">
                    <div className="flex min-w-0 flex-1 items-start gap-admin-md">
                      <FeaturedEventBanner url={event.banner_url} name={nameOf(event)} />
                      <div className="flex min-w-0 flex-col gap-admin-xs">
                        <span className="break-words text-admin-body-md text-admin-ink">{nameOf(event)}</span>
                        <span className="font-admin-mono text-admin-label-sm break-all text-admin-ink-muted">{formatDisplayCode("event", event.id)}</span>
                        {event.organizer_name && (
                          <span className="text-admin-body-sm text-admin-ink-muted">{event.organizer_name}</span>
                        )}
                        <span className="flex flex-wrap items-center gap-admin-sm text-admin-body-sm">
                          <FeaturedEventStateTag state={event.state} />
                          <AdminDateTime value={event.next_session_at} />
                        </span>
                      </div>
                    </div>
                    <div className="shrink-0 sm:text-right">{action(event)}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex justify-end border-t border-admin-border px-admin-xl py-admin-md">
            <button
              type="button"
              onClick={onClose}
              disabled={pinningId !== null}
              className={adminButtonVariants({ variant: "secondary" })}
            >
              {t("close")}
            </button>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
