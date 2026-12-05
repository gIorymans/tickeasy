"use client";

import { ListChecks, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/cn";
import {
  ADMIN_CONTROL_MIN_HEIGHT_CLASS,
  ADMIN_ICON_CONTROL_CLASS,
  adminButtonVariants,
} from "./admin-button-variants";
import { AdminConfirmDialog, type ConfirmReasonOption } from "./admin-confirm-dialog";
import { AdminNotice } from "./admin-notice";
import { ADMIN_OVERLAY_ROOT_CLASS } from "./admin-overlay";
import { isApiError } from "@/lib/api/api-error";
import { useAdminErrorMessage } from "./use-admin-error-message";

export interface DecisionCriterion {
  id: string;
  /** Wording taken from the business document, e.g. rule 3.2 for organizer applications. */
  label: string;
}

export interface SupplementGroup {
  id: string;
  label: string;
  fields: { id: string; label: string }[];
}

export interface AdminDecisionPanelProps {
  /** Current status as a status tag. */
  status: ReactNode;
  /** Admin handling the record; null while nobody has claimed it. */
  assignee: { name: string; isMe: boolean } | null;
  criteria: DecisionCriterion[];
  /** Fields the admin may ask to correct; unused when the record has no supplement step. */
  supplementGroups?: SupplementGroup[];
  rejection: {
    /** "Từ chối hồ sơ Công ty TNHH Sân Khấu Việt?" */
    title: string;
    consequences: ReactNode[];
    reasons: ConfirmReasonOption[];
  };
  onClaim: () => Promise<void>;
  onApprove: () => Promise<void>;
  /**
   * Sends a supplement request. Omitted for records whose business flow has no supplement step
   * (event reviews: the admin rejects with a note and the organizer edits and resubmits), which
   * hides "Yêu cầu bổ sung".
   */
  onRequestInfo?: (input: { fieldIds: string[]; note: string }) => Promise<void>;
  onReject: (input: { reasonId: string; note: string }) => Promise<void>;
  onRelease: () => Promise<void>;
}

type RunningAction = "claim" | "approve" | "requestInfo" | "release";

/** State shared by the panel and its phone sheet, so closing the sheet keeps the ticks. */
function useDecisionState(props: AdminDecisionPanelProps) {
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [isSupplementOpen, setIsSupplementOpen] = useState(false);
  const [supplementFields, setSupplementFields] = useState<Set<string>>(new Set());
  const [supplementNote, setSupplementNote] = useState("");
  const [showSupplementErrors, setShowSupplementErrors] = useState(false);
  const [isRejectOpen, setIsRejectOpen] = useState(false);
  const [running, setRunning] = useState<RunningAction | null>(null);
  const [failed, setFailed] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const describeError = useAdminErrorMessage();
  // Ignores a second press before React re-renders the locked buttons.
  const isRunning = useRef(false);

  // Next may keep this page hidden and show it again with its state; never come back locked.
  useEffect(
    () => () => {
      isRunning.current = false;
    },
    [],
  );

  const run = async (action: RunningAction, task: () => Promise<void>) => {
    if (isRunning.current) return;
    isRunning.current = true;
    setRunning(action);
    setFailed(false);
    try {
      await task();
    } catch (error) {
      setFailed(true);
      // An ApiError carries the backend's English text; any other error was already worded by the page.
      if (isApiError(error)) {
        setErrorMessage(describeError(error));
      } else if (error instanceof Error && error.message) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage(null);
      }
    } finally {
      isRunning.current = false;
      setRunning(null);
    }
  };

  const allChecked = props.criteria.every((criterion) => checked.has(criterion.id));
  return {
    checked,
    toggleCriterion: (id: string) =>
      setChecked((current) => {
        const next = new Set(current);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      }),
    allChecked,
    remaining: props.criteria.length - checked.size,
    isSupplementOpen,
    setIsSupplementOpen,
    supplementFields,
    toggleSupplementField: (id: string) =>
      setSupplementFields((current) => {
        const next = new Set(current);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      }),
    supplementNote,
    setSupplementNote,
    showSupplementErrors,
    setShowSupplementErrors,
    isRejectOpen,
    setIsRejectOpen,
    running,
    failed,
    errorMessage,
    run,
  };
}

type DecisionState = ReturnType<typeof useDecisionState>;

