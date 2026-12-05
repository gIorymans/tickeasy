"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { AdminPage, AdminPageHeader } from "@/components/admin/admin-page";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminConfirmDialog } from "@/components/admin/ui/admin-confirm-dialog";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { AdminTimedNotice } from "@/components/admin/ui/admin-timed-notice";
import { ADMIN_ROUTES } from "@/config/admin-routes";
import { useFeeRates, useSaveFeeRates } from "@/hooks/use-admin-fee-rates";
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import { FeeRateSaveError, FeeRateValidationError } from "@/lib/admin/fee-rate";
import type { FeeRateOverviewDto, FeeRateScope } from "@/types/admin";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { FeeRateHistory } from "./fee-rate-history";
import { FeeRateLookup } from "./fee-rate-lookup";
import { FeeRateTabs } from "./fee-rate-tabs";
import { EventsZone, OrganizationsZone, PlatformZone } from "./fee-rate-zones";
import type { FeeRateDraft } from "./use-fee-rate-draft";
import { useFeeRateDraft } from "./use-fee-rate-draft";
import { useAdminErrorMessage } from "@/components/admin/ui/use-admin-error-message";

/** `at` tells two saves apart, so each success notice gets its own countdown. */
type Feedback = { tone: "success" | "danger"; message: string; at: number } | null;

/** One "before → after" sentence per pending change, for the review dialog. */
function useChangeSummary(data: FeeRateOverviewDto | undefined, draft: FeeRateDraft): string[] {
  const t = useTranslations("AdminFeeRates.review");
  const { formatFeeRate } = useAdminFormatters();
  if (!data || !draft.isDirty) return [];
  const rate = (bp: number | null | undefined) => (bp === null || bp === undefined ? t("none") : formatFeeRate(bp));
  const changes = draft.toChanges();
  return [
    ...(changes.platform_bp !== null ? [t("platform", { before: rate(data.platform.rate_bp), after: rate(changes.platform_bp) })] : []),
    ...changes.events.map((change) => {
      const event = data.events.find((item) => item.id === change.id);
      return t("event", { name: event?.name ?? change.id, before: rate(event?.override?.rate_bp), after: rate(change.rate_bp) });
    }),
    ...changes.organizations.map((change) => {
      const organization = data.organizations.find((item) => item.id === change.id);
      return t("organization", { name: organization?.display_name ?? change.id, before: rate(organization?.override?.rate_bp), after: rate(change.rate_bp) });
    }),
  ];
}

/**
 * Screen Tỷ lệ phí (TASK 18): the three levels in priority order, edited together and saved at
 * once under the fixed sentence about approved events, with an unsaved-changes guard and history.
 */
