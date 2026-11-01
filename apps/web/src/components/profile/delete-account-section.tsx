"use client";

import { useTranslations } from "next-intl";
import { ButtonLink } from "@/components/ui/button-link";
import { ORG_ROUTES } from "@/config/org-routes";
import { ROUTES } from "@/config/routes";
import {
    useDeletionEligibility,
    type ProfileController,
} from "@/hooks/use-profile";
import { useProfileErrorMessages } from "@/hooks/use-profile-messages";
import { isDeletionBlocked } from "@/lib/profile-errors";
import type { DeletionEligibility } from "@/types/profile";
import { ProfileButton as Button } from "./profile-button";
import { ProfileFeedback } from "./profile-section";

interface Blocker {
    key: "tickets" | "refunds" | "representative";
    count: number;
    href: string;
}

/** Obligations of rule 2.3 that must be resolved first, each with where to resolve it. */
function toBlockers(data: DeletionEligibility): Blocker[] {
    const blockers: Blocker[] = [];
    if (data.upcoming_valid_tickets > 0)
        blockers.push({
            key: "tickets",
            count: data.upcoming_valid_tickets,
            href: ROUTES.myTickets,
        });
    if (data.pending_refunds > 0)
        blockers.push({
            key: "refunds",
            count: data.pending_refunds,
            href: ROUTES.orders,
        });
    if (data.is_organization_representative)
        blockers.push({ key: "representative", count: 1, href: ORG_ROUTES.members });
    return blockers;
}

/**
 * Shows what deletion does, then deletes directly when the server reports no blockers (D8).
 */
export function DeleteAccountSection({
    email,
    controller,
}: {
    email: string;
    controller: ProfileController;
}) {
    const t = useTranslations("Profile.deletion");
    const { actionError } = useProfileErrorMessages();
    const eligibility = useDeletionEligibility();
    const { remove } = controller;
    // A failed recheck must not leave an outdated answer on screen.
    const data = eligibility.isError ? undefined : eligibility.data;
    const blockers = data ? toBlockers(data) : [];
    const isChecking = eligibility.isFetching;
    const check = () => {
        remove.reset();
        void eligibility.refetch();
    };

    return (
        <div className="space-y-xl">
            <div className="space-y-sm">
                <h3 className="text-label-lg">{t("consequencesTitle")}</h3>
                <ul className="list-disc space-y-xs pl-xl text-body-md text-ink-muted">
                    <li>{t("consequenceSignIn")}</li>
                    <li>{t("consequenceAnonymize")}</li>
                    <li>{t("consequenceRecords")}</li>
                </ul>
            </div>
            {!data && (
                <Button
                    variant="secondary"
                    disabled={isChecking}
                    onClick={check}
                >
                    {isChecking ? t("checking") : t("check")}
                </Button>
            )}
            <ProfileFeedback
                error={eligibility.isError && !isChecking ? t("checkFailed") : null}
            />
            <div aria-live="polite" className="empty:hidden">
                {data && blockers.length > 0 && (
                    <div className="space-y-md bg-neutral p-lg">
                        <h3 className="text-label-lg">{t("blockedTitle")}</h3>
                        <ul className="divide-y divide-border">
                            {blockers.map((blocker) => (
                                <li
                                    key={blocker.key}
                                    className="space-y-xs py-md first:pt-0"
                                >
                                    <p className="text-body-sm">
                                        {t(blocker.key, { count: blocker.count })}
                                    </p>
                                    <ButtonLink
                                        href={blocker.href}
                                        variant="tertiary"
                                        className="-mx-sm h-auto min-h-tap-min whitespace-normal text-left"
                                    >
                                        {t(`${blocker.key}Action`)}
                                    </ButtonLink>
                                </li>
                            ))}
                        </ul>
                        <Button
                            variant="secondary"
                            disabled={isChecking}
                            onClick={check}
                        >
                            {isChecking ? t("checking") : t("recheck")}
                        </Button>
                    </div>
                )}
                {data && blockers.length === 0 && (
                    <div className="space-y-md bg-neutral p-lg">
                        <p className="break-words text-body-md">
                            {t("eligible", { email })}
                        </p>
                        <ProfileFeedback
                            error={
                                remove.error
                                    ? actionError(remove.error, "saveFailed")
                                    : null
                            }
                        />
                        <div className="flex flex-wrap items-center gap-md">
                            <Button
                                variant="secondary"
                                disabled={remove.isPending || isChecking}
                                onClick={() => remove.mutate(undefined, {
                                    onError: (error) => {
                                        if (isDeletionBlocked(error)) void eligibility.refetch();
                                    },
                                })}
                            >
                                {remove.isPending ? t("deleting") : t("confirm")}
                            </Button>
                            <Button
                                variant="tertiary"
                                disabled={remove.isPending || isChecking}
                                onClick={check}
                            >
                                {isChecking ? t("checking") : t("recheck")}
                            </Button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