/**
 * `decision-panel` of a review page (ADMIN_DESIGN.md Components): status and handler, then either
 * "Nhận xử lý" alone (nobody has claimed the record) or the criteria checklist and the actions in
 * fixed order: Duyệt, Yêu cầu bổ sung, Từ chối, Trả về hàng đợi. "Duyệt" stays disabled, with the
 * reason written next to it, until every criterion is ticked.
 * Layout: 360px column sticky from 1280px (the page puts it in `AdminReviewLayout`), below the
 * content from 768px, and a sticky bottom bar opening the full panel on phones.
 */
export function AdminDecisionPanel(props: AdminDecisionPanelProps) {
  const t = useTranslations("AdminUi.decision");
  const state = useDecisionState(props);
  const isPhone = useMediaQuery("(max-width: 767px)");
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  const rejectDialog = (
    <AdminConfirmDialog
      isOpen={state.isRejectOpen}
      onClose={() => state.setIsRejectOpen(false)}
      title={props.rejection.title}
      consequences={props.rejection.consequences}
      reasonOptions={props.rejection.reasons}
      note={{ label: t("rejectNote"), required: true }}
      confirmLabel={t("reject")}
      pendingLabel={t("rejecting")}
      tone="danger"
      onConfirm={({ reasonId, note }) => props.onReject({ reasonId: reasonId ?? "", note })}
    />
  );

  if (isPhone) {
    const isMine = props.assignee?.isMe === true;
    return (
      <>
        {/* Keeps the end of the page clear of the fixed bar. */}
        <div aria-hidden className="h-admin-3xl" />
        <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-admin-sm border-t border-admin-border bg-admin-surface px-admin-lg pt-admin-sm pb-[max(var(--spacing-admin-sm),env(safe-area-inset-bottom))] shadow-admin-sticky-bar">
          <div className="min-w-0 flex-1">{props.status}</div>
          {props.assignee === null ? (
            <button
              type="button"
              disabled={state.running !== null}
              onClick={() => void state.run("claim", props.onClaim)}
              className={adminButtonVariants({ variant: "primary" })}
            >
              {state.running === "claim" ? t("claiming") : t("claim")}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsSheetOpen(true)}
              className={adminButtonVariants({ variant: isMine ? "primary" : "secondary" })}
            >
              <ListChecks aria-hidden size={16} strokeWidth={1.75} />
              {isMine
                ? t("openDecision", { done: state.checked.size, total: props.criteria.length })
                : t("openDetails")}
            </button>
          )}
        </div>
        <ModalOverlay
          isOpen={isSheetOpen}
          onOpenChange={setIsSheetOpen}
          isDismissable
          className={cn(
            ADMIN_OVERLAY_ROOT_CLASS,
            "fixed inset-0 z-40 bg-admin-ink/40 data-[entering]:animate-admin-fade-in data-[exiting]:animate-admin-fade-out",
          )}
        >
          <Modal className="fixed inset-x-0 bottom-0 flex max-h-[90dvh] flex-col rounded-t-admin-md bg-admin-surface shadow-admin-overlay outline-none">
            <Dialog className="flex min-h-0 flex-1 flex-col outline-none">
              <div className="flex items-center justify-between gap-admin-md border-b border-admin-border py-admin-xs pr-admin-xs pl-admin-lg">
                <Heading slot="title" className="text-admin-title-sm text-admin-ink">
                  {t("title")}
                </Heading>
                <button
                  type="button"
                  onClick={() => setIsSheetOpen(false)}
                  aria-label={t("closeSheet")}
                  className={cn("inline-flex items-center justify-center rounded-admin-sm text-admin-ink", ADMIN_ICON_CONTROL_CLASS)}
                >
                  <X aria-hidden size={20} strokeWidth={1.75} />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-admin-lg pb-[max(var(--spacing-admin-lg),env(safe-area-inset-bottom))]">
                <DecisionBody props={props} state={state} />
              </div>
            </Dialog>
          </Modal>
        </ModalOverlay>
        {rejectDialog}
      </>
    );
  }

  return (
    <aside
      aria-label={t("title")}
      className="flex flex-col gap-admin-lg rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg xl:sticky xl:top-[calc(var(--spacing-admin-app-bar)+var(--spacing-admin-xl))] xl:max-h-[calc(100dvh-var(--spacing-admin-app-bar)-var(--spacing-admin-2xl))] xl:overflow-y-auto"
    >
      <h2 className="text-admin-title-sm text-admin-ink">{t("title")}</h2>
      <DecisionBody props={props} state={state} />
      {rejectDialog}
    </aside>
  );
}

