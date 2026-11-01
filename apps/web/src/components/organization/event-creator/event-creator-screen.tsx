"use client";

import { useLocale } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/i18n/navigation";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Controller, FormProvider } from "react-hook-form";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { ORG_ROUTES, orgEventEditorPath, orgEventPath } from "@/config/org-routes";
import { IS_ORG_EVENTS_MOCKED } from "@/services/org-event-service";
import { loadEventEditor } from "@/services/event-review-service";
import { useEventReview } from "@/hooks/use-event-review";
import { useEventDraft } from "@/hooks/use-event-draft";
import { useEventServerSync } from "@/hooks/use-event-server-sync";
import { useEventPolicyConfig } from "@/hooks/use-event-policy-config";
import type { AppLocale } from "@/i18n/routing";
import type { DraftIssue, EventDraftValues } from "@/lib/organization/event-draft";
import type { OrgEventDto } from "@/types/organization";
import { getSessionIssues } from "@/lib/organization/event-sessions";
import { getTicketingIssues } from "@/lib/organization/event-ticketing";
import { getPolicyIssues } from "@/lib/organization/event-policy";
import { OrgCapabilityGate } from "../org-page";
import { useOrgWorkspace } from "../org-workspace-context";
import { Stepper } from "../ui/stepper";
import { SkeletonBlock } from "../ui/skeleton-block";
import { BannerEditor } from "./banner-editor";
import { BuyerPreview } from "./buyer-preview";
import { useCreatorCopy } from "./creator-copy";
import { CREATOR_INPUT, BilingualTextField, TranslationPlaceholder } from "./creator-fields";
import { FaqEditor } from "./faq-editor";
import { RichTextEditor } from "./rich-text-editor";
import { VenueEditor } from "./venue-editor";
import { RulesEditor } from "./rules-editor";
import { SessionsEditor } from "./sessions-editor";
import { TicketingEditor } from "./ticketing-editor";
import { PolicyEditor } from "./policy-editor";
import { PolicyPreview } from "./policy-preview";
import { ReviewEditor, useReviewIssues } from "./review-editor";
import { useReviewCopy } from "./review-copy";
import { ConfirmDestructiveDialog } from "../ui/confirm-destructive-dialog";
import { AccessDenied } from "../access-denied";
import { isApiError, API_ERROR_CODES } from "@/lib/api/api-error";

/** Entry guard for new drafts and rejected first submissions; approved edits use separate tabs. */
export function EventCreatorScreen({ eventId = "new" }: { eventId?: string }) {
  const { isSuspended } = useOrgWorkspace();
  const search = useSearchParams();
  const t = useCreatorCopy();
  if (isSuspended && eventId === "new" && search.get("step") !== "5") return <OrgCapabilityGate capability="createEvents"><Container className="flex flex-col items-start gap-lg py-2xl"><h1 className="text-headline-lg">{t.title}</h1><p className="bg-warning-surface p-lg text-body-md">{t.suspended}</p><ButtonLink href={ORG_ROUTES.events} variant="tertiary">{t.back}</ButtonLink></Container></OrgCapabilityGate>;
  return <OrgCapabilityGate capability="createEvents">{eventId === "new" ? <EventCreatorForm eventId={eventId} /> : <ExistingEventCreator eventId={eventId} />}</OrgCapabilityGate>;
}

function ExistingEventCreator({ eventId }: { eventId: string }) {
  const t = useReviewCopy();
  const query = useQuery({ queryKey: ["org", "event-editor", eventId], queryFn: () => loadEventEditor(eventId), retry: false });
  if (query.isPending) return <Container className="py-2xl"><p role="status">{t.loading}</p><SkeletonBlock className="mt-lg h-4xl" /></Container>;
  if (isApiError(query.error) && query.error.code === API_ERROR_CODES.orgEventForbidden) return <Container className="py-2xl"><AccessDenied scope="event" /></Container>;
  if (!query.data) return <Container className="flex flex-col items-start gap-lg py-2xl"><p role="alert">{t.loadError}</p><Button onClick={() => void query.refetch()} variant="secondary" size="compact">{t.retry}</Button><ButtonLink href={ORG_ROUTES.events} variant="tertiary">{t.profile}</ButtonLink></Container>;
  if (!["DRAFT", "REJECTED"].includes(query.data.data.event.status)) return <Container className="flex flex-col items-start gap-lg py-2xl"><p>{t.invalidState}</p><ButtonLink href={orgEventPath(eventId)} variant="secondary" size="compact">{t.profile}</ButtonLink></Container>;
  return <EventCreatorForm eventId={eventId} initialValues={query.data.data.values} source={query.data.data.event} />;
}

