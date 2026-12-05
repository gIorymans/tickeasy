"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { cn } from "@/lib/cn";
import { adminButtonVariants } from "./admin-button-variants";
import { AdminNotice } from "./admin-notice";
import { ADMIN_OVERLAY_ROOT_CLASS } from "./admin-overlay";
import { useAdminErrorMessage } from "./use-admin-error-message";

export interface ConfirmReasonOption {
  id: string;
  label: string;
}

export interface AdminConfirmInput {
  /** Chosen catalog reason, when the dialog offers one. */
  reasonId: string | null;
  note: string;
}

interface AdminConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** Action and object: "Từ chối hồ sơ Công ty TNHH Sân Khấu Việt?". */
  title: string;
  /** Concrete consequences with real figures, one sentence each. */
  consequences: ReactNode[];
  /** Reason catalog to choose from (e.g. rejection reasons); one must be chosen. */
  reasonOptions?: ConfirmReasonOption[];
  /** Legend of the options when they are not a reason, e.g. "Người đại diện mới". */
  reasonLabel?: string;
  /** Error shown when no option is chosen; defaults to the reason catalog message. */
  reasonRequiredMessage?: string;
  /** Free-text note; `required` when the business rule asks for a reason. */
  note?: { label: string; required: boolean };
  confirmLabel: string;
  /** Progressive verb shown while the action runs: "Đang từ chối...". */
  pendingLabel: string;
  /** `danger` for blocking actions, `primary` for recording money. */
  tone: "danger" | "primary";
  /** Runs the action; a rejection keeps the dialog open with an error. */
  onConfirm: (input: AdminConfirmInput) => Promise<void>;
  /** Message for a refused action, by its error; without it the shared admin message is used. */
  describeError?: (error: unknown) => string;
}

/**
 * `dialog` (520px) for every blocking or money-recording action: title naming the action and the
 * object, consequences in figures, the required reason, "Hủy" on the left with the initial focus
 * and the confirmation on the right. Once a reason is typed, a press outside or `Esc` no longer
 * closes it; while the action runs both buttons lock so it cannot be sent twice.
 */
export function AdminConfirmDialog(props: AdminConfirmDialogProps) {
  // Mounted only while open, so every opening starts with an empty form.
  return props.isOpen ? <ConfirmModal {...props} /> : null;
}