function DecisionBody({ props, state }: { props: AdminDecisionPanelProps; state: DecisionState }) {
  const t = useTranslations("AdminUi.decision");
  const approveHintId = useId();
  const isBusy = state.running !== null;
  const { assignee } = props;

  return (
    <div className="flex flex-col gap-admin-lg">
      <dl className="grid grid-cols-[auto_1fr] items-center gap-x-admin-md gap-y-admin-sm text-admin-body-md">
        <dt className="text-admin-ink-muted">{t("status")}</dt>
        <dd>{props.status}</dd>
        <dt className="text-admin-ink-muted">{t("assignee")}</dt>
        <dd className="min-w-0 break-words text-admin-ink">
          {assignee === null ? (
            <span className="text-admin-ink-subtle">{t("unassigned")}</span>
          ) : assignee.isMe ? (
            <span className="rounded-admin-sm bg-admin-marker px-admin-xs text-admin-on-marker">{t("mine")}</span>
          ) : (
            assignee.name
          )}
        </dd>
      </dl>

      {state.failed && <AdminNotice tone="danger" message={state.errorMessage ?? t("failed")} />}

      {assignee === null && (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => void state.run("claim", props.onClaim)}
          className={adminButtonVariants({ variant: "primary" })}
        >
          {state.running === "claim" ? t("claiming") : t("claim")}
        </button>
      )}

      {assignee !== null && !assignee.isMe && (
        <p className="text-admin-body-md text-admin-ink-muted">{t("handledByOther", { name: assignee.name })}</p>
      )}

      {assignee?.isMe && (
        <>
          <fieldset className="flex flex-col">
            <legend className="mb-admin-xs text-admin-label-md text-admin-ink">{t("criteria")}</legend>
            {props.criteria.map((criterion) => (
              <label
                key={criterion.id}
                className={cn(
                  "flex cursor-pointer items-start gap-admin-sm border-b border-admin-border py-admin-md text-admin-body-md text-admin-ink last:border-b-0",
                  ADMIN_CONTROL_MIN_HEIGHT_CLASS,
                )}
              >
                <input
                  type="checkbox"
                  checked={state.checked.has(criterion.id)}
                  onChange={() => state.toggleCriterion(criterion.id)}
                  disabled={isBusy}
                  className="mt-admin-xs size-admin-lg shrink-0 accent-admin-ink"
                />
                {criterion.label}
              </label>
            ))}
          </fieldset>

          <div className="flex flex-col gap-admin-sm">
            <button
              type="button"
              disabled={!state.allChecked || isBusy}
              aria-describedby={state.allChecked ? undefined : approveHintId}
              onClick={() => void state.run("approve", props.onApprove)}
              className={adminButtonVariants({ variant: "primary" })}
            >
              {state.running === "approve" ? t("approving") : t("approve")}
            </button>
            {!state.allChecked && (
              <p id={approveHintId} className="text-admin-body-sm text-admin-ink-subtle">
                {t("approveDisabled", { remaining: state.remaining, total: props.criteria.length })}
              </p>
            )}
            {props.onRequestInfo && (
              <>
                <button
                  type="button"
                  disabled={isBusy}
                  aria-expanded={state.isSupplementOpen}
                  onClick={() => state.setIsSupplementOpen(!state.isSupplementOpen)}
                  className={adminButtonVariants({ variant: "secondary" })}
                >
                  {t("requestInfo")}
                </button>
                {state.isSupplementOpen && <SupplementForm props={props} state={state} />}
              </>
            )}
            <button
              type="button"
              disabled={isBusy}
              onClick={() => state.setIsRejectOpen(true)}
              className={adminButtonVariants({ variant: "danger-outline" })}
            >
              {t("reject")}
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void state.run("release", props.onRelease)}
              className={adminButtonVariants({ variant: "ghost" })}
            >
              {state.running === "release" ? t("releasing") : t("release")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** Fields to correct, grouped as in the application, and the required note (business rule 3.4). */
function SupplementForm({ props, state }: { props: AdminDecisionPanelProps; state: DecisionState }) {
  const t = useTranslations("AdminUi.decision");
  const noteId = useId();
  const errorId = useId();
  const fieldsErrorId = useId();
  const isBusy = state.running !== null;
  const noFields = state.supplementFields.size === 0;
  const noNote = state.supplementNote.trim() === "";

  const submit = () => {
    if (noFields || noNote) {
      state.setShowSupplementErrors(true);
      return;
    }
    const { onRequestInfo } = props;
    if (!onRequestInfo) return;
    const fieldIds = [...state.supplementFields];
    const note = state.supplementNote.trim();
    void state.run("requestInfo", () => onRequestInfo({ fieldIds, note }));
  };

  return (
    <div className="flex flex-col gap-admin-md rounded-admin-sm border border-admin-border-strong p-admin-md">
      <div className="flex flex-col gap-admin-xs">
        <p className="text-admin-label-md text-admin-ink">{t("supplementTitle")}</p>
        <p className="text-admin-body-sm text-admin-ink-muted">{t("supplementDeadline")}</p>
      </div>
      {(props.supplementGroups ?? []).map((group) => (
        <fieldset key={group.id} className="flex flex-col">
          <legend className="text-admin-label-sm text-admin-ink-subtle">{group.label}</legend>
          {group.fields.map((field) => (
            <label
              key={field.id}
              className={cn(
                "flex cursor-pointer items-start gap-admin-sm py-admin-xs text-admin-body-md text-admin-ink",
                ADMIN_CONTROL_MIN_HEIGHT_CLASS,
              )}
            >
              <input
                type="checkbox"
                checked={state.supplementFields.has(field.id)}
                onChange={() => state.toggleSupplementField(field.id)}
                disabled={isBusy}
                aria-describedby={state.showSupplementErrors && noFields ? fieldsErrorId : undefined}
                className="mt-admin-xs size-admin-lg shrink-0 accent-admin-ink"
              />
              {field.label}
            </label>
          ))}
        </fieldset>
      ))}
      {state.showSupplementErrors && noFields && (
        <p id={fieldsErrorId} className="text-admin-body-sm text-admin-danger">
          {t("supplementFieldsRequired")}
        </p>
      )}
      <div className="flex flex-col gap-admin-xs">
        <label htmlFor={noteId} className="text-admin-label-md text-admin-ink-muted">
          {t("supplementNote")}
        </label>
        <textarea
          id={noteId}
          rows={3}
          value={state.supplementNote}
          disabled={isBusy}
          onChange={(event) => state.setSupplementNote(event.target.value)}
          aria-invalid={state.showSupplementErrors && noNote ? true : undefined}
          aria-describedby={state.showSupplementErrors && noNote ? errorId : undefined}
          className={cn(
            "w-full rounded-admin-sm border bg-admin-surface p-admin-md text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info max-md:text-[16px]",
            state.showSupplementErrors && noNote ? "border-admin-danger" : "border-admin-border-strong",
          )}
        />
        {state.showSupplementErrors && noNote && (
          <p id={errorId} className="text-admin-body-sm text-admin-danger">
            {t("supplementNoteRequired")}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-admin-sm">
        <button type="button" disabled={isBusy} onClick={submit} className={adminButtonVariants({ variant: "secondary" })}>
          {state.running === "requestInfo" ? t("requestingInfo") : t("sendRequest")}
        </button>
        <button
          type="button"
          disabled={isBusy}
          onClick={() => state.setIsSupplementOpen(false)}
          className={adminButtonVariants({ variant: "ghost" })}
        >
          {t("cancelRequest")}
        </button>
      </div>
    </div>
  );
}

/**
 * Review workspace layout: content on the left and the 360px decision panel on the right from
 * 1280px; the panel goes under the content below that.
 */
export function AdminReviewLayout({ content, panel }: { content: ReactNode; panel: ReactNode }) {
  return (
    <div className="grid grid-cols-1 items-start gap-admin-xl xl:grid-cols-[minmax(0,1fr)_var(--spacing-admin-decision-panel)]">
      <div className="flex min-w-0 flex-col gap-admin-xl">{content}</div>
      {panel}
    </div>
  );
}
