"use client";

import { isApiError } from "@/lib/api/api-error";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { TextField } from "@/components/ui/form-field";
import { SelectField } from "@/components/ui/select-field";
import { FULL_NAME_MAX_LENGTH } from "@/config/auth";
import {
    AVATAR_MAX_BYTES,
    AVATAR_MAX_MEGABYTES,
    AVATAR_MIME_TYPES,
} from "@/config/profile";
import type { ProfileController } from "@/hooks/use-profile";
import { useProfileErrorMessages } from "@/hooks/use-profile-messages";
import type { ProfileDto } from "@/types/profile";
import { ProfileButton as Button } from "./profile-button";
import { ProfileFeedback } from "./profile-section";

interface PersonalValues {
    displayName: string;
    fullName: string;
    language: "vi" | "en";
}

/** Editable names, avatar and language preference. Contact changes are verified separately. */
export function PersonalProfileForm({
    profile,
    controller,
}: {
    profile: ProfileDto;
    controller: ProfileController;
}) {
    const t = useTranslations("Profile");
    const { actionError } = useProfileErrorMessages();
    const fileRef = useRef<HTMLInputElement>(null);
    const [avatarError, setAvatarError] = useState<string | null>(null);
    const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
    const [isReading, setIsReading] = useState(false);
    const { save, avatar } = controller;
    const {
        register,
        handleSubmit,
        control,
        setValue,
        formState: { errors, isDirty },
        reset,
    } = useForm<PersonalValues>({
        defaultValues: {
            displayName: profile.account.display_name ?? "",
            fullName: profile.account.full_name ?? "",
            language: profile.preferred_language,
        },
    });
    const language = useWatch({ control, name: "language" });
    const busy = avatar.isPending || isReading;
    const isRemoving = avatar.isPending && avatar.variables === null;
    const name =
        profile.account.display_name ||
        profile.account.full_name ||
        profile.account.email;
    const imageUrl = profile.account.avatar_url;
    const nameRules = {
        maxLength: {
            value: FULL_NAME_MAX_LENGTH,
            message: t("personal.nameTooLong", { max: FULL_NAME_MAX_LENGTH }),
        },
        onChange: () => save.reset(),
    };

    async function upload(file: File | undefined) {
        if (!file) return;
        setAvatarError(null);
        avatar.reset();
        if (
            !AVATAR_MIME_TYPES.includes(file.type) ||
            file.size > AVATAR_MAX_BYTES
        ) {
            setAvatarError(
                t("personal.avatarInvalid", { size: AVATAR_MAX_MEGABYTES }),
            );
            return;
        }
        setIsReading(true);
        try {
            // Decoding catches files whose extension lies about their content.
            const bitmap = await createImageBitmap(file);
            bitmap.close();
        } catch {
            setAvatarError(t("personal.avatarUnreadable"));
            return;
        } finally {
            setIsReading(false);
        }
        avatar.mutate(file);
    }

    return (
        <div className="space-y-xl">
            <div className="flex flex-col gap-lg sm:flex-row sm:items-center">
                <div className="flex size-4xl shrink-0 items-center justify-center overflow-hidden rounded-full bg-neutral text-headline-md text-ink-muted">
                    {imageUrl && imageUrl !== brokenUrl ? (
                        <Image
                            unoptimized
                            src={imageUrl}
                            alt={t("personal.avatarAlt", { name })}
                            width={64}
                            height={64}
                            className="size-full object-cover"
                            onError={() => setBrokenUrl(imageUrl)}
                        />
                    ) : (
                        <span
                            role="img"
                            aria-label={t("personal.avatarAlt", { name })}
                        >
                            {name.slice(0, 1).toLocaleUpperCase()}
                        </span>
                    )}
                </div>
                <div className="min-w-0 space-y-xs">
                    <div className="flex flex-wrap items-center gap-sm">
                        <Button
                            variant="secondary"
                            disabled={busy}
                            onClick={() => fileRef.current?.click()}
                        >
                            {busy && !isRemoving
                                ? t("personal.uploading")
                                : imageUrl
                                  ? t("personal.change")
                                  : t("personal.upload")}
                        </Button>
                        {imageUrl && (
                            <Button
                                variant="tertiary"
                                disabled={busy}
                                onClick={() => {
                                    setAvatarError(null);
                                    avatar.mutate(null);
                                }}
                            >
                                {isRemoving
                                    ? t("personal.removing")
                                    : t("personal.remove")}
                            </Button>
                        )}
                    </div>
                    <input
                        ref={fileRef}
                        type="file"
                        name="avatar"
                        accept={AVATAR_MIME_TYPES.join(",")}
                        // Opened by the visible button; hidden so assistive tech sees a single control.
                        hidden
                        disabled={busy}
                        onChange={(event) => {
                            void upload(event.target.files?.[0]);
                            event.target.value = "";
                        }}
                    />
                    <p className="text-body-sm text-ink-subtle">
                        {t("personal.avatarHint", {
                            size: AVATAR_MAX_MEGABYTES,
                        })}
                    </p>
                </div>
            </div>
            <ProfileFeedback
                error={
                    avatarError ||
                    (avatar.error
                        ? isApiError(avatar.error) && avatar.error.code === "ERR_VALIDATION"
                            ? t("personal.avatarInvalid", { size: AVATAR_MAX_MEGABYTES })
                            : actionError(avatar.error, "saveFailed")
                        : null)
                }
                success={
                    avatar.isSuccess
                        ? avatar.variables === null
                            ? t("personal.avatarRemoved")
                            : t("personal.avatarSaved")
                        : null
                }
            />
            <form
                noValidate
                onSubmit={handleSubmit(async (values) => {
                    try {
                        await save.mutateAsync({
                            display_name: values.displayName.trim() || null,
                            full_name: values.fullName.trim() || null,
                            preferred_language: values.language,
                        });
                        reset(values);
                    } catch {
                        /* The mutation's error is rendered inline. */
                    }
                })}
                className="space-y-lg border-t border-border pt-xl"
            >
                <div className="grid gap-lg sm:grid-cols-2">
                    <TextField
                        label={t("personal.displayName")}
                        optionalText={t("optional")}
                        autoComplete="off"
                        disabled={save.isPending}
                        {...register("displayName", nameRules)}
                        error={errors.displayName?.message}
                    />
                    <TextField
                        label={t("personal.fullName")}
                        optionalText={t("optional")}
                        autoComplete="name"
                        disabled={save.isPending}
                        {...register("fullName", nameRules)}
                        error={errors.fullName?.message}
                    />
                    <div className="space-y-xs">
                        <SelectField
                            label={t("personal.language")}
                            name="preferredLanguage"
                            value={language}
                            onChange={(value) => {
                                setValue("language", value === "en" ? "en" : "vi", {
                                    shouldDirty: true,
                                });
                                save.reset();
                            }}
                            options={[
                                { id: "vi", label: t("personal.languages.vi") },
                                { id: "en", label: t("personal.languages.en") },
                            ]}
                            isDisabled={save.isPending}
                        />
                        <p className="text-body-sm text-ink-subtle">
                            {t("personal.languageHint")}
                        </p>
                    </div>
                </div>
                <ProfileFeedback
                    error={save.error ? actionError(save.error, "saveFailed") : null}
                    success={save.isSuccess && !isDirty ? t("personal.saved") : null}
                />
                <Button
                    type="submit"
                    variant="primary"
                    disabled={save.isPending}
                    className="w-full sm:w-auto"
                >
                    {save.isPending ? t("personal.saving") : t("personal.save")}
                </Button>
            </form>
        </div>
    );
}
