"use client";

import { useLocale } from "next-intl";
import { useState } from "react";
import { Container } from "@/components/layout/container";
import { ProfileButton as Button } from "./profile-button";
import { ButtonLink } from "@/components/ui/button-link";
import { IS_MOCK_API } from "@/config/api";
import { useProfile } from "@/hooks/use-profile";
import { useSession } from "@/hooks/use-session";
import type { VerificationPurpose } from "@/types/profile";
import { ContactProfileForm } from "./contact-profile-form";
import { DeleteAccountSection } from "./delete-account-section";
import { PasswordProfileForm } from "./password-profile-form";
import { PersonalProfileForm } from "./personal-profile-form";
import { getProfileCopy } from "./profile-copy";
import { ProfileFeedback, ProfileSection } from "./profile-section";
import { ProfileVerificationDialog } from "./profile-verification-dialog";

/** Buyer profile and account-security screen (TASK 15, FR01/FR02). */
export function ProfileScreen() {
    const copy = getProfileCopy(useLocale());
    const session = useSession();
    const controller = useProfile(session.status === "authenticated");
    const [completedPurpose, setCompletedPurpose] =
        useState<VerificationPurpose | null>(null);
    const { profile, deleted, challenge } = controller;
    const data = profile.data;
    if (deleted)
        return (
            <Container className="py-2xl">
                <div className="max-w-reading-max space-y-lg bg-surface p-xl">
                    <h1 className="text-headline-lg">{copy.deleted}</h1>
                    <p>{copy.deletedHint}</p>
                    <ButtonLink
                        href="/"
                        className="h-auto min-h-3xl max-w-full whitespace-normal py-md"
                    >
                        {copy.home}
                    </ButtonLink>
                </div>
            </Container>
        );
    return (
        <Container className="py-xl md:py-2xl">
            <header className="mb-xl space-y-sm">
                <h1 className="text-headline-lg">{copy.title}</h1>
                <p className="text-body-md text-ink-muted">{copy.intro}</p>
            </header>
            {IS_MOCK_API && (
                <p className="mb-xl max-w-reading-max text-body-sm text-ink-subtle">
                    {copy.mockNotice}
                </p>
            )}
            {session.status === "loading" ||
            (session.status === "authenticated" && profile.isPending) ? (
                <div role="status" className="space-y-xl bg-surface p-xl">
                    <p>{copy.loading}</p>
                    <div
                        aria-hidden
                        className="h-3xl max-w-reading-max rounded-sm bg-border"
                    />
                    <div
                        aria-hidden
                        className="h-3xl max-w-reading-max rounded-sm bg-border"
                    />
                </div>
            ) : session.status === "guest" ? (
                <div className="space-y-lg bg-surface p-xl">
                    <p>{copy.guest}</p>
                    <ButtonLink
                        href="/login?returnUrl=%2Fprofile"
                        className="h-auto min-h-3xl max-w-full whitespace-normal py-md"
                    >
                        {copy.signIn}
                    </ButtonLink>
                </div>
            ) : profile.isError ? (
                <div role="alert" className="space-y-lg bg-surface p-xl">
                    <p>{copy.loadError}</p>
                    <Button
                        variant="secondary"
                        onClick={() => {
                            void profile.refetch();
                        }}
                    >
                        {copy.retry}
                    </Button>
                </div>
            ) : data ? (
                <div className="bg-surface">
                    <ProfileSection
                        id="personal-profile"
                        title={copy.personal}
                        hint={copy.personalHint}
                    >
                        <PersonalProfileForm
                            key={data.account.id}
                            profile={data}
                            controller={controller}
                            copy={copy}
                        />
                    </ProfileSection>
                    <ProfileSection
                        id="profile-contact"
                        title={copy.contact}
                        hint={copy.phoneHint}
                    >
                        <ContactProfileForm
                            kind="PHONE"
                            profile={data}
                            controller={controller}
                            copy={copy}
                        />
                        <ProfileFeedback
                            success={
                                completedPurpose === "PHONE"
                                    ? copy.phoneSaved
                                    : null
                            }
                        />
                    </ProfileSection>
                    <ProfileSection
                        id="profile-security"
                        title={copy.security}
                        hint={copy.securityHint}
                    >
                        <div className="space-y-sm">
                            <h3 className="text-label-lg">{copy.methods}</h3>
                            <p className="text-body-sm text-ink-muted">
                                {data.linked_methods
                                    .map((method) =>
                                        method === "GOOGLE"
                                            ? "Google"
                                            : copy.emailPassword,
                                    )
                                    .join(" · ")}
                            </p>
                        </div>
                        <ContactProfileForm
                            kind="EMAIL"
                            profile={data}
                            controller={controller}
                            copy={copy}
                        />
                        <ProfileFeedback
                            success={
                                completedPurpose === "EMAIL"
                                    ? copy.emailSaved
                                    : null
                            }
                        />
                        <div className="border-t border-border pt-xl">
                            <PasswordProfileForm
                                hasPassword={data.has_password}
                                controller={controller}
                                copy={copy}
                            />
                        </div>
                    </ProfileSection>
                    <ProfileSection
                        id="delete-account"
                        title={copy.deletion}
                        hint={copy.deletionHint}
                    >
                        <DeleteAccountSection
                            controller={controller}
                            copy={copy}
                        />
                    </ProfileSection>
                </div>
            ) : null}
            {challenge && (
                <ProfileVerificationDialog
                    key={challenge.id}
                    challenge={challenge}
                    controller={controller}
                    copy={copy}
                    onSuccess={setCompletedPurpose}
                />
            )}
        </Container>
    );
}
