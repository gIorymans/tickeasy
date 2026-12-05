"use client";

import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { InlineError } from "@/components/feedback/inline-error";
import { StatusMessage } from "@/components/feedback/status-message";
import { Container } from "@/components/layout/container";
import { SkeletonBlock } from "@/components/organization/ui/skeleton-block";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { ORG_ROUTES } from "@/config/org-routes";
import { ROUTES } from "@/config/routes";
import { useOrgMembership } from "@/hooks/use-org-membership";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { useOrganizerApplication, useStartNewApplication } from "@/hooks/use-organizer-application";
import { useSession } from "@/hooks/use-session";
import { canReapply, createEmptyForm, isApplicationInReview } from "@/lib/organizer/application-form";
import type { Account } from "@/types/account";
import type { OrganizerApplication } from "@/types/organizer-application";
import { ApplicationWizard } from "./application-wizard";

/**
 * Entry of organizer registration (footer and account menu). Checks the preconditions of rule 3.1
 * first: not already a member of an organization, no application being handled.
 */
export function RegistrationPage() {
  const t = useTranslations("OrganizerRegistration");
  const session = useSession();
  const membership = useOrgMembership();
  const application = useOrganizerApplication();

  if (membership.isError || application.isError) {
    return (
      <Container className="py-2xl">
        <InlineError
          message={t("loadFailed")}
          action={
            <Button
              variant="secondary"
              size="compact"
              onClick={() => {
                void membership.refetch();
                void application.refetch();
              }}
            >
              {t("retry")}
            </Button>
          }
        />
      </Container>
    );
  }

  if (session.status !== "authenticated" || membership.isPending || application.isPending) {
    return <RegistrationSkeleton label={t("loading")} />;
  }

  if (membership.data) {
    return (
      <StatusMessage
        title={t("blocked.memberTitle")}
        description={t("blocked.memberBody", { organization: membership.data.organization.displayName })}
        actions={<ButtonLink href={ORG_ROUTES.root}>{t("blocked.openWorkspace")}</ButtonLink>}
      />
    );
  }

  const current = application.data;
  if (current && (isApplicationInReview(current.status) || current.status === "APPROVED")) {
    return (
      <StatusMessage
        title={t("blocked.inReviewTitle")}
        description={t("blocked.inReviewBody")}
        actions={<ButtonLink href={ROUTES.organizerApplication}>{t("blocked.viewApplication")}</ButtonLink>}
      />
    );
  }

  if (current && canReapply(current.status)) {
    return <ReapplyMessage application={current} />;
  }

  return <RegistrationForm application={current} account={session.account} />;
}

function RegistrationForm({ application, account }: { application: OrganizerApplication | null; account: Account }) {
  const t = useTranslations("OrganizerRegistration");
  const { describeDate } = useOrgFormatters();
  const emptyForm = useMemo(() => createEmptyForm(account), [account]);
  const isCorrection = application?.status === "NEEDS_INFO";

  return (
    <Container className="py-2xl">
      <div className="flex max-w-reading-max flex-col gap-xl">
        <header className="flex flex-col gap-sm">
          <h1 className="text-headline-lg text-ink">{isCorrection ? t("correction.title") : t("title")}</h1>
          <p className="text-body-md text-ink-muted">
            {isCorrection && application.correctionDueAt
              ? t("correction.intro", { date: describeDate(application.correctionDueAt).shortDate })
              : t("intro")}
          </p>
        </header>
        <ApplicationWizard application={application} emptyForm={emptyForm} />
      </div>
    </Container>
  );
}

function ReapplyMessage({ application }: { application: OrganizerApplication }) {
  const t = useTranslations("OrganizerRegistration");
  const apiMessage = useApiErrorMessage();
  const startNew = useStartNewApplication();
  const isRejected = application.status === "REJECTED";

  return (
    <StatusMessage
      title={isRejected ? t("reapply.rejectedTitle") : t("reapply.expiredTitle")}
      description={t("reapply.body")}
      actions={
        <>
          <Button disabled={startNew.isPending} onClick={() => startNew.mutate()}>
            {startNew.isPending ? t("reapply.pending") : t("reapply.action")}
          </Button>
          <ButtonLink href={ROUTES.organizerApplication} variant="secondary">
            {t("blocked.viewApplication")}
          </ButtonLink>
        </>
      }
    >
      {startNew.isError && (
        <p role="alert" className="bg-danger-surface p-md text-body-sm text-ink">
          {apiMessage(startNew.error) ?? t("reapply.failed")}
        </p>
      )}
    </StatusMessage>
  );
}

function RegistrationSkeleton({ label }: { label: string }) {
  return (
    <Container className="py-2xl">
      <div role="status" aria-label={label} className="flex max-w-reading-max flex-col gap-xl">
        <SkeletonBlock className="h-2xl w-1/2" />
        <SkeletonBlock className="h-lg w-3/4" />
        <SkeletonBlock className="h-tap-min" />
        <SkeletonBlock className="h-[320px] rounded-none" />
      </div>
    </Container>
  );
}
