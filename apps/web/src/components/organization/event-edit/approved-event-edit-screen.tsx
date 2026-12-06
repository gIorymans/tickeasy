"use client";

import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { useQuery } from "@tanstack/react-query";
import { FormProvider } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { orgEventEditorPath } from "@/config/org-routes";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { useApprovedEventEdit } from "@/hooks/use-approved-event-edit";
import { loadApprovedEventEdit } from "@/services/org-event-edit-service";
import type { EventEditSection, OrgEventEditData } from "@/types/org-event-edit";
import { useProfileEvent } from "../event-profile/event-profile-context";
import { SkeletonBlock } from "../ui/skeleton-block";
import { EditInformation } from "./edit-information";
import { EditSessions } from "./edit-sessions";
import { EditTicketing } from "./edit-ticketing";
import { ChangeReviewDialog } from "./change-review-dialog";
import { useEditCopy } from "./edit-copy";
import { EventReadOnlyView } from "./event-read-only-view";
import { EventOperationsPanel } from "../event-operations/event-operations-panel";

/** Approved-event tabs are section forms rather than creation steps. */
export function ApprovedEventEditScreen({ section }: { section: EventEditSection }) {
  return <div><ApprovedEventEditor section={section} />{section === "sessions" && <EventOperationsPanel />}</div>;
}

function ApprovedEventEditor({ section }: { section: EventEditSection }) {
  const event = useProfileEvent(); const t = useEditCopy();
  // The catalog fixes ticket classes and prices at the first approval, so that tab is only shown.
  const editable = ["APPROVED", "ON_SALE", "SALE_PAUSED"].includes(event.state) && section !== "ticketClasses";
  const fixedTickets = section === "ticketClasses" && ["APPROVED", "ON_SALE", "SALE_PAUSED"].includes(event.state);
  const query = useQuery({ queryKey: ["org", "approved-editor", event.id], queryFn: () => loadApprovedEventEdit(event.id), enabled: editable, retry: false });
  if (!editable) return <div className="grid min-w-0 gap-xl lg:grid-cols-12"><div className="min-w-0 max-w-reading-max lg:col-span-8"><header className="mb-xl flex flex-col items-start gap-sm"><h2 className="text-headline-md">{t[section]}</h2><p className="text-body-sm text-ink-subtle">{fixedTickets ? t.ticketsFixed : t.readOnly}</p>{["DRAFT", "REJECTED"].includes(event.state) && <ButtonLink href={orgEventEditorPath(event.id)} variant="secondary" size="compact">{t.creator}</ButtonLink>}</header><EventReadOnlyView eventId={event.id} section={section} /></div></div>;
  if (query.isPending) return <div role="status" className="flex max-w-reading-max flex-col gap-lg"><p className="text-body-sm">{t.loading}</p><SkeletonBlock className="h-4xl" /><SkeletonBlock className="h-4xl" /></div>;
  if (!query.data) return <div role="alert" className="flex flex-col items-start gap-lg"><p>{t.loadError}</p><Button variant="secondary" size="compact" disabled={query.isFetching} onClick={() => void query.refetch()}>{t.retry}</Button></div>;
  return <ApprovedEventSectionForm key={`${event.id}-${section}-${event.sessions.filter((session) => session.status !== "CANCELLED").map((session) => session.id).join(",")}`} section={section} initialData={query.data} />;
}

function ApprovedEventSectionForm({ section, initialData }: { section: EventEditSection; initialData: OrgEventEditData }) {
  const event = useProfileEvent(); const t = useEditCopy(); const edit = useApprovedEventEdit(event.id, section, initialData);
  const { formatCount } = useOrgFormatters();
  const apiMessage = useApiErrorMessage();
  const pendingReview = edit.baseline.pendingChange !== null || event.changeRequest?.status === "PENDING";
  const blocked = edit.issues.length > 0 || edit.mutation.isPending;
  const issueLabels = { required: t.required, session: t.sessionError, sold: t.soldError, capacity: t.capacityError, ticket: t.ticketError };
  const issueKeys = [...new Set(edit.issues.map((issue) => issue.key))];
  return <div className="grid min-w-0 gap-xl lg:grid-cols-12"><div className="min-w-0 max-w-reading-max lg:col-span-8"><header className="mb-xl flex flex-col gap-sm"><h2 className="text-headline-md">{t[section]}</h2><p className="text-body-sm text-ink-subtle">{t.intro}</p></header>
    <FormProvider {...edit.form}><form noValidate onSubmit={(event) => { event.preventDefault(); if (!blocked && edit.hasImmediate) edit.save(); }} className="flex min-w-0 flex-col gap-xl bg-surface p-lg sm:p-xl"><fieldset disabled={edit.mutation.isPending} className="contents">{section === "info" ? <EditInformation values={edit.values} /> : section === "sessions" ? <EditSessions values={edit.values} /> : <EditTicketing values={edit.values} data={edit.baseline} issues={edit.issues} />}
      {issueKeys.length > 0 && <section aria-labelledby="edit-issues-title" className="flex flex-col gap-sm border-t border-border pt-lg"><h3 id="edit-issues-title" className="text-label-md">{t.issueTitle}</h3><ul id="edit-issues" className="list-disc space-y-sm pl-xl text-body-sm text-danger">{issueKeys.map((key) => <li key={key}>{issueLabels[key]}</li>)}</ul></section>}
      {edit.affected > 0 && <div className="flex flex-col gap-sm bg-warning-surface p-lg text-body-sm"><p>{t.affectedPrefix} <strong>{formatCount(edit.affected)} {t.tickets}</strong>.</p><p>{t.notifyHint}</p></div>}
      <div className="flex flex-col gap-lg border-t border-border pt-xl">{edit.mutation.isError && !edit.reviewOpen && <p role="alert" className="text-body-sm text-danger">{apiMessage(edit.mutation.error) ?? t.saveError}</p>}{edit.saved && <p role="status" className="text-body-sm text-success">{edit.saved === "immediate" ? t.saved : t.submitted}</p>}<div className="flex flex-wrap items-center justify-end gap-md">{pendingReview && <p className="mr-auto text-body-sm text-info">{t.pending}</p>}<Button type="submit" variant={edit.changes.length && !pendingReview ? "secondary" : "primary"} size="compact" disabled={blocked || !edit.hasImmediate} aria-describedby={edit.issues.length ? "edit-issues" : undefined}>{edit.mutation.isPending && edit.mutation.variables === null ? t.saving : edit.changes.length ? t.saveNow : t.save}</Button>{edit.changes.length > 0 && !pendingReview && <Button size="compact" disabled={blocked} onClick={() => { edit.mutation.reset(); edit.setReviewOpen(true); }} aria-describedby={edit.issues.length ? "edit-issues" : undefined}>{t.review}</Button>}</div></div>
    </fieldset></form></FormProvider></div><aside className="min-w-0 lg:col-span-4"><div className="flex flex-col gap-lg border-t border-border pt-lg text-body-sm"><h2 className="text-label-lg">{t.flag}</h2><p>{t.publicHint}</p></div></aside>
    <ChangeReviewDialog isOpen={edit.reviewOpen} onOpenChange={edit.setReviewOpen} changes={edit.changes} values={edit.values} reason={edit.reason} onReasonChange={edit.setReason} reasonTouched={edit.reasonTouched} onReasonBlur={() => edit.setReasonTouched(true)} pending={edit.mutation.isPending} error={edit.mutation.error} affected={edit.affected} hasImmediate={edit.hasImmediate} onSubmit={edit.submit} />
  </div>;
}
