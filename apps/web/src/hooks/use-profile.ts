"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { QUERY_KEYS } from "@/hooks/query-keys";
import { clearOfflineWallet } from "@/lib/tickets/offline-wallet";
import {
    confirmProfileCode,
    fetchProfile,
    saveAvatar,
    savePassword,
    saveProfile,
    sendProfileCode,
} from "@/services/profile-service";
import { toAccount } from "@/services/session-service";
import type {
    ProfileChallenge,
    ProfileDto,
    ProfileInput,
    VerificationPurpose,
} from "@/types/profile";

export const PROFILE_QUERY_KEY = ["profile"] as const;

/** Owns profile requests and keeps header/session data in sync after every verified change. */
export function useProfile(enabled: boolean) {
    const client = useQueryClient();
    const [challenge, setChallenge] = useState<ProfileChallenge | null>(null);
    const [deleted, setDeleted] = useState(false);
    const sync = (profile: ProfileDto) => {
        client.setQueryData(PROFILE_QUERY_KEY, profile);
        client.setQueryData(QUERY_KEYS.session, toAccount(profile.account));
    };
    const profile = useQuery({
        queryKey: PROFILE_QUERY_KEY,
        queryFn: fetchProfile,
        enabled: enabled && !deleted,
        retry: false,
    });
    const save = useMutation({
        mutationFn: (input: ProfileInput) => saveProfile(input),
        onSuccess: sync,
    });
    const avatar = useMutation({
        mutationFn: (file: File | null) => saveAvatar(file),
        onSuccess: sync,
    });
    const password = useMutation({
        mutationFn: (input: { currentPassword: string; newPassword: string }) =>
            savePassword(input.currentPassword, input.newPassword),
        onSuccess: sync,
    });
    const send = useMutation({
        mutationFn: (input: {
            purpose: VerificationPurpose;
            target: string;
            previousId?: string;
        }) => sendProfileCode(input.purpose, input.target, input.previousId),
        onSuccess: setChallenge,
    });
    const confirm = useMutation({
        mutationFn: async (code: string) => {
            if (!challenge) return;
            const result = await confirmProfileCode(challenge, code);
            if (result) sync(result);
            else {
                setDeleted(true);
                // Clear personal query data immediately, even if device storage cleanup fails.
                client.clear();
                client.setQueryData(QUERY_KEYS.session, null);
                await clearOfflineWallet();
            }
        },
    });
    return {
        profile,
        save,
        avatar,
        password,
        send,
        confirm,
        challenge,
        setChallenge,
        deleted,
    };
}

export type ProfileController = ReturnType<typeof useProfile>;
