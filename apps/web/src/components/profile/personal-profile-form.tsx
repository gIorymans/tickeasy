"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { ProfileButton as Button } from "./profile-button";
import { TextField } from "@/components/ui/form-field";
import { SelectField } from "@/components/ui/select-field";
import { AVATAR_MAX_BYTES, AVATAR_MIME_TYPES } from "@/config/profile";
import { FULL_NAME_MAX_LENGTH } from "@/config/auth";
import type { ProfileController } from "@/hooks/use-profile";
import { profileErrorMessage } from "@/lib/profile-errors";
import type { ProfileDto } from "@/types/profile";
import type { ProfileCopy } from "./profile-copy";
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
    copy,
}: {
    profile: ProfileDto;
    controller: ProfileController;
    copy: ProfileCopy;
}) {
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
    const name =
        profile.account.display_name ||
        profile.account.full_name ||
        profile.account.email;
    const imageUrl = profile.account.avatar_url;

    async function upload(file: File | undefined) {
        if (!file) return;
        setAvatarError(null);
        avatar.reset();
        if (
            !AVATAR_MIME_TYPES.includes(file.type) ||
            file.size > AVATAR_MAX_BYTES
        ) {
            setAvatarError(copy.avatarError);
            return;
        }
        setIsReading(true);
        try {
            const bitmap = await createImageBitmap(file);
            bitmap.close();
        } catch {
            setAvatarError(copy.avatarUnreadable);
            setIsReading(false);
            return;
        }
        setIsReading(false);
        avatar.mutate(file);
    }

    return (
        <div className="space-y-xl">
            <div className="flex flex-col gap-lg sm:flex-row sm:items-center">
                <div className="flex h-4xl w-4xl shrink-0 items-center justify-center overflow-hidden rounded-full bg-neutral text-headline-md text-ink-muted">
                    {imageUrl && imageUrl !== brokenUrl ? (
                        <Image
                            unoptimized
                            src={imageUrl}
                            alt={copy.avatar}
                            width={64}
                            height={64}
                            className="h-full w-full object-cover"
                            onError={() => setBrokenUrl(imageUrl)}
                        />
                    ) : (
                        <span role="img" aria-label={copy.avatar}>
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
                            {busy
                                ? copy.working
                                : imageUrl
                                  ? copy.changeAvatar
                                  : copy.upload}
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
                                {copy.removeAvatar}
                            </Button>
                        )}
                    </div>
                    <input
                        ref={fileRef}
                        type="file"
                        accept={AVATAR_MIME_TYPES.join(",")}
                        aria-label={copy.upload}
                        className="sr-only"
                        tabIndex={-1}
                        disabled={busy}
                        onChange={(event) => {
                            void upload(event.target.files?.[0]);
                            event.target.value = "";
                        }}
                    />
                    <p className="text-body-sm text-ink-subtle">
                        {copy.avatarHint}
                    </p>
                </div>
            </div>
            <ProfileFeedback
                error={
                    avatarError ||
                    (avatar.error
                        ? profileErrorMessage(avatar.error, copy)
                        : null)
                }
                success={avatar.isSuccess ? copy.avatarSaved : null}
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
                className="space-y-lg"
            >
                <div className="grid gap-lg sm:grid-cols-2">
                    <TextField
                        label={copy.displayName}
                        optionalText={copy.optional}
                        autoComplete="nickname"
                        disabled={save.isPending}
                        {...register("displayName", {
                            maxLength: {
                                value: FULL_NAME_MAX_LENGTH,
                                message: copy.nameTooLong,
                            },
                            onChange: () => save.reset(),
                        })}
                        error={errors.displayName?.message}
                    />
                    <TextField
                        label={copy.fullName}
                        optionalText={copy.optional}
                        autoComplete="name"
                        disabled={save.isPending}
                        {...register("fullName", {
                            maxLength: {
                                value: FULL_NAME_MAX_LENGTH,
                                message: copy.nameTooLong,
                            },
                            onChange: () => save.reset(),
                        })}
                        error={errors.fullName?.message}
                    />
                </div>
                <SelectField
                    label={copy.language}
                    value={language}
                    onChange={(value) => {
                        setValue("language", value === "en" ? "en" : "vi", {
                            shouldDirty: true,
                        });
                        save.reset();
                    }}
                    options={[
                        { id: "vi", label: copy.vi },
                        { id: "en", label: copy.en },
                    ]}
                    className="sm:max-w-reading-max"
                    isDisabled={save.isPending}
                />
                <p className="text-body-sm text-ink-subtle">
                    {copy.languageHint}
                </p>
                <ProfileFeedback
                    error={
                        save.error
                            ? profileErrorMessage(save.error, copy)
                            : null
                    }
                    success={save.isSuccess && !isDirty ? copy.saved : null}
                />
                <Button
                    type="submit"
                    variant={controller.challenge ? "secondary" : "primary"}
                    disabled={save.isPending}
                    className="w-full sm:w-auto"
                >
                    {save.isPending ? copy.saving : copy.save}
                </Button>
            </form>
        </div>
    );
}