export function FeeRatesPage() {
  const tPages = useTranslations("AdminPages");
  const t = useTranslations("AdminFeeRates");
  const query = useFeeRates();
  const save = useSaveFeeRates();
  const describeError = useAdminErrorMessage();
  const draft = useFeeRateDraft(query.data);
  const guard = useLeaveGuard(draft.isDirty, ADMIN_ROUTES.feeRates);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [showInvalid, setShowInvalid] = useState(false);
  const [isReviewing, setIsReviewing] = useState(false);
  const [level, setLevel] = useState<FeeRateScope>("EVENT");
  const summary = useChangeSummary(query.data, draft);
  const isRunning = useRef(false);
  const isPending = save.isPending;
  const errorCount = Object.keys(draft.errors).length;

  /** Opens the review, or points at the fields still wrong. */
  const handleReview = () => {
    if (!draft.isDirty) return;
    if (draft.firstErrorLevel) {
      setShowInvalid(true);
      setLevel(draft.firstErrorLevel);
      return;
    }
    setFeedback(null);
    setIsReviewing(true);
  };

  /** Saves from the review dialog; a network failure keeps it open with its own error. */
  const handleSave = async () => {
    if (isRunning.current || !draft.isDirty) return;
    isRunning.current = true;
    setFeedback(null);
    try {
      await save.mutateAsync(draft.toChanges());
      draft.reset();
      setShowInvalid(false);
      setIsReviewing(false);
      setFeedback({ tone: "success", message: t("save.saved"), at: Date.now() });
    } catch (error) {
      if (!(error instanceof FeeRateValidationError)) throw error;
      setIsReviewing(false);
      setFeedback({ tone: "danger", message: t("save.invalid", { count: Object.keys(error.errors).length }), at: Date.now() });
    } finally {
      isRunning.current = false;
    }
  };

  /** Names the organization or event whose change was refused. */
  const describeSaveError = (error: unknown) => {
    if (!(error instanceof FeeRateSaveError)) return describeError(error);
    const name =
      query.data?.events.find((item) => item.id === error.targetId)?.name ??
      query.data?.organizations.find((item) => item.id === error.targetId)?.display_name ??
      error.targetId;
    return describeError(error.reason, t("save.refused", { name }));
  };

  const dismissButton = (
    <button type="button" onClick={() => setFeedback(null)} className={adminButtonVariants({ variant: "ghost" })}>
      {t("save.dismiss")}
    </button>
  );

  return (
    <AdminPage>
      <AdminPageHeader title={tPages("feeRates")} description={t("intro")} />

      {feedback &&
        (feedback.tone === "success" ? (
          // Keyed by the save time so a second save restarts the 5s countdown.
          <AdminTimedNotice key={feedback.at} tone="success" message={feedback.message} action={dismissButton} onDismiss={() => setFeedback(null)} />
        ) : (
          <AdminNotice tone="danger" message={feedback.message} action={dismissButton} />
        ))}

      {query.isPending && (
        <div role="status" className="flex flex-col gap-admin-md">
          <span className="sr-only">{t("loading")}</span>
          {Array.from({ length: 3 }, (_, index) => (
            <span key={index} aria-hidden className="block h-40 rounded-admin-md bg-admin-table-header" />
          ))}
        </div>
      )}

      {query.isError && (
        <AdminNotice
          tone="danger"
          message={t("error")}
          action={
            <button type="button" onClick={() => void query.refetch()} className={adminButtonVariants({ variant: "secondary" })}>
              {t("retry")}
            </button>
          }
        />
      )}

      {query.data && (
        <>
          <FeeRateLookup data={query.data} draft={draft} />
          <AdminNotice tone="info" message={t("tabs.order")} />
          <section aria-label={t("tabs.label")} className="overflow-hidden rounded-admin-md border border-admin-border bg-admin-surface">
            <FeeRateTabs draft={draft} active={level} onChange={setLevel} />
            {level === "EVENT" && <EventsZone data={query.data} draft={draft} disabled={isPending} />}
            {level === "ORGANIZATION" && <OrganizationsZone data={query.data} draft={draft} disabled={isPending} />}
            {level === "PLATFORM" && <PlatformZone data={query.data} draft={draft} disabled={isPending} />}
          </section>

          {/* Save bar stays in view while there are changes, so they are not forgotten. */}
          <div className="sticky bottom-admin-md z-10 flex flex-col gap-admin-sm rounded-admin-md border border-admin-border bg-admin-surface px-admin-lg py-admin-md shadow-admin-overlay">
            <p className="text-admin-body-sm text-admin-ink-muted">{t("save.notice")}</p>
            {showInvalid && errorCount > 0 && (
              <p role="alert" className="text-admin-body-sm text-admin-danger">
                {t("save.invalid", { count: errorCount })}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-admin-sm">
              <p role="status" className={draft.isDirty ? "text-admin-body-md font-semibold text-admin-warning" : "text-admin-body-md text-admin-ink-muted"}>
                {draft.isDirty ? `${t("save.dirty")} · ${t("save.dirtyCount", { count: draft.changeCount })}` : t("save.clean")}
              </p>
              <div className="flex flex-wrap gap-admin-sm">
                <button
                  type="button"
                  onClick={() => {
                    draft.reset();
                    setShowInvalid(false);
                  }}
                  disabled={!draft.isDirty || isPending}
                  className={adminButtonVariants({ variant: "secondary" })}
                >
                  {t("save.discard")}
                </button>
                <button
                  type="button"
                  onClick={handleReview}
                  disabled={!draft.isDirty || isPending}
                  className={adminButtonVariants({ variant: "primary" })}
                >
                  {t("review.open")}
                </button>
              </div>
            </div>
          </div>

          <FeeRateHistory entries={query.data.history} />
        </>
      )}

      <AdminConfirmDialog
        isOpen={isReviewing}
        onClose={() => setIsReviewing(false)}
        title={t("review.title", { count: draft.changeCount })}
        consequences={[...summary, t("review.approved")]}
        confirmLabel={t("review.confirm")}
        pendingLabel={t("review.pending")}
        tone="primary"
        onConfirm={handleSave}
        describeError={describeSaveError}
      />

      <AdminConfirmDialog
        isOpen={guard.pendingHref !== null}
        onClose={guard.stay}
        title={t("leave.title")}
        consequences={[t("leave.body")]}
        confirmLabel={t("leave.confirm")}
        pendingLabel={t("leave.pending")}
        tone="danger"
        onConfirm={async () => guard.confirmLeave()}
      />
    </AdminPage>
  );
}