function EventCreatorForm({ eventId, initialValues, source }: { eventId: string; initialValues?: EventDraftValues; source?: OrgEventDto }) {
  const t = useCreatorCopy();
  const reviewCopy = useReviewCopy();
  const policyConfig = useEventPolicyConfig(eventId);
  const locale = useLocale() as AppLocale;
  const search = useSearchParams();
  const router = useRouter();
  const { membership, isSuspended } = useOrgWorkspace();
  const editorPath = orgEventEditorPath(eventId);
  const draft = useEventDraft(`${membership.organization.id}:${membership.membershipId}:${eventId}`, locale, initialValues);
  const review = useEventReview(eventId, draft.finish, draft.form.getValues);
  const sync = useEventServerSync(eventId, `${membership.organization.id}:${membership.membershipId}`, draft.form, draft.finish, search.get("sync") === "failed");
  const initialField = search.get("field") ?? undefined;
  const [lang, setLang] = useState<"vi" | "en">(initialField?.endsWith(".en") ? "en" : "vi");
  const initialStep = ["1", "2", "3", "4", "5"].includes(search.get("step") ?? "") ? Number(search.get("step")) - 1 : source ? 4 : 0;
  const [stepIndex, setStepIndex] = useState(initialStep);
  const [furthestStep, setFurthestStep] = useState(initialStep);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [focusField, setFocusField] = useState<string | undefined>(initialField);
  const selectStep = (index: number, field?: string) => { if (review.action) return; setFocusField(field); setStepIndex(index); router.replace(`${editorPath}?step=${index + 1}${field ? `&field=${encodeURIComponent(field)}` : ""}`, { scroll: false }); };
  useEffect(() => {
    if (!focusField) return;
    let frame = 0;
    let attempts = 0;
    const focus = () => {
      const target = document.getElementById(focusField.startsWith("session-") ? focusField : `draft-${focusField}`);
      if (!target && attempts++ < 20) { frame = requestAnimationFrame(focus); return; }
      if (target) {
        target.scrollIntoView({ block: "center" });
        const control = target.matches("input,textarea,select,button,[contenteditable]") ? target : target.querySelector<HTMLElement>("button,input,select,textarea");
        if (control instanceof HTMLElement) control.focus();
        else { target.tabIndex = -1; target.focus(); }
      }
    };
    frame = requestAnimationFrame(() => { frame = requestAnimationFrame(focus); });
    return () => cancelAnimationFrame(frame);
  }, [focusField, stepIndex, lang, draft.loadState]);
  const { form, values, reference } = draft;
  const options = reference.data;
  const categories = options?.categories ?? [];
  const cities = options?.cities ?? [];
  const categoryName = categories.find((category) => category.id === values.categoryId)?.name ?? t.labels.category;
  const cityName = values.venue.cityName?.[lang] || cities.find((city) => city.code === values.venue.cityCode)?.name || "";
  const referenceReady = reference.isSuccess && categories.length > 0 && cities.length > 0;
  const issues = draft.issues;
  const sessionsInvalid = values.sessions.length === 0 || values.sessions.some((session) => getSessionIssues(session).length > 0);
  const ticketingInvalid = getTicketingIssues(values.ticketing, values.venue.maxCapacity, values.saleStartAt, values.saleEndAt).length > 0 || values.venue.maxCapacity === null;
  const cap = policyConfig.data?.data.buyerCancellationMaxRefundRateBp ?? null;
  const ticketWindowInvalid = getTicketingIssues(values.ticketing, values.venue.maxCapacity, values.saleStartAt, values.saleEndAt).some((issue) => issue.key === "saleOutside");
  const policyInvalid = getPolicyIssues(values, cap).length > 0 || !policyConfig.isSuccess || ticketWindowInvalid;
  const currentInvalid = stepIndex === 0 ? issues.length > 0 || !referenceReady : stepIndex === 1 ? sessionsInvalid : stepIndex === 2 ? ticketingInvalid : policyInvalid;
  const focusIssue = (issue: DraftIssue) => {
    if (issue.field.endsWith(".vi") || issue.field.endsWith(".en")) setLang(issue.field.endsWith(".en") ? "en" : "vi");
    requestAnimationFrame(() => {
      const target = document.getElementById(`draft-${issue.field}`);
      target?.scrollIntoView({ block: "center" });
      if (target?.matches("input,textarea,select,[contenteditable]")) target.focus();
      else target?.querySelector<HTMLElement>("button,input")?.focus();
    });
  };
  const issueLabel = (issue: DraftIssue) => {
    if (issue.key !== "required") return t[issue.key];
    const [key, language] = issue.label.split(".") as [keyof typeof t.labels, "vi" | "en" | undefined];
    if (key === "faq") {
      const [, index, kind] = issue.field.split(".");
      return `${t.required} ${kind === "question" ? t.question.toLocaleLowerCase(locale) : t.answer.toLocaleLowerCase(locale)} ${Number(index) + 1} · ${t[language ?? "vi"]}`;
    }
    if (key === "rules" && issue.field.startsWith("rules.")) return `${t.required} ${t.ruleNumber.toLocaleLowerCase(locale)} ${Number(issue.field.split(".")[1]) + 1} · ${t[language ?? "vi"]}`;
    return `${t.required} ${t.labels[key].toLocaleLowerCase(locale)}${language ? ` · ${t[language]}` : ""}`;
  };
  const reviewIssues = useReviewIssues(values, cap, issues.map((issue) => ({ field: issue.field, label: issueLabel(issue) })));
  const editReview = (index: number, field?: string) => {
    if (review.action) return;
    if (field?.endsWith(".vi") || field?.endsWith(".en")) setLang(field.endsWith(".en") ? "en" : "vi");
    selectStep(index, field); setFurthestStep(4);
    if (!field) window.scrollTo({ top: 0 });
  };
  const preview = <BuyerPreview values={values} lang={lang} categoryName={categoryName} cityName={cityName} policyPreview={stepIndex >= 3 ? <PolicyPreview values={values} cap={cap} /> : undefined} />;
  const saveTime = draft.savedAt ? new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" }).format(new Date(draft.savedAt)) : "";
  const next = async () => {
    if (stepIndex === 4) {
      if (!reviewIssues.length && referenceReady && policyConfig.isSuccess && cap !== null && !isSuspended && !review.action && IS_ORG_EVENTS_MOCKED) await review.submit(cap);
      return;
    }
    if (currentInvalid || stepIndex > 3) return;
    if (await draft.save() && await sync.run(stepIndex) && await draft.save()) { selectStep(stepIndex + 1); setFurthestStep((previous) => Math.max(previous, stepIndex + 1)); window.scrollTo({ top: 0 }); }
  };

  return <Container className="flex flex-col gap-2xl py-2xl">
    <header className="flex flex-col gap-md">
      <ButtonLink href={ORG_ROUTES.events} variant="tertiary" size="compact" className="-ml-sm self-start" onClick={() => void draft.save()}>{t.back}</ButtonLink>
      <div className="flex flex-wrap items-center justify-between gap-lg"><h1 className="text-headline-lg">{t.title}</h1><Button variant="secondary" size="compact" className="lg:hidden" onClick={() => setPreviewOpen(true)} disabled={draft.loadState !== "ready"}>{t.previewOpen}</Button></div>
      <p className="max-w-reading-max text-body-sm text-ink-subtle">{t.intro}</p>
    </header>
    {source?.status === "REJECTED" && source.rejection_note && <section className="flex flex-col gap-sm bg-danger-surface p-lg"><h2 className="text-label-lg">{reviewCopy.rejected}</h2><p className="text-label-md">{reviewCopy.adminNote}</p><p className="whitespace-pre-wrap break-words text-body-sm">{source.rejection_note}</p></section>}
    {draft.loadState === "loading" && <div role="status" className="flex max-w-reading-max flex-col gap-xl"><p className="text-body-sm">{t.loading}</p><SkeletonBlock className="h-tap-min" /><SkeletonBlock className="h-[192px]" /></div>}
    {draft.loadState === "error" && <div role="alert" className="flex flex-col items-start gap-lg bg-danger-surface p-xl"><p>{t.loadError}</p><Button variant="secondary" size="compact" onClick={draft.retryLoad}>{t.retry}</Button></div>}
    {draft.loadState === "ready" && <>
      <Stepper labels={t.steps} currentIndex={stepIndex} isDone={(index) => index < furthestStep && (index === 0 ? issues.length === 0 : index === 1 ? !sessionsInvalid : index === 2 ? !ticketingInvalid : !policyInvalid)} onSelect={selectStep} className="bg-surface p-lg" />
      <div className="grid min-w-0 gap-xl lg:grid-cols-12">
        <div className="min-w-0 max-w-reading-max lg:col-span-8">
          <FormProvider {...form}>
            <form noValidate aria-busy={review.action !== null} onBlur={() => void draft.save()} onSubmit={(event) => { event.preventDefault(); void next(); }} className="flex flex-col gap-xl bg-surface p-lg md:p-xl">
              <fieldset disabled={review.action !== null} className="contents">
              {stepIndex === 0 ? <>
                <div className="flex flex-col gap-lg"><h2 className="text-headline-sm">{t.information}</h2>
                  <p className="text-body-sm text-ink-subtle">{t.languageHint}</p>
                </div>
                <BilingualTextField path="name" label={t.labels.name} />
                <div className="flex flex-col gap-sm"><label htmlFor="draft-categoryId" className="text-label-md">{t.labels.category}</label><select id="draft-categoryId" {...form.register("categoryId")} value={values.categoryId} disabled={!referenceReady} className={CREATOR_INPUT}><option value="">{t.chooseCategory}</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></div>
                {reference.isPending && <SkeletonBlock className="h-tap-min" />}
                {reference.isError && <div role="alert" className="flex flex-col items-start gap-sm text-body-sm text-danger"><p>{t.referenceError}</p><Button variant="secondary" size="compact" disabled={reference.isFetching} onClick={() => void reference.refetch()}>{t.retry}</Button></div>}
                {reference.isSuccess && !referenceReady && <p role="status" className="text-body-sm text-ink-subtle">{t.noReference}</p>}
                <BannerEditor />
                <section className="flex min-w-0 flex-col gap-lg" aria-labelledby="description-title">
                  <h2 id="description-title" className="text-headline-sm">{t.labels.description}</h2>
                  <TranslationPlaceholder label={t.labels.description} />
                  <div role="tablist" aria-label={t.contentLanguage} className="flex border-b border-border">{(["vi", "en"] as const).map((language) => <button key={language} id={`description-tab-${language}`} type="button" role="tab" aria-selected={lang === language} aria-controls="description-panel" tabIndex={lang === language ? 0 : -1} onClick={() => setLang(language)} onKeyDown={(event) => { if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) { event.preventDefault(); const next = event.key === "Home" ? "vi" : event.key === "End" ? "en" : lang === "vi" ? "en" : "vi"; setLang(next); requestAnimationFrame(() => document.getElementById(`description-tab-${next}`)?.focus()); } }} className={`min-h-tap-min border-b-2 px-lg text-label-md ${lang === language ? "border-ink text-ink" : "border-transparent text-ink-muted"}`}>{t[language]}</button>)}</div>
                  <div id="description-panel" role="tabpanel" aria-labelledby={`description-tab-${lang}`}><Controller key={`description-${lang}`} control={form.control} name={`description.${lang}`} render={({ field }) => <RichTextEditor value={field.value} onChange={field.onChange} lang={lang} id={`draft-description.${lang}`} label={`${t.labels.description} · ${t[lang]}`} />} /></div>
                </section>
                <RulesEditor />
                <FaqEditor />
                <VenueEditor cities={cities} />
                {issues.length > 0 && <section aria-labelledby="draft-issues-title" className="flex flex-col gap-sm border-t border-border pt-xl"><h2 id="draft-issues-title" className="text-label-md">{t.issuesTitle}</h2><ul id="draft-issues" className="list-disc space-y-xs pl-xl text-body-sm text-danger">{issues.map((issue) => <li key={issue.field}><button type="button" className="min-h-tap-min text-left underline underline-offset-4" onClick={() => focusIssue(issue)}>{issueLabel(issue)}</button></li>)}</ul></section>}
              </> : stepIndex === 1 ? <SessionsEditor sessions={values.sessions} focusField={focusField} /> : stepIndex === 2 ? <TicketingEditor values={values} save={draft.save} focusField={focusField} /> : stepIndex === 3 ? <PolicyEditor eventId={eventId} values={values} onEditTickets={() => selectStep(2)} ticketWindowInvalid={ticketWindowInvalid} /> : <ReviewEditor values={values} issues={reviewIssues} cap={cap} categoryName={categoryName} cityName={values.venue.cityName[locale] || cities.find((city) => city.code === values.venue.cityCode)?.name || ""} editorPath={editorPath} onEdit={editReview} />}
              <div className="flex flex-col gap-md border-t border-border pt-xl">
                <div role="status" className="text-body-sm text-ink-subtle">{draft.saveState === "saving" ? t.saving : draft.saveState === "saved" ? `${t.saved} ${saveTime}` : draft.saveState === "error" ? t.saveError : t.unsaved}</div>
                {draft.saveState === "error" && <Button variant="secondary" size="compact" className="self-start" onClick={() => void draft.save()}>{t.retry}</Button>}
                <p className="text-body-sm text-ink-subtle">{t.localDraft}</p>
                {stepIndex === 4 && <>
                  <p className="text-body-sm text-ink-subtle">{IS_ORG_EVENTS_MOCKED ? reviewCopy.local : reviewCopy.localOnly}</p>
                  {!referenceReady && <div role="status" className="flex flex-col items-start gap-sm text-body-sm text-danger"><p>{reference.isError ? t.referenceError : reference.isPending ? t.loading : t.noReference}</p>{reference.isError && <Button variant="secondary" size="compact" disabled={reference.isFetching} onClick={() => void reference.refetch()}>{t.retry}</Button>}</div>}
                  {!policyConfig.isSuccess && <div role="status" className="flex flex-col items-start gap-sm text-body-sm text-danger"><p>{reviewCopy.loadError}</p><Button variant="secondary" size="compact" onClick={() => void policyConfig.refetch()} disabled={policyConfig.isFetching}>{reviewCopy.retry}</Button></div>}
                  {review.error === "submit" && <p role="alert" className="text-body-sm text-danger">{reviewCopy.submitError}</p>}
                  {isSuspended && <p id="review-suspended" className="text-body-sm text-warning">{reviewCopy.suspended} {membership.organization.suspensionReason}</p>}
                </>}
                {sync.error && <p role="alert" className="text-body-sm text-danger">{sync.error === "create-first" ? t.syncCreateFirst : t.syncError}</p>}
                <div className="flex justify-between gap-md">{stepIndex > 0 ? <Button variant="secondary" size="compact" onClick={() => selectStep(stepIndex - 1)}>{t.previous}</Button> : <span />}
                  {stepIndex < 4 && <Button type="submit" size="compact" disabled={currentInvalid || draft.saveState === "saving" || sync.isPending} aria-describedby={currentInvalid ? stepIndex === 0 ? "draft-issues-title draft-issues" : stepIndex === 1 ? "session-issues-title session-issues" : stepIndex === 2 ? "ticketing-issues-title ticketing-issues" : "policy-issues-title policy-issues" : undefined}>{draft.saveState === "saving" || sync.isPending ? t.saving : t.next}</Button>}
                  {stepIndex === 4 && <Button type="submit" size="compact" disabled={reviewIssues.length > 0 || !referenceReady || !policyConfig.isSuccess || isSuspended || review.action !== null || !IS_ORG_EVENTS_MOCKED} aria-describedby={isSuspended ? "review-suspended" : reviewIssues.length ? "review-issues" : undefined}>{review.action === "submit" ? reviewCopy.submitting : reviewCopy.submit}</Button>}
                </div>
              </div>
              </fieldset>
            </form>
          </FormProvider>
          {stepIndex === 4 && <section className="mt-2xl flex flex-col items-start gap-sm border-t border-border pt-xl" aria-labelledby="review-other-title"><h2 id="review-other-title" className="text-label-lg">{reviewCopy.other}</h2><Button variant="tertiary" size="compact" className="text-danger" disabled={review.action !== null} onClick={() => review.setDeleteOpen(true)}>{reviewCopy.delete}</Button></section>}
        </div>
        <aside className="hidden min-w-0 lg:col-span-4 lg:block"><div className="sticky top-[calc(var(--spacing-header-height)+var(--spacing-xl))] flex flex-col gap-lg"><h2 className="text-label-lg">{t.preview}</h2>{!previewOpen && preview}</div></aside>
      </div>
    </>}
    <ConfirmDestructiveDialog isOpen={review.deleteOpen} onOpenChange={review.setDeleteOpen} title={reviewCopy.deleteTitle} confirmLabel={reviewCopy.delete} pendingLabel={reviewCopy.deleting} keepLabel={reviewCopy.keep} isPending={review.action === "delete"} errorMessage={review.error === "delete" ? reviewCopy.deleteError : null} onConfirm={() => void review.remove()}><p className="text-body-sm">{reviewCopy.deleteHint}</p><p className="break-words text-label-md">{values.name[locale] || reviewCopy.missing}</p></ConfirmDestructiveDialog>
    <ModalOverlay isOpen={previewOpen} onOpenChange={setPreviewOpen} isDismissable className="fixed inset-0 z-50 bg-ink/40">
      <Modal className="h-dvh w-full overflow-y-auto bg-surface outline-none"><Dialog className="outline-none"><div className="sticky top-0 z-10 flex items-center justify-between gap-lg border-b border-border bg-surface p-lg"><Heading slot="title" className="text-label-lg">{t.preview}</Heading><Button variant="tertiary" size="compact" autoFocus onClick={() => setPreviewOpen(false)}>{t.previewClose}</Button></div>{preview}</Dialog></Modal>
    </ModalOverlay>
  </Container>;
}
