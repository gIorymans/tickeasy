"use client";

import { useLocale } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/i18n/navigation";
import { useState } from "react";
import { Controller, FormProvider } from "react-hook-form";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { ORG_ROUTES } from "@/config/org-routes";
import { useEventDraft } from "@/hooks/use-event-draft";
import { useEventPolicyConfig } from "@/hooks/use-event-policy-config";
import type { AppLocale } from "@/i18n/routing";
import type { DraftIssue } from "@/lib/organization/event-draft";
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
import { usePolicyCopy } from "./policy-copy";
import { PolicyEditor } from "./policy-editor";
import { PolicyPreview } from "./policy-preview";

/** Entry guard of the new-event creator; existing event editing belongs to later tasks. */
export function EventCreatorScreen() {
  const t = useCreatorCopy();
  const { isSuspended } = useOrgWorkspace();
  return <OrgCapabilityGate capability="createEvents">{isSuspended
    ? <Container className="py-2xl"><h1 className="mb-xl text-headline-lg">{t.title}</h1><p className="bg-warning-surface p-lg text-body-md">{t.suspended}</p><ButtonLink href={ORG_ROUTES.events} variant="tertiary">{t.back}</ButtonLink></Container>
    : <EventCreatorForm />}</OrgCapabilityGate>;
}

function EventCreatorForm() {
  const t = useCreatorCopy();
  const policyCopy = usePolicyCopy();
  const policyConfig = useEventPolicyConfig();
  const locale = useLocale() as AppLocale;
  const search = useSearchParams();
  const router = useRouter();
  const { membership } = useOrgWorkspace();
  const draft = useEventDraft(`${membership.organization.id}:${membership.membershipId}:new`, locale);
  const [lang, setLang] = useState<"vi" | "en">("vi");
  const initialStep = ["2", "3", "4", "5"].includes(search.get("step") ?? "") ? Number(search.get("step")) - 1 : 0;
  const [stepIndex, setStepIndex] = useState(initialStep);
  const [furthestStep, setFurthestStep] = useState(initialStep);
  const [previewOpen, setPreviewOpen] = useState(false);
  const selectStep = (index: number) => { setStepIndex(index); router.replace(`/org/event-editor/new?step=${index + 1}`, { scroll: false }); };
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
  const preview = <BuyerPreview values={values} lang={lang} categoryName={categoryName} cityName={cityName} policyPreview={stepIndex >= 3 ? <PolicyPreview values={values} cap={cap} /> : undefined} />;
  const saveTime = draft.savedAt ? new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" }).format(new Date(draft.savedAt)) : "";
  const next = async () => {
    if (currentInvalid || stepIndex > 3) return;
    if (await draft.save()) { selectStep(stepIndex + 1); setFurthestStep((previous) => Math.max(previous, stepIndex + 1)); window.scrollTo({ top: 0 }); }
  };

  return <Container className="flex flex-col gap-2xl py-2xl">
    <header className="flex flex-col gap-md">
      <ButtonLink href={ORG_ROUTES.events} variant="tertiary" size="compact" className="-ml-sm self-start" onClick={() => void draft.save()}>{t.back}</ButtonLink>
      <div className="flex flex-wrap items-center justify-between gap-lg"><h1 className="text-headline-lg">{t.title}</h1><Button variant="secondary" size="compact" className="lg:hidden" onClick={() => setPreviewOpen(true)} disabled={draft.loadState !== "ready"}>{t.previewOpen}</Button></div>
      <p className="max-w-reading-max text-body-sm text-ink-subtle">{t.intro}</p>
    </header>
    {draft.loadState === "loading" && <div role="status" className="flex max-w-reading-max flex-col gap-xl"><p className="text-body-sm">{t.loading}</p><SkeletonBlock className="h-tap-min" /><SkeletonBlock className="h-[192px]" /></div>}
    {draft.loadState === "error" && <div role="alert" className="flex flex-col items-start gap-lg bg-danger-surface p-xl"><p>{t.loadError}</p><Button variant="secondary" size="compact" onClick={draft.retryLoad}>{t.retry}</Button></div>}
    {draft.loadState === "ready" && <>
      <Stepper labels={t.steps} currentIndex={stepIndex} isDone={(index) => index < furthestStep && (index === 0 ? issues.length === 0 : index === 1 ? !sessionsInvalid : index === 2 ? !ticketingInvalid : !policyInvalid)} onSelect={selectStep} className="bg-surface p-lg" />
      <div className="grid min-w-0 gap-xl lg:grid-cols-12">
        <div className="min-w-0 max-w-reading-max lg:col-span-8">
          <FormProvider {...form}>
            <form noValidate onBlur={() => void draft.save()} onSubmit={(event) => { event.preventDefault(); void next(); }} className="flex flex-col gap-xl bg-surface p-lg md:p-xl">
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
              </> : stepIndex === 1 ? <SessionsEditor sessions={values.sessions} /> : stepIndex === 2 ? <TicketingEditor values={values} save={draft.save} /> : stepIndex === 3 ? <PolicyEditor values={values} onEditTickets={() => selectStep(2)} ticketWindowInvalid={ticketWindowInvalid} /> : <section className="flex flex-col gap-lg"><h2 className="text-headline-sm">{t.steps[stepIndex]}</h2><p className="text-body-md text-ink-muted">{policyCopy.reviewPending}</p></section>}
              <div className="flex flex-col gap-md border-t border-border pt-xl">
                <div role="status" className="text-body-sm text-ink-subtle">{draft.saveState === "saving" ? t.saving : draft.saveState === "saved" ? `${t.saved} ${saveTime}` : draft.saveState === "error" ? t.saveError : t.unsaved}</div>
                {draft.saveState === "error" && <Button variant="secondary" size="compact" className="self-start" onClick={() => void draft.save()}>{t.retry}</Button>}
                <p className="text-body-sm text-ink-subtle">{t.localDraft}</p>
                <div className="flex justify-between gap-md">{stepIndex > 0 ? <Button variant="secondary" size="compact" onClick={() => selectStep(stepIndex - 1)}>{t.previous}</Button> : <span />}
                  {stepIndex < 4 && <Button type="submit" size="compact" disabled={currentInvalid || draft.saveState === "saving"} aria-describedby={currentInvalid ? stepIndex === 0 ? "draft-issues-title draft-issues" : stepIndex === 1 ? "session-issues-title session-issues" : stepIndex === 2 ? "ticketing-issues-title ticketing-issues" : "policy-issues-title policy-issues" : undefined}>{draft.saveState === "saving" ? t.saving : t.next}</Button>}
                </div>
              </div>
            </form>
          </FormProvider>
        </div>
        <aside className="hidden min-w-0 lg:col-span-4 lg:block"><div className="sticky top-[calc(var(--spacing-header-height)+var(--spacing-xl))] flex flex-col gap-lg"><h2 className="text-label-lg">{t.preview}</h2>{!previewOpen && preview}</div></aside>
      </div>
    </>}
    <ModalOverlay isOpen={previewOpen} onOpenChange={setPreviewOpen} isDismissable className="fixed inset-0 z-50 bg-ink/40">
      <Modal className="h-dvh w-full overflow-y-auto bg-surface outline-none"><Dialog className="outline-none"><div className="sticky top-0 z-10 flex items-center justify-between gap-lg border-b border-border bg-surface p-lg"><Heading slot="title" className="text-label-lg">{t.preview}</Heading><Button variant="tertiary" size="compact" autoFocus onClick={() => setPreviewOpen(false)}>{t.previewClose}</Button></div>{preview}</Dialog></Modal>
    </ModalOverlay>
  </Container>;
}
