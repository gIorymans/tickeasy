import { API_PATHS, IS_MOCK_API } from "@/config/api";
import { PROFILE_PATHS } from "@/config/profile";
import { apiRequest } from "@/lib/api/client";
import { withMockLatency } from "@/mocks/mock-utils";
import {
    mockConfirmProfileCode,
    mockDeletionEligibility,
    mockGetProfile,
    mockProfileLatencyMs,
    mockSaveAvatar,
    mockSavePassword,
    mockSaveProfile,
    mockSendProfileCode,
} from "@/mocks/profile.mock";
import type {
    DeletionEligibility,
    ProfileChallenge,
    ProfileDto,
    ProfileInput,
    VerificationPurpose,
} from "@/types/profile";

/** Reads the signed-in account's editable profile and linked authentication methods. */
export async function fetchProfile(): Promise<ProfileDto> {
    return (
        IS_MOCK_API
            ? await withMockLatency(mockGetProfile, undefined, mockProfileLatencyMs())
            : await apiRequest<ProfileDto>(PROFILE_PATHS.profile)
    ).data;
}

/** Saves names and preferred language; phone/email updates require a separate verified challenge. */
export async function saveProfile(input: ProfileInput): Promise<ProfileDto> {
    return (
        IS_MOCK_API
            ? await withMockLatency(() => mockSaveProfile(input))
            : await apiRequest<ProfileDto>(PROFILE_PATHS.profile, {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(input),
              })
    ).data;
}

function readFile(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
    });
}

/** Uploads a multipart avatar or removes it; mock data URLs never leave the current tab. */
export async function saveAvatar(file: File | null): Promise<ProfileDto> {
    if (IS_MOCK_API) {
        const url = file ? await readFile(file) : null;
        return (await withMockLatency(() => mockSaveAvatar(url))).data;
    }
    const body = new FormData();
    if (file) body.append("avatar", file);
    return (
        await apiRequest<ProfileDto>(PROFILE_PATHS.avatar, {
            method: file ? "PUT" : "DELETE",
            ...(file ? { body } : {}),
        })
    ).data;
}

/** Changes/adds the password; the gateway must revoke the account's other sessions (rule 2.1). */
export async function savePassword(
    currentPassword: string,
    newPassword: string,
): Promise<ProfileDto> {
    return (
        IS_MOCK_API
            ? await withMockLatency(() =>
                  mockSavePassword(currentPassword, newPassword),
              )
            : await apiRequest<ProfileDto>(PROFILE_PATHS.password, {
                  method: "PUT",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                      current_password: currentPassword || null,
                      new_password: newPassword,
                  }),
              })
    ).data;
}

/** Reads deletion blockers from the gateway rather than deriving eligibility from client data. */
export async function fetchDeletionEligibility(): Promise<DeletionEligibility> {
    return (
        IS_MOCK_API
            ? await withMockLatency(mockDeletionEligibility)
            : await apiRequest<DeletionEligibility>(PROFILE_PATHS.eligibility)
    ).data;
}

/** Requests/resends a purpose-bound challenge; email change always targets the new email. */
export async function sendProfileCode(
    purpose: VerificationPurpose,
    target: string,
    previousId?: string,
): Promise<ProfileChallenge> {
    return (
        IS_MOCK_API
            ? await withMockLatency(() =>
                  mockSendProfileCode(purpose, target, previousId),
              )
            : await apiRequest<ProfileChallenge>(PROFILE_PATHS.verifications, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                      purpose,
                      target,
                      previous_challenge_id: previousId ?? null,
                  }),
              })
    ).data;
}

/** Confirms the challenge. A null profile means anonymization and session revocation succeeded. */
export async function confirmProfileCode(
    challenge: ProfileChallenge,
    code: string,
): Promise<ProfileDto | null> {
    return (
        IS_MOCK_API
            ? await withMockLatency(() =>
                  mockConfirmProfileCode(challenge.id, code),
              )
            : await apiRequest<ProfileDto | null>(
                  challenge.purpose === "DELETE_ACCOUNT"
                      ? API_PATHS.currentAccount
                      : `${PROFILE_PATHS.verifications}/${challenge.id}/confirmation`,
                  {
                      method:
                          challenge.purpose === "DELETE_ACCOUNT"
                              ? "DELETE"
                              : "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                          challenge_id: challenge.id,
                          code,
                      }),
                  },
              )
    ).data;
}