function ConfirmModal({
  onClose,
  title,
  consequences,
  reasonOptions,
  reasonLabel,
  reasonRequiredMessage,
  note,
  confirmLabel,
  pendingLabel,
  tone,
  onConfirm,
  describeError,
}: AdminConfirmDialogProps) {
  const t = useTranslations("AdminUi.confirm");
  const describeAdminError = useAdminErrorMessage();
  const noteId = useId();
  const noteErrorId = useId();
  const reasonErrorId = useId();
  const [reasonId, setReasonId] = useState<string | null>(null);
  const [noteText, setNoteText] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const [phase, setPhase] = useState<"idle" | "pending" | "failed">("idle");
  const [failure, setFailure] = useState<string | null>(null);
  // A ref, not state, so a second press in the same tick is ignored too.
  const isRunning = useRef(false);
  const noteRef = useRef<HTMLTextAreaElement>(null);

  // Next may keep this page hidden and show it again with its state; never come back locked.
  useEffect(
    () => () => {
      isRunning.current = false;
    },
    [],
  );

  const hasInput = noteText.trim() !== "" || reasonId !== null;
  const isPending = phase === "pending";
  const reasonMissing = Boolean(reasonOptions?.length) && reasonId === null;
  const noteMissing = Boolean(note?.required) && noteText.trim() === "";

  const confirm = async () => {
    if (isRunning.current) return;
    if (reasonMissing || noteMissing) {
      setShowErrors(true);
      if (noteMissing && !reasonMissing) noteRef.current?.focus();
      return;
    }
    isRunning.current = true;
    setPhase("pending");
    try {
      await onConfirm({ reasonId, note: noteText.trim() });
      isRunning.current = false;
      onClose();
    } catch (error) {
      isRunning.current = false;
      setFailure((describeError ?? describeAdminError)(error));
      setPhase("failed");
    }
  };

  return (
    <ModalOverlay
      isOpen
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      isDismissable={!hasInput && !isPending}
      isKeyboardDismissDisabled={hasInput || isPending}
      className={cn(
        ADMIN_OVERLAY_ROOT_CLASS,
        "fixed inset-0 z-50 flex items-center justify-center bg-admin-ink/40 p-admin-lg data-[entering]:animate-admin-fade-in",
      )}
    >
      <Modal
        className="flex max-h-full w-full flex-col overflow-y-auto rounded-admin-md bg-admin-surface p-admin-xl shadow-admin-overlay outline-none md:w-[520px]"
      >
        <Dialog role="alertdialog" className="flex flex-col gap-admin-lg outline-none">
          <Heading slot="title" className="text-admin-title-sm break-words text-admin-ink">
            {title}
          </Heading>
          <ul className="flex list-disc flex-col gap-admin-xs pl-admin-lg text-admin-body-md text-admin-ink">
            {consequences.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>

          {reasonOptions && reasonOptions.length > 0 && (
            <fieldset
              aria-describedby={showErrors && reasonMissing ? reasonErrorId : undefined}
              className="flex flex-col gap-admin-xs"
            >
              <legend className="mb-admin-xs text-admin-label-md text-admin-ink-muted">{reasonLabel ?? t("reasonLabel")}</legend>
              {reasonOptions.map((option) => (
                <label
                  key={option.id}
                  className="flex min-h-admin-control cursor-pointer items-start gap-admin-sm py-admin-xs text-admin-body-md text-admin-ink max-md:min-h-admin-tap-min"
                >
                  <input
                    type="radio"
                    name="confirm-reason"
                    value={option.id}
                    checked={reasonId === option.id}
                    disabled={isPending}
                    onChange={() => setReasonId(option.id)}
                    className="mt-admin-xs size-admin-lg shrink-0 accent-admin-ink"
                  />
                  {option.label}
                </label>
              ))}
              {showErrors && reasonMissing && (
                <p id={reasonErrorId} className="text-admin-body-sm text-admin-danger">
                  {reasonRequiredMessage ?? t("reasonRequired")}
                </p>
              )}
            </fieldset>
          )}

          {note && (
            <div className="flex flex-col gap-admin-xs">
              <label htmlFor={noteId} className="text-admin-label-md text-admin-ink-muted">
                {note.label}
                {!note.required && <span className="text-admin-ink-subtle"> {t("optional")}</span>}
              </label>
              <textarea
                id={noteId}
                ref={noteRef}
                rows={3}
                value={noteText}
                disabled={isPending}
                onChange={(event) => setNoteText(event.target.value)}
                aria-invalid={showErrors && noteMissing ? true : undefined}
                aria-describedby={showErrors && noteMissing ? noteErrorId : undefined}
                className={cn(
                  "w-full rounded-admin-sm border bg-admin-surface p-admin-md text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info max-md:text-[16px]",
                  showErrors && noteMissing ? "border-admin-danger" : "border-admin-border-strong",
                )}
              />
              {showErrors && noteMissing && (
                <p id={noteErrorId} className="text-admin-body-sm text-admin-danger">
                  {t("noteRequired")}
                </p>
              )}
            </div>
          )}

          {phase === "failed" && failure && <AdminNotice tone="danger" message={failure} />}

          <div className="flex flex-wrap justify-between gap-admin-sm pt-admin-sm">
            {/* Initial focus on "Hủy", the safe choice (ADMIN_DESIGN.md Components, dialog). */}
            <button
              type="button"
              autoFocus
              onClick={onClose}
              disabled={isPending}
              className={adminButtonVariants({ variant: "secondary" })}
            >
              {t("cancel")}
            </button>
            <button
              type="button"
              onClick={() => void confirm()}
              disabled={isPending}
              className={adminButtonVariants({ variant: tone })}
            >
              {isPending ? pendingLabel : confirmLabel}
            </button>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
