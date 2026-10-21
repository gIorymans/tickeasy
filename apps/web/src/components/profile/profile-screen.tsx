"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Container } from "@/components/layout/container";
import { ButtonLink } from "@/components/ui/button-link";
import { IS_MOCK_API } from "@/config/api";
import { RETURN_URL_PARAM, ROUTES } from "@/config/routes";
import { useProfile } from "@/hooks/use-profile";
import { useSession } from "@/hooks/use-session";
import type { VerificationPurpose } from "@/types/profile";
import { ContactProfileForm } from "./contact-profile-form";
import { DeleteAccountSection } from "./delete-account-section";
import { PasswordProfileForm } from "./password-profile-form";
import { PersonalProfileForm } from "./personal-profile-form";
import { ProfileButton as Button } from "./profile-button";
import { ProfileFeedback, ProfileSection } from "./profile-section";
import { ProfileVerificationDialog } from "./profile-verification-dialog";
import { SignInMethods } from "./sign-in-methods";

const WRAPPING_LINK = "h-auto min-h-3xl max-w-full whitespace-normal py-md";

/** Buyer profile and account-security screen (TASK 15, FR01/FR02). */
export function ProfileScreen() {
    const t = useTranslations("Profile");
    const session = useSession();
    const controller = useProfile(session.status === "authenticated");
    const [completedPurpose, setCompletedPurpose] =
        useState<VerificationPurpose | null>(null);
    const { profile, deleted, challenge } = controller;
    const data = profile.data;

    if (deleted)
        return (
            <Container className="py-xl md:py-2xl">
                <div
                    role="status"
                    className="max-w-reading-max space-y-lg bg-surface p-lg md:p-2xl"
                >
                    <h1 className="text-headline-lg">{t("deletion.doneTitle")}</h1>
                    <p className="text-body-md text-ink-muted">
                        {t("deletion.doneBody")}
                    </p>
                    <ButtonLink href={ROUTES.home} className={WRAPPING_LINK}>
                        {t("deletion.home")}
                    </ButtonLink>
                </div>
            </Container>
        );

    return (
        <Container className="py-xl md:py-2xl">
            <header className="mb-xl space-y-sm">
                <h1 className="text-headline-lg">{t("title")}</h1>
                <p className="text-body-md text-ink-muted">{t("intro")}</p>
                {IS_MOCK_API && (
                    <p className="max-w-reading-max text-body-sm text-ink-subtle">
                        {t("mockNotice")}
                    </p>
                )}
            </header>
            {session.status === "loading" ||
            (session.status === "authenticated" && profile.isPending) ? (
                <div
                    role="status"
                    className="space-y-xl bg-surface p-lg md:p-2xl"
                >
                    <p className="text-body-md text-ink-muted">{t("loading")}</p>
                    {[0, 1, 2].map((row) => (
                        <div
                            key={row}
                            aria-hidden
                            className="h-3xl max-w-reading-max rounded-sm bg-border"
                        />
                    ))}
                </div>
            ) : session.status === "guest" ? (
                <div className="space-y-lg bg-surface p-lg md:p-2xl">
                    <p>{t("guest")}</p>
                    <ButtonLink
                        href={{
                            pathname: ROUTES.login,
                            query: { [RETURN_URL_PARAM]: ROUTES.profile },
                        }}
                        className={WRAPPING_LINK}
                    >
                        {t("signIn")}
                    </ButtonLink>
                </div>
            ) : profile.isError ? (
                <div role="alert" className="space-y-lg bg-surface p-lg md:p-2xl">
                    <p>{t("loadError")}</p>
                    <Button
                        variant="secondary"
                        disabled={profile.isFetching}
                        onClick={() => {
                            void profile.refetch();
                        }}
                    >
                        {profile.isFetching ? t("loading") : t("retry")}
                    </Button>
                </div>
            ) : data ? (
                <div className="bg-surface">
                    <ProfileSection
                        id="profile-personal"
                        title={t("personal.title")}
                        hint={t("personal.hint")}
                    >
                        <PersonalProfileForm
                            key={data.account.id}
                            profile={data}
                            controller={controller}
                        />
                    </ProfileSection>
                    <ProfileSection
                        id="profile-contact"
                        title={t("contact.title")}
                        hint={t("contact.hint")}
                    >
                        <ContactProfileForm
                            kind="PHONE"
                            profile={data}
                            controller={controller}
                            onEdit={() => setCompletedPurpose(null)}
                        />
                        <ProfileFeedback
                            success={
                                completedPurpose === "PHONE"
                                    ? t("phone.saved")
                                    : null
                            }
                        />
                    </ProfileSection>
                    <ProfileSection
                        id="profile-security"
                        title={t("security.title")}
                        hint={t("security.hint")}
                    >
                        <SignInMethods methods={data.linked_methods} />
                        <div className="space-y-md border-t border-border pt-xl">
                            <ContactProfileForm
                                kind="EMAIL"
                                profile={data}
                                controller={controller}
                                onEdit={() => setCompletedPurpose(null)}
                            />
                            <ProfileFeedback
                                success={
                                    completedPurpose === "EMAIL"
                                        ? t("email.saved")
                                        : null
                                }
                            />
                        </div>
                        <div className="border-t border-border pt-xl">
                            <PasswordProfileForm
                                hasPassword={data.has_password}
                                email={data.account.email}
                                controller={controller}
                            />
                        </div>
                    </ProfileSection>
                    <ProfileSection
                        id="profile-deletion"
                        title={t("deletion.title")}
                        hint={t("deletion.hint")}
                    >
                        <DeleteAccountSection
                            email={data.account.email}
                            controller={controller}
                        />
                    </ProfileSection>
                </div>
            ) : null}
            {challenge && (
                <ProfileVerificationDialog
                    key={challenge.id}
                    challenge={challenge}
                    controller={controller}
                    onSuccess={setCompletedPurpose}
                />
            )}
        </Container>
    );
}
