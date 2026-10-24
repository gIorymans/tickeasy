"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { PasswordStrengthMeter } from "@/components/auth/password-strength-meter";
import { PasswordField } from "@/components/ui/form-field";
import { PASSWORD_MIN_LENGTH } from "@/config/auth";
import { useAuthIssueMessage } from "@/hooks/use-auth-issue-message";
import type { ProfileController } from "@/hooks/use-profile";
import { useProfileErrorMessages } from "@/hooks/use-profile-messages";
import { newPasswordSchema } from "@/lib/auth/auth-form-issues";
import { ProfileButton as Button } from "./profile-button";
import { ProfileFeedback } from "./profile-section";

interface PasswordValues {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
}

/**
 * Email accounts prove their current password; Google-only accounts set their first one. Either
 * way the gateway signs out the account's other sessions (rule 2.1), which the form says before
 * and after saving.
 */
export function PasswordProfileForm({
    hasPassword,
    email,
    controller,
}: {
    hasPassword: boolean;
    email: string;
    controller: ProfileController;
}) {
    const t = useTranslations("Profile");
    const tAuth = useTranslations("Auth");
    const issueMessage = useAuthIssueMessage();
    const { actionError } = useProfileErrorMessages();
    const [editing, setEditing] = useState(false);
    // Remembers which action succeeded: after setting a first password `hasPassword` turns true.
    const [savedKind, setSavedKind] = useState<"changed" | "added" | null>(null);
    const { password } = controller;
    const {
        register,
        handleSubmit,
        control,
        getValues,
        reset,
        formState: { errors },
    } = useForm<PasswordValues>({
        defaultValues: {
            currentPassword: "",
            newPassword: "",
            confirmPassword: "",
        },
    });
    const newPassword = useWatch({ control, name: "newPassword" });
    const fieldProps = {
        showLabel: tAuth("showPassword"),
        hideLabel: tAuth("hidePassword"),
        disabled: password.isPending,
    };
    const actionLabel = hasPassword ? t("password.change") : t("password.add");

    return (
        <div className="space-y-md">
            <div className="flex flex-wrap items-center justify-between gap-x-md gap-y-xs">
                <h3 className="text-label-lg">{t("password.label")}</h3>
                {!editing && (
                    <Button
                        variant="tertiary"
                        className="-mx-sm"
                        onClick={() => {
                            password.reset();
                            setSavedKind(null);
                            setEditing(true);
                        }}
                    >
                        {actionLabel}
                    </Button>
                )}
            </div>
            {!hasPassword && (
                <p className="break-words text-body-sm text-ink-muted">
                    {t("password.googleOnly", { email })}
                </p>
            )}
            {!editing && savedKind && (
                <ProfileFeedback success={t(`password.${savedKind}`)} />
            )}
            {editing && (
                <form
                    noValidate
                    className="space-y-lg"
                    onSubmit={handleSubmit(async (values) => {
                        try {
                            await password.mutateAsync(values);
                            setSavedKind(hasPassword ? "changed" : "added");
                            reset();
                            setEditing(false);
                        } catch {
                            /* The mutation's error is rendered inline. */
                        }
                    })}
                >
                    {hasPassword && (
                        <PasswordField
                            {...fieldProps}
                            label={t("password.current")}
                            autoComplete="current-password"
                            {...register("currentPassword", {
                                required: t("password.currentRequired"),
                                onChange: () => password.reset(),
                            })}
                            error={errors.currentPassword?.message}
                        />
                    )}
                    <div className="space-y-sm">
                        <PasswordField
                            {...fieldProps}
                            label={t("password.new")}
                            helper={tAuth("passwordPolicy", {
                                min: PASSWORD_MIN_LENGTH,
                            })}
                            autoComplete="new-password"
                            {...register("newPassword", {
                                validate: (value) => {
                                    const parsed = newPasswordSchema.safeParse(value);
                                    if (!parsed.success)
                                        return (
                                            issueMessage(parsed.error.issues[0]?.message) ??
                                            tAuth("passwordPolicy", {
                                                min: PASSWORD_MIN_LENGTH,
                                            })
                                        );
                                    return hasPassword &&
                                        value === getValues("currentPassword")
                                        ? t("password.same")
                                        : true;
                                },
                            })}
                            error={errors.newPassword?.message}
                        />
                        <PasswordStrengthMeter password={newPassword} />
                    </div>
                    <PasswordField
                        {...fieldProps}
                        label={t("password.confirm")}
                        autoComplete="new-password"
                        {...register("confirmPassword", {
                            validate: (value) =>
                                value.length === 0
                                    ? tAuth("errors.confirmPasswordRequired")
                                    : value === getValues("newPassword") ||
                                      tAuth("errors.passwordMismatch"),
                        })}
                        error={errors.confirmPassword?.message}
                    />
                    <p className="text-body-sm text-ink-muted">
                        {t("password.sessionWarning")}
                    </p>
                    <ProfileFeedback
                        error={
                            password.error
                                ? actionError(password.error, "saveFailed")
                                : null
                        }
                    />
                    <div className="flex flex-wrap items-center gap-md">
                        <Button
                            variant="secondary"
                            type="submit"
                            disabled={password.isPending}
                        >
                            {password.isPending ? t("password.saving") : actionLabel}
                        </Button>
                        <Button
                            variant="tertiary"
                            disabled={password.isPending}
                            onClick={() => {
                                setEditing(false);
                                reset();
                            }}
                        >
                            {t("cancel")}
                        </Button>
                    </div>
                </form>
            )}
        </div>
    );
}
