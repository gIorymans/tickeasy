"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { ProfileButton as Button } from "./profile-button";
import { TextField } from "@/components/ui/form-field";
import { EMAIL_MAX_LENGTH } from "@/config/auth";
import type { ProfileController } from "@/hooks/use-profile";
import { profileErrorMessage } from "@/lib/profile-errors";
import {
    EMAIL_PATTERN,
    normalizePhone,
    PHONE_PATTERN,
} from "@/lib/validation/contact-patterns";
import type { ProfileDto } from "@/types/profile";
import type { ProfileCopy } from "./profile-copy";
import { ProfileFeedback } from "./profile-section";

/** New phone/email remain drafts until their own destination has received and verified an OTP. */
export function ContactProfileForm({
    kind,
    profile,
    controller,
    copy,
}: {
    kind: "PHONE" | "EMAIL";
    profile: ProfileDto;
    controller: ProfileController;
    copy: ProfileCopy;
}) {
    const [editing, setEditing] = useState(false);
    const isPhone = kind === "PHONE";
    const current = isPhone ? profile.account.phone : profile.account.email;
    const { send } = controller;
    const {
        register,
        handleSubmit,
        reset,
        formState: { errors },
    } = useForm<{ target: string }>({
        defaultValues: { target: isPhone ? (current ?? "") : "" },
    });
    const pending = send.isPending;
    const actionLabel = isPhone
        ? current
            ? profile.phone_verified
                ? copy.changePhone
                : copy.verifyPhone
            : copy.addPhone
        : copy.changeEmail;

    return (
        <div className="space-y-md">
            <div className="flex flex-wrap items-start justify-between gap-md">
                <div className="min-w-0 space-y-xs">
                    <h3 className="text-label-lg">
                        {isPhone ? copy.phone : copy.email}
                    </h3>
                    <p className="break-all text-body-md">
                        {current || copy.noPhone}
                    </p>
                    {isPhone && current && (
                        <p
                            className={`text-body-sm ${profile.phone_verified ? "text-success" : "text-ink-subtle"}`}
                        >
                            {profile.phone_verified
                                ? copy.verified
                                : copy.unverified}
                        </p>
                    )}
                </div>
                {!editing && (
                    <Button
                        variant="tertiary"
                        onClick={() => {
                            send.reset();
                            setEditing(true);
                            reset({ target: isPhone ? (current ?? "") : "" });
                        }}
                    >
                        {actionLabel}
                    </Button>
                )}
            </div>
            {editing && (
                <form
                    noValidate
                    className="space-y-lg border-t border-border pt-lg"
                    onSubmit={handleSubmit(async ({ target }) => {
                        try {
                            await send.mutateAsync({
                                purpose: kind,
                                target: isPhone
                                    ? normalizePhone(target)
                                    : target.trim().toLowerCase(),
                            });
                            setEditing(false);
                        } catch {
                            /* The mutation's error is rendered inline. */
                        }
                    })}
                >
                    <TextField
                        label={isPhone ? copy.phone : copy.newEmail}
                        type={isPhone ? "tel" : "email"}
                        inputMode={isPhone ? "tel" : "email"}
                        autoComplete={isPhone ? "tel-national" : "email"}
                        helper={isPhone ? copy.phoneFormat : copy.emailHint}
                        disabled={pending}
                        {...register("target", {
                            validate: (value) =>
                                isPhone
                                    ? PHONE_PATTERN.test(
                                          normalizePhone(value),
                                      ) || copy.phoneFormat
                                    : value.trim().length <= EMAIL_MAX_LENGTH &&
                                        EMAIL_PATTERN.test(value.trim())
                                      ? value.trim().toLowerCase() !==
                                            current || copy.sameEmail
                                      : copy.emailFormat,
                        })}
                        error={errors.target?.message}
                    />
                    <ProfileFeedback
                        error={
                            send.error && send.variables?.purpose === kind
                                ? profileErrorMessage(send.error, copy)
                                : null
                        }
                    />
                    <div className="flex flex-wrap gap-md">
                        <Button
                            type="submit"
                            variant="secondary"
                            disabled={pending}
                        >
                            {pending ? copy.sending : copy.sendCode}
                        </Button>
                        <Button
                            variant="tertiary"
                            disabled={pending}
                            onClick={() => setEditing(false)}
                        >
                            {copy.cancel}
                        </Button>
                    </div>
                </form>
            )}
        </div>
    );
}
