"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { PasswordStrengthMeter } from "@/components/auth/password-strength-meter";
import { ProfileButton as Button } from "./profile-button";
import { PasswordField } from "@/components/ui/form-field";
import type { ProfileController } from "@/hooks/use-profile";
import { newPasswordSchema } from "@/lib/auth/auth-form-issues";
import { profileErrorMessage } from "@/lib/profile-errors";
import type { ProfileCopy } from "./profile-copy";
import { ProfileFeedback } from "./profile-section";

interface PasswordValues {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
}

/** Email accounts prove their current password; Google-only accounts can set their first password. */
export function PasswordProfileForm({
    hasPassword,
    controller,
    copy,
}: {
    hasPassword: boolean;
    controller: ProfileController;
    copy: ProfileCopy;
}) {
    const [editing, setEditing] = useState(false);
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
        showLabel: copy.show,
        hideLabel: copy.hide,
        disabled: password.isPending,
    };
    return (
        <div className="space-y-md">
            <div className="flex flex-wrap items-center justify-between gap-md">
                <h3 className="text-label-lg">{copy.password}</h3>
                {!editing && (
                    <Button
                        variant="tertiary"
                        onClick={() => {
                            password.reset();
                            setEditing(true);
                        }}
                    >
                        {hasPassword ? copy.changePassword : copy.addPassword}
                    </Button>
                )}
            </div>
            {!hasPassword && (
                <p className="text-body-sm text-ink-muted">{copy.googleOnly}</p>
            )}
            {!editing && (
                <ProfileFeedback
                    success={password.isSuccess ? copy.passwordSaved : null}
                />
            )}
            {editing && (
                <form
                    noValidate
                    className="space-y-lg"
                    onSubmit={handleSubmit(async (values) => {
                        try {
                            await password.mutateAsync(values);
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
                            label={copy.currentPassword}
                            autoComplete="current-password"
                            {...register("currentPassword", {
                                required: copy.passwordRequired,
                            })}
                            error={errors.currentPassword?.message}
                        />
                    )}
                    <PasswordField
                        {...fieldProps}
                        label={copy.newPassword}
                        helper={copy.passwordHint}
                        autoComplete="new-password"
                        {...register("newPassword", {
                            validate: (value) =>
                                !newPasswordSchema.safeParse(value).success
                                    ? copy.passwordFormat
                                    : hasPassword &&
                                        value === getValues("currentPassword")
                                      ? copy.passwordSame
                                      : true,
                        })}
                        error={errors.newPassword?.message}
                    />
                    <PasswordStrengthMeter password={newPassword} />
                    <PasswordField
                        {...fieldProps}
                        label={copy.confirmPassword}
                        autoComplete="new-password"
                        {...register("confirmPassword", {
                            validate: (value) =>
                                (value === getValues("newPassword") &&
                                    value.length > 0) ||
                                copy.passwordMismatch,
                        })}
                        error={errors.confirmPassword?.message}
                    />
                    <p className="text-body-sm text-ink-muted">
                        {copy.sessionWarning}
                    </p>
                    <ProfileFeedback
                        error={
                            password.error
                                ? profileErrorMessage(password.error, copy)
                                : null
                        }
                    />
                    <div className="flex flex-wrap gap-md">
                        <Button
                            variant="secondary"
                            type="submit"
                            disabled={password.isPending}
                        >
                            {password.isPending
                                ? copy.saving
                                : hasPassword
                                  ? copy.changePassword
                                  : copy.addPassword}
                        </Button>
                        <Button
                            variant="tertiary"
                            disabled={password.isPending}
                            onClick={() => {
                                setEditing(false);
                                reset();
                            }}
                        >
                            {copy.cancel}
                        </Button>
                    </div>
                </form>
            )}
        </div>
    );
}
