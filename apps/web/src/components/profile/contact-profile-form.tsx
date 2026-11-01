"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { TextField } from "@/components/ui/form-field";
import { useAuthIssueMessage } from "@/hooks/use-auth-issue-message";
import type { ProfileController } from "@/hooks/use-profile";
import { useProfileErrorMessages } from "@/hooks/use-profile-messages";
import { emailSchema } from "@/lib/auth/auth-form-issues";
import { normalizePhone, PHONE_PATTERN } from "@/lib/validation/contact-patterns";
import type { ProfileDto } from "@/types/profile";
import { ProfileButton as Button } from "./profile-button";
import { ProfileFeedback } from "./profile-section";

/** Phone is an optional contact field; email changes are outside the Sprint 1 contract (D13/D18). */
export function ContactProfileForm({
    kind,
    profile,
    controller,
    onEdit,
}: {
    kind: "PHONE" | "EMAIL";
    profile: ProfileDto;
    controller: ProfileController;
    /** Called when the form opens, so an earlier success message can be cleared. */
    onEdit: () => void;
}) {
    const t = useTranslations("Profile");
    const tAuthErrors = useTranslations("Auth.errors");
    const issueMessage = useAuthIssueMessage();
    const { actionError } = useProfileErrorMessages();
    const [editing, setEditing] = useState(false);
    const isPhone = kind === "PHONE";
    const current = isPhone ? profile.account.phone : profile.account.email;
    const { save } = controller;
    const {
        register,
        handleSubmit,
        reset,
        formState: { errors },
    } = useForm<{ target: string }>({
        defaultValues: { target: "" },
    });
    const pending = save.isPending;
    const actionLabel = isPhone
        ? current
            ? t("phone.change")
            : t("phone.add")
        : t("email.change");

    function validate(value: string): true | string {
        if (isPhone) {
            const phone = normalizePhone(value);
            if (!PHONE_PATTERN.test(phone)) return t("phone.format");
            return phone === current
                ? t("phone.same")
                : true;
        }
        const parsed = emailSchema.safeParse(value);
        if (!parsed.success)
            return (
                issueMessage(parsed.error.issues[0]?.message) ??
                tAuthErrors("emailFormat")
            );
        return parsed.data.toLowerCase() === current?.toLowerCase()
            ? t("email.same")
            : true;
    }

    return (
        <div className="space-y-md">
            <div className="flex flex-wrap items-start justify-between gap-x-md gap-y-xs">
                <div className="min-w-0 space-y-xs">
                    <h3 className="text-label-lg">
                        {isPhone ? t("phone.label") : t("email.label")}
                    </h3>
                    <p className="break-all text-body-md">
                        {current || (
                            <span className="text-ink-subtle">{t("phone.empty")}</span>
                        )}
                    </p>
                    {isPhone && current && (
                        <p className="text-body-sm text-ink-subtle">Số điện thoại liên hệ, không dùng để đăng nhập.</p>
                    )}
                </div>
                {!editing && isPhone && (
                    <Button
                        variant="tertiary"
                        className="-mx-sm"
                        onClick={() => {
                            save.reset();
                            onEdit();
                            setEditing(true);
                            reset({ target: current ?? "" });
                        }}
                    >
                        {actionLabel}
                    </Button>
                )}
            </div>
            {editing && (
                <form
                    noValidate
                    className="space-y-lg"
                    onSubmit={handleSubmit(async ({ target }) => {
                        const value = isPhone
                            ? normalizePhone(target)
                            : target.trim().toLowerCase();
                        try {
                            await save.mutateAsync({ phone: value });
                            setEditing(false);
                        } catch {
                            /* The mutation's error is rendered inline. */
                        }
                    })}
                >
                    <TextField
                        label={isPhone ? t("phone.label") : t("email.newLabel")}
                        type={isPhone ? "tel" : "email"}
                        inputMode={isPhone ? "tel" : "email"}
                        autoComplete={isPhone ? "tel-national" : "email"}
                        helper={isPhone ? t("phone.helper") : t("email.helper")}
                        disabled={pending}
                        autoFocus
                        {...register("target", { validate })}
                        error={errors.target?.message}
                    />
                    <ProfileFeedback
                        error={
                            save.error
                                ? actionError(save.error, "saveFailed")
                                : null
                        }
                    />
                    <div className="flex flex-wrap items-center gap-md">
                        <Button type="submit" variant="secondary" disabled={pending}>
                            {pending ? t("personal.saving") : "Lưu số điện thoại"}
                        </Button>
                        <Button
                            variant="tertiary"
                            disabled={pending}
                            onClick={() => setEditing(false)}
                        >
                            {t("cancel")}
                        </Button>
                    </div>
                </form>
            )}
        </div>
    );
}
